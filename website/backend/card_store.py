#!/usr/bin/env python3
"""SQLite derived search index for online role-card registry entries.

The JSON site config remains the source of truth.  This module stores a
queryable, rebuildable read model and never writes card metadata back to
site.json.  It supports exact category/genre/tag filters, keyword search,
stable ordering, facets, pagination and simple tag/category relatedness.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sqlite3
import threading
import time
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

SCHEMA_VERSION = 1
CARD_GROUP_MARK = "角色"
MATERIAL_KIND = "material"
MATERIAL_CATEGORIES = ("图片素材", "3D素材", "其他素材")
DEFAULT_PAGE_SIZE = 24
MAX_PAGE_SIZE = 100
MAX_QUERY_LENGTH = 128
MAX_TAG_LENGTH = 40
MAX_TAGS_PER_CARD = 64

_INDEX_LOCK = threading.RLock()


def _text(value: Any) -> str:
    if value is None:
        return ""
    return str(value).strip()


def _int(value: Any, default: int = 0) -> int:
    try:
        if isinstance(value, bool):
            return int(value)
        return int(float(value))
    except (TypeError, ValueError, OverflowError):
        return default


def _canonical_json(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def _content_hash(item: Dict[str, Any]) -> str:
    return hashlib.sha256(_canonical_json(item).encode("utf-8")).hexdigest()


def _stable_id(item: Dict[str, Any]) -> str:
    existing = _text(item.get("id"))
    if existing:
        return existing[:128]
    basis = _text(item.get("pkg")) or _text(item.get("name")) or _canonical_json(item)[:512]
    return "card-" + hashlib.sha1(basis.encode("utf-8")).hexdigest()[:20]


def is_card_item(item: Any) -> bool:
    if not isinstance(item, dict) or not _text(item.get("name")):
        return False
    kind = _text(item.get("kind") or item.get("installType") or "").lower()
    group = _text(item.get("group"))
    category = _text(item.get("category"))
    if kind == MATERIAL_KIND or "素材" in group or category in MATERIAL_CATEGORIES:
        return True
    return kind == "mod" or CARD_GROUP_MARK in group


def normalize_card(raw: Dict[str, Any], sort_order: int) -> Optional[Dict[str, Any]]:
    """Return the stored row fields plus a normalized public payload copy."""
    if not is_card_item(raw):
        return None

    payload = dict(raw)
    card_id = _stable_id(payload)
    payload["id"] = card_id

    name = _text(payload.get("name"))
    category = _text(payload.get("category")) or "其他"
    genre = _text(payload.get("genre"))
    raw_genre_tags = payload.get("tags")
    if not genre and isinstance(raw_genre_tags, list) and raw_genre_tags:
        genre = _text(raw_genre_tags[0])
    group_name = _text(payload.get("group"))
    kind = _text(payload.get("kind") or payload.get("installType") or "mod")
    description = _text(payload.get("desc") or payload.get("description") or payload.get("excerpt"))
    pkg = _text(payload.get("pkg"))
    cover = _text(payload.get("cover"))
    updated = _text(payload.get("updated"))

    raw_tags = payload.get("tags")
    tags: List[str] = []
    if isinstance(raw_tags, list):
        seen = set()
        for tag in raw_tags:
            normalized = _text(tag)[:MAX_TAG_LENGTH]
            if normalized and normalized not in seen:
                seen.add(normalized)
                tags.append(normalized)
                if len(tags) >= MAX_TAGS_PER_CARD:
                    break

    search_parts = [
        name,
        card_id,
        description,
        category,
        genre,
        group_name,
        pkg,
        cover,
        " ".join(tags),
    ]
    search_text = "\n".join(part for part in search_parts if part).lower()

    return {
        "id": card_id,
        "name": name[:300],
        "category": category[:120],
        "genre": genre[:120],
        "group_name": group_name[:120],
        "kind": kind[:40],
        "pkg": pkg[:500],
        "cover": cover[:500],
        "description": description[:4000],
        "updated": updated[:40],
        "downloads": max(0, _int(payload.get("downloads"), 0)),
        "sort_order": int(sort_order),
        "payload_json": json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        "search_text": search_text,
        "content_hash": _content_hash(payload),
        "tags": tags,
    }


def _like_pattern(term: str) -> str:
    escaped = term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return "%" + escaped.lower() + "%"


def _fts_phrase(term: str) -> str:
    return '"' + term.replace('"', '""') + '"'


class CardIndex:
    def __init__(self, data_dir: str, config_path: Optional[str] = None):
        self.data_dir = os.path.abspath(data_dir)
        self.config_path = config_path or os.path.join(self.data_dir, "site.json")
        self.materials_path = os.environ.get("WASABI_MATERIALS_JSONL", os.path.join(self.data_dir, "materials.jsonl"))
        self.db_path = os.path.join(self.data_dir, "card-index.db")
        self._fts_tokenizer = "trigram"
        self._facets_cache: Dict[str, Dict[str, List[Dict[str, Any]]]] = {}
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        os.makedirs(self.data_dir, exist_ok=True)
        conn = sqlite3.connect(self.db_path, timeout=30, isolation_level=None)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA busy_timeout=30000")
        conn.execute("PRAGMA foreign_keys=ON")
        return conn

    def _init_schema(self) -> None:
        with _INDEX_LOCK:
            conn = self._connect()
            try:
                conn.execute("PRAGMA journal_mode=WAL")
                conn.execute("PRAGMA synchronous=NORMAL")
                conn.execute("PRAGMA user_version=%d" % SCHEMA_VERSION)
                conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS card_meta (
                        key TEXT PRIMARY KEY,
                        value TEXT NOT NULL
                    )
                    """
                )
                conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS cards (
                        id TEXT PRIMARY KEY,
                        name TEXT NOT NULL,
                        category TEXT NOT NULL,
                        genre TEXT NOT NULL,
                        group_name TEXT NOT NULL,
                        kind TEXT NOT NULL,
                        pkg TEXT NOT NULL,
                        cover TEXT NOT NULL,
                        description TEXT NOT NULL,
                        updated TEXT NOT NULL,
                        downloads INTEGER NOT NULL,
                        sort_order INTEGER NOT NULL,
                        payload_json TEXT NOT NULL,
                        search_text TEXT NOT NULL,
                        content_hash TEXT NOT NULL,
                        indexed_at TEXT NOT NULL
                    )
                    """
                )
                conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS card_tags (
                        card_id TEXT NOT NULL,
                        tag TEXT NOT NULL,
                        PRIMARY KEY (card_id, tag),
                        FOREIGN KEY (card_id) REFERENCES cards(id) ON DELETE CASCADE
                    )
                    """
                )
                conn.execute("CREATE INDEX IF NOT EXISTS idx_cards_sort ON cards(sort_order, id)")
                conn.execute("CREATE INDEX IF NOT EXISTS idx_cards_category ON cards(category, sort_order, id)")
                conn.execute("CREATE INDEX IF NOT EXISTS idx_cards_category_genre ON cards(category, genre)")
                conn.execute("CREATE INDEX IF NOT EXISTS idx_cards_genre ON cards(genre, sort_order, id)")
                conn.execute("CREATE INDEX IF NOT EXISTS idx_cards_updated ON cards(updated DESC, id)")
                conn.execute("CREATE INDEX IF NOT EXISTS idx_cards_downloads ON cards(downloads DESC, sort_order, id)")
                conn.execute("CREATE INDEX IF NOT EXISTS idx_card_tags_tag ON card_tags(tag, card_id)")

                try:
                    conn.execute(
                        """
                        CREATE VIRTUAL TABLE IF NOT EXISTS cards_fts USING fts5(
                            card_id UNINDEXED,
                            name,
                            category,
                            genre,
                            description,
                            tags,
                            search_text,
                            tokenize = 'trigram'
                        )
                        """
                    )
                    self._fts_tokenizer = "trigram"
                except sqlite3.DatabaseError:
                    # Portable fallback.  Chinese 2-char substring search still
                    # uses search_text LIKE; FTS is only an acceleration path
                    # when trigram is available.
                    self._fts_tokenizer = "unicode61"
                    conn.execute(
                        """
                        CREATE VIRTUAL TABLE IF NOT EXISTS cards_fts USING fts5(
                            card_id UNINDEXED,
                            name,
                            category,
                            genre,
                            description,
                            tags,
                            search_text
                        )
                        """
                    )
            finally:
                conn.close()

    def get_meta(self, key: str, default: str = "") -> str:
        conn = self._connect()
        try:
            row = conn.execute("SELECT value FROM card_meta WHERE key=?", (key,)).fetchone()
            return str(row["value"]) if row else default
        finally:
            conn.close()

    def set_meta(self, conn: sqlite3.Connection, key: str, value: str) -> None:
        conn.execute(
            """
            INSERT INTO card_meta(key, value) VALUES(?, ?)
            ON CONFLICT(key) DO UPDATE SET value=excluded.value
            """,
            (key, str(value)),
        )

    def count(self) -> int:
        conn = self._connect()
        try:
            return int(conn.execute("SELECT count(*) FROM cards").fetchone()[0])
        finally:
            conn.close()

    def source_hash(self) -> str:
        digest = hashlib.sha256()
        found = False
        for path in (self.config_path, self.materials_path):
            if not os.path.exists(path):
                continue
            found = True
            digest.update(b"\0" + os.path.basename(path).encode("utf-8") + b"\0")
            with open(path, "rb") as handle:
                for chunk in iter(lambda: handle.read(1024 * 1024), b""):
                    digest.update(chunk)
        return digest.hexdigest() if found else ""

    def sync_registry(self, registry: Iterable[Any], source_hash: Optional[str] = None) -> Dict[str, int]:
        """Atomically reconcile the index with a full registry list."""
        raw_items = list(registry if isinstance(registry, list) else [])
        normalized: List[Dict[str, Any]] = []
        seen_ids = set()
        for order, raw in enumerate(raw_items):
            card = normalize_card(raw, order)
            if card is None or card["id"] in seen_ids:
                continue
            seen_ids.add(card["id"])
            normalized.append(card)

        desired_ids = [card["id"] for card in normalized]
        now = str(int(time.time()))
        inserted = updated = unchanged = deleted = 0

        with _INDEX_LOCK:
            conn = self._connect()
            try:
                conn.execute("BEGIN IMMEDIATE")
                existing_rows = conn.execute(
                    "SELECT rowid, id, content_hash FROM cards"
                ).fetchall()
                existing = {
                    row["id"]: (row["content_hash"], row["rowid"])
                    for row in existing_rows
                }
                desired = {card["id"]: card for card in normalized}

                delete_ids = [card_id for card_id in existing if card_id not in desired]
                if delete_ids:
                    delete_fts_rowids = [
                        (existing[card_id][1],) for card_id in delete_ids
                    ]
                    conn.executemany("DELETE FROM cards WHERE id=?", [(card_id,) for card_id in delete_ids])
                    conn.executemany("DELETE FROM card_tags WHERE card_id=?", [(card_id,) for card_id in delete_ids])
                    # cards_fts.card_id is intentionally UNINDEXED; delete by
                    # the matching FTS rowid instead of scanning the FTS table.
                    conn.executemany("DELETE FROM cards_fts WHERE rowid=?", delete_fts_rowids)
                    deleted = len(delete_ids)

                for card in normalized:
                    old_entry = existing.get(card["id"])
                    old_hash = old_entry[0] if old_entry else None
                    old_rowid = old_entry[1] if old_entry else None
                    if old_hash == card["content_hash"]:
                        unchanged += 1
                        continue

                    if old_hash is None:
                        inserted += 1
                    else:
                        updated += 1

                    upsert_cursor = conn.execute(
                        """
                        INSERT INTO cards(
                            id, name, category, genre, group_name, kind, pkg, cover,
                            description, updated, downloads, sort_order, payload_json,
                            search_text, content_hash, indexed_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ON CONFLICT(id) DO UPDATE SET
                            name=excluded.name,
                            category=excluded.category,
                            genre=excluded.genre,
                            group_name=excluded.group_name,
                            kind=excluded.kind,
                            pkg=excluded.pkg,
                            cover=excluded.cover,
                            description=excluded.description,
                            updated=excluded.updated,
                            downloads=excluded.downloads,
                            sort_order=excluded.sort_order,
                            payload_json=excluded.payload_json,
                            search_text=excluded.search_text,
                            content_hash=excluded.content_hash,
                            indexed_at=excluded.indexed_at
                        """,
                        (
                            card["id"], card["name"], card["category"], card["genre"],
                            card["group_name"], card["kind"], card["pkg"], card["cover"],
                            card["description"], card["updated"], card["downloads"],
                            card["sort_order"], card["payload_json"], card["search_text"],
                            card["content_hash"], now,
                        ),
                    )
                    if old_rowid is not None:
                        conn.execute("DELETE FROM card_tags WHERE card_id=?", (card["id"],))
                        conn.execute("DELETE FROM cards_fts WHERE rowid=?", (old_rowid,))
                    if card["tags"]:
                        conn.executemany(
                            "INSERT OR IGNORE INTO card_tags(card_id, tag) VALUES(?, ?)",
                            [(card["id"], tag) for tag in card["tags"]],
                        )
                    fts_tags = " ".join(card["tags"])
                    card_rowid = old_rowid
                    if card_rowid is None:
                        card_rowid = upsert_cursor.lastrowid
                    conn.execute(
                        """
                        INSERT INTO cards_fts(
                            rowid, card_id, name, category, genre, description, tags, search_text
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            card_rowid, card["id"], card["name"], card["category"], card["genre"],
                            card["description"], fts_tags, card["search_text"],
                        ),
                    )

                self.set_meta(conn, "schema_version", str(SCHEMA_VERSION))
                self.set_meta(conn, "source_hash", source_hash or self.source_hash())
                self.set_meta(conn, "last_sync_at", now)
                self.set_meta(conn, "card_count", str(len(normalized)))
                conn.execute("COMMIT")
                self._facets_cache = {}
            except Exception:
                conn.execute("ROLLBACK")
                raise
            finally:
                conn.close()

        return {
            "total": len(normalized),
            "inserted": inserted,
            "updated": updated,
            "unchanged": unchanged,
            "deleted": deleted,
        }

    def _load_materials(self) -> List[Dict[str, Any]]:
        # 4K 图片素材清单独立于 site.json，避免上万条素材把后台配置顶到 4MB 上限。
        items: List[Dict[str, Any]] = []
        if os.path.exists(self.materials_path):
            with open(self.materials_path, "r", encoding="utf-8") as handle:
                for line in handle:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        row = json.loads(line)
                    except Exception:
                        continue
                    if isinstance(row, dict):
                        items.append(row)
        return items

    def sync_registry_with_materials(self, registry: Iterable[Any], source_hash: Optional[str] = None) -> Dict[str, int]:
        """把 site.json registry 与独立的 materials.jsonl 素材清单合并后全量对账。"""
        items = list(registry) if isinstance(registry, list) else []
        items.extend(self._load_materials())
        return self.sync_registry(items, source_hash=source_hash)

    def rebuild_from_config(self) -> Dict[str, int]:
        if not os.path.exists(self.config_path):
            raise FileNotFoundError(self.config_path)
        with open(self.config_path, "r", encoding="utf-8") as handle:
            config = json.load(handle)
        registry = config.get("registry") if isinstance(config, dict) else []
        return self.sync_registry_with_materials(registry, source_hash=self.source_hash())

    def ensure_fresh(self) -> bool:
        """Rebuild when the JSON source hash differs from the last sync."""
        current_hash = self.source_hash()
        stored_hash = self.get_meta("source_hash")
        if current_hash and current_hash == stored_hash and self.count() >= 0:
            return False
        with _INDEX_LOCK:
            current_hash = self.source_hash()
            stored_hash = self.get_meta("source_hash")
            if current_hash and current_hash == stored_hash:
                return False
            self.rebuild_from_config()
            return True

    def _build_filters(
        self,
        query: str,
        category: str,
        genre: str,
        tags: Sequence[str],
    ) -> Tuple[str, List[Any], Optional[str], List[Any]]:
        where: List[str] = []
        params: List[Any] = []
        fts_match = ""
        fts_params: List[Any] = []

        base_clauses: List[str] = []
        base_params: List[Any] = []
        category = _text(category)
        genre = _text(genre)
        if category and category.lower() != "all":
            base_clauses.append("c.category = ?")
            base_params.append(category)
        if genre and genre.lower() != "all":
            base_clauses.append("c.genre = ?")
            base_params.append(genre)

        normalized_tags = []
        for raw_tag in tags or []:
            tag = _text(raw_tag)[:MAX_TAG_LENGTH]
            if tag and tag not in normalized_tags:
                normalized_tags.append(tag)
        normalized_tags = normalized_tags[:12]

        terms = [term for term in re.split(r"\s+", _text(query)) if term][:12]
        if terms:
            use_fts = self._fts_tokenizer == "trigram" and all(len(term) >= 3 for term in terms)

            if use_fts:
                fts_match = " AND ".join(_fts_phrase(term) for term in terms)
                fts_params.append(fts_match)
            else:
                for term in terms:
                    base_clauses.append("c.search_text LIKE ? ESCAPE '\\'")
                    base_params.append(_like_pattern(term))

        list_clauses = list(base_clauses)
        list_params = list(base_params)
        for tag in normalized_tags:
            list_clauses.append(
                "EXISTS (SELECT 1 FROM card_tags ct WHERE ct.card_id=c.id AND ct.tag=?)"
            )
            list_params.append(tag)

        list_where_sql = (" WHERE " + " AND ".join(list_clauses)) if list_clauses else ""
        count_where_sql = (" WHERE " + " AND ".join(base_clauses)) if base_clauses else ""

        tag_cte_sql = ""
        tag_cte_params: List[Any] = []
        if normalized_tags:
            placeholders = ",".join("?" for _ in normalized_tags)
            tag_cte_sql = (
                "WITH matched_tags AS ("
                "SELECT card_id FROM card_tags "
                "WHERE tag IN (%s) GROUP BY card_id "
                "HAVING COUNT(DISTINCT tag)=?"
                ") " % placeholders
            )
            tag_cte_params = [*normalized_tags, len(normalized_tags)]

        return {
            "list_where_sql": list_where_sql,
            "list_params": list_params,
            "count_where_sql": count_where_sql,
            "count_params": base_params,
            "fts_match": fts_match if fts_match else None,
            "fts_params": fts_params,
            "tag_cte_sql": tag_cte_sql,
            "tag_cte_params": tag_cte_params,
        }

    @staticmethod
    def _order_sql(sort: str) -> str:
        sort = _text(sort).lower()
        if sort == "updated":
            return "c.updated DESC, c.sort_order ASC, c.id ASC"
        if sort == "downloads" or sort == "hot":
            return "c.downloads DESC, c.sort_order ASC, c.id ASC"
        if sort == "name":
            # SQLite NOCASE only provides ASCII case folding; Chinese order is
            # binary rather than pinyin until an ICU/pinyin column is added.
            return "c.name COLLATE NOCASE ASC, c.sort_order ASC, c.id ASC"
        return "c.sort_order ASC, c.id ASC"

    @staticmethod
    def _public_card(row: sqlite3.Row) -> Dict[str, Any]:
        try:
            item = json.loads(row["payload_json"])
        except Exception:
            item = {
                "id": row["id"],
                "name": row["name"],
                "category": row["category"],
                "genre": row["genre"],
                "desc": row["description"],
                "pkg": row["pkg"],
                "cover": row["cover"],
            }
        if isinstance(item, dict):
            item.pop("cmd", None)
        return item

    def query_cards(
        self,
        query: str = "",
        category: str = "",
        genre: str = "",
        tags: Optional[Sequence[str]] = None,
        sort: str = "default",
        page: int = 1,
        page_size: int = DEFAULT_PAGE_SIZE,
        include_facets: bool = True,
    ) -> Dict[str, Any]:
        page = max(1, _int(page, 1))
        page_size = max(1, min(MAX_PAGE_SIZE, _int(page_size, DEFAULT_PAGE_SIZE)))
        offset = (page - 1) * page_size
        query = _text(query)[:MAX_QUERY_LENGTH]
        facet_category = _text(category)
        if facet_category.lower() == "all":
            facet_category = ""

        filters = self._build_filters(query, category, genre, tags or [])
        list_where_sql = filters["list_where_sql"]
        list_params = filters["list_params"]
        count_where_sql = filters["count_where_sql"]
        count_params = filters["count_params"]
        fts_match = filters["fts_match"]
        fts_params = filters["fts_params"]
        tag_cte_sql = filters["tag_cte_sql"]
        tag_cte_params = filters["tag_cte_params"]
        order_sql = self._order_sql(sort)

        if fts_match:
            list_match_sql = " AND cards_fts MATCH ?" if list_where_sql else " WHERE cards_fts MATCH ?"
            count_match_sql = " AND cards_fts MATCH ?" if count_where_sql else " WHERE cards_fts MATCH ?"
            list_from_sql = "FROM cards c JOIN cards_fts f ON f.card_id=c.id"
            count_from_sql = "FROM cards c JOIN cards_fts f ON f.card_id=c.id"
            list_sql = (
                "SELECT c.* " + list_from_sql
                + list_where_sql + list_match_sql
                + " ORDER BY " + order_sql + " LIMIT ? OFFSET ?"
            )
            list_query_params = list(list_params) + list(fts_params) + [page_size + 1, offset]
        else:
            list_match_sql = ""
            list_sql = (
                "SELECT c.* FROM cards c" + list_where_sql
                + " ORDER BY " + order_sql + " LIMIT ? OFFSET ?"
            )
            list_query_params = list(list_params) + [page_size + 1, offset]

        if tag_cte_sql and not count_where_sql and not fts_match:
            # A single grouped tag CTE can answer the facet-free total without
            # joining back to the cards table.
            count_sql = tag_cte_sql + "SELECT count(*) FROM matched_tags"
            count_query_params = list(tag_cte_params)
        else:
            if tag_cte_sql:
                count_from_sql = "FROM matched_tags m JOIN cards c ON c.id=m.card_id"
                if fts_match:
                    count_from_sql += " JOIN cards_fts f ON f.card_id=c.id"
                count_sql = (
                    tag_cte_sql + "SELECT count(*) " + count_from_sql
                    + count_where_sql + (count_match_sql if fts_match else "")
                )
                count_query_params = (
                    list(tag_cte_params) + list(count_params) + list(fts_params)
                )
            elif fts_match:
                count_sql = (
                    "SELECT count(*) FROM cards c JOIN cards_fts f ON f.card_id=c.id"
                    + count_where_sql + count_match_sql
                )
                count_query_params = list(count_params) + list(fts_params)
            else:
                count_sql = "SELECT count(*) FROM cards c" + count_where_sql
                count_query_params = list(count_params)

        conn = self._connect()
        try:
            total = int(conn.execute(count_sql, count_query_params).fetchone()[0])
            rows = conn.execute(list_sql, list_query_params).fetchall()
            has_more = len(rows) > page_size
            items = [self._public_card(row) for row in rows[:page_size]]

            result: Dict[str, Any] = {
                "ok": True,
                "source": "sqlite",
                "total": total,
                "page": page,
                "pageSize": page_size,
                "hasMore": has_more,
                "items": items,
            }
            if include_facets:
                result["facets"] = self._facets(conn, facet_category)
            return result
        finally:
            conn.close()

    def _facets(
        self, conn: sqlite3.Connection, category: str = ""
    ) -> Dict[str, List[Dict[str, Any]]]:
        cache_key = category or ""
        cached = self._facets_cache.get(cache_key)
        if cached is not None:
            return cached

        total = int(conn.execute("SELECT count(*) FROM cards").fetchone()[0])
        categories = [
            {"name": row["category"], "count": int(row["count"])}
            for row in conn.execute(
                "SELECT category, count(*) AS count FROM cards GROUP BY category ORDER BY count DESC, category ASC LIMIT 200"
            )
        ]
        genre_sql = (
            "SELECT genre, count(*) AS count FROM cards "
            "WHERE genre <> ''"
        )
        genre_params: List[Any] = []
        if category:
            genre_sql += " AND category = ?"
            genre_params.append(category)
        genre_sql += " GROUP BY genre ORDER BY count DESC, genre ASC LIMIT 200"
        genres = [
            {"name": row["genre"], "count": int(row["count"])}
            for row in conn.execute(genre_sql, genre_params)
        ]
        tags = [
            {"name": row["tag"], "count": int(row["count"])}
            for row in conn.execute(
                "SELECT tag, count(*) AS count FROM card_tags GROUP BY tag ORDER BY count DESC, tag ASC LIMIT 100"
            )
        ]
        facets = {
            "total": total,
            "categories": categories,
            "genres": genres,
            "tags": tags,
        }
        self._facets_cache[cache_key] = facets
        return facets

    def related_cards(self, card_id: str, limit: int = 12) -> Dict[str, Any]:
        card_id = _text(card_id)[:128]
        limit = max(1, min(50, _int(limit, 12)))
        conn = self._connect()
        try:
            target = conn.execute("SELECT * FROM cards WHERE id=?", (card_id,)).fetchone()
            if target is None:
                return {"ok": False, "error": "not found"}

            tag_rows = conn.execute("SELECT tag FROM card_tags WHERE card_id=?", (card_id,)).fetchall()
            tags = [row["tag"] for row in tag_rows]
            placeholders = ",".join("?" for _ in tags) if tags else ""
            tag_join = ""
            tag_match = "0"
            params: List[Any] = []
            if tags:
                tag_join = (
                    " LEFT JOIN (SELECT card_id, count(*) AS overlap FROM card_tags "
                    "WHERE tag IN (%s) GROUP BY card_id) overlap ON overlap.card_id=c.id" % placeholders
                )
                tag_match = "COALESCE(overlap.overlap, 0)"
                params.extend(tags)

            sql = (
                "SELECT c.*, "
                "(CASE WHEN c.category=? THEN 2 ELSE 0 END + "
                "CASE WHEN c.genre<>'' AND c.genre=? THEN 2 ELSE 0 END + "
                "%s * 3) AS score "
                "FROM cards c%s WHERE c.id<>? "
                "AND (c.category=? OR (c.genre<>'' AND c.genre=?) OR %s>0) "
                "ORDER BY score DESC, c.downloads DESC, c.sort_order ASC, c.id ASC LIMIT ?"
                % (tag_match, tag_join, tag_match)
            )
            query_params = [
                target["category"],
                target["genre"],
                *params,
                card_id,
                target["category"],
                target["genre"],
                limit,
            ]
            rows = conn.execute(sql, query_params).fetchall()
            return {
                "ok": True,
                "id": card_id,
                "items": [self._public_card(row) for row in rows],
            }
        finally:
            conn.close()

    def get_card(self, card_id: str) -> Optional[Dict[str, Any]]:
        conn = self._connect()
        try:
            row = conn.execute("SELECT * FROM cards WHERE id=?", (_text(card_id)[:128],)).fetchone()
            return self._public_card(row) if row else None
        finally:
            conn.close()


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Rebuild or query the SQLite card search index")
    parser.add_argument("--data-dir", default=os.environ.get("WASABI_DATA", "/var/www/wasabi/data"))
    parser.add_argument("--config", default="")
    parser.add_argument("--rebuild", action="store_true")
    parser.add_argument("--query", default="")
    parser.add_argument("--category", default="")
    parser.add_argument("--genre", default="")
    parser.add_argument("--tag", action="append", default=[])
    parser.add_argument("--sort", default="default")
    parser.add_argument("--page", type=int, default=1)
    parser.add_argument("--page-size", type=int, default=24)
    parser.add_argument("--related", default="")
    args = parser.parse_args(argv)

    index = CardIndex(args.data_dir, args.config or None)
    if args.rebuild:
        print(json.dumps({"ok": True, "sync": index.rebuild_from_config(), "db": index.db_path}, ensure_ascii=False))
        return 0
    if args.related:
        print(json.dumps(index.related_cards(args.related), ensure_ascii=False))
        return 0

    result = index.query_cards(
        query=args.query,
        category=args.category,
        genre=args.genre,
        tags=args.tag,
        sort=args.sort,
        page=args.page,
        page_size=args.page_size,
    )
    print(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
