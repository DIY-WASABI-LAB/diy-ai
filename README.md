# DIY-AI

> 芥末实验室 DIY-AI：安卓 AI 客户端（闭源成品）+ 官网/后台与角色卡制作工具（有限源代码许可）。

官网：https://jiemoai.work/

## 仓库内容

- `website/` —— 官网前端、后端服务、管理后台、SDK 与资源（已移除真实 `data/site.json`，仅提供 `website/data/site.example.json` 占位模板）
- `tools/card-maker/` —— DIY-AI 角色卡制作器单文件版及说明书

> 手机端 Android 客户端为闭源软件，本仓库不包含手机端源码；官方安装包通过 Releases 发布。

## 本地运行网站

1. 复制 `website/data/site.example.json` 为 `website/data/site.json`，按实际环境填写域名、广告位与接口配置；
2. 后端凭证通过环境变量注入（如 `WASABI_ADMIN_PASSWORD`、`WASABI_LINK_ADMIN_TOKEN`、`WASABI_BACKUP_KEY` 等），不要把真实密钥提交到仓库；
3. 广告位 / appId / 回传 secret 均为占位模板，仓库不含任何可用广告账号与密钥。

## 许可

本仓库 PC / 服务端代码采用「有限源代码许可」（源代码可见、非开源）：允许个人学习、评估与非商业本地运行；禁止再分发、修改后发布、商用或广告变现。详见 [LICENSE.txt](LICENSE.txt)。

手机端客户端为专有闭源软件，不在本许可范围内。