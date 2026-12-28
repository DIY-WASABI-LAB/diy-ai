/* ============================================================
   DIY-AI 前台文案默认值与后台编辑 schema（2026-12-16）
   - 前台读取 config.site，缺省回退 DEFAULTS；后台按 SCHEMA 生成表单。
   - 支持 **高亮**（标题转渐变、正文转加粗）、\n 换行；
     动态占位：{count} 素材数、{cats} 导航分类数。
   ============================================================ */
(function () {
  const D = {
    home: {
      hero: {
        eyebrow: 'LOCAL FIRST',
        title: ['你的模型，', '你的书库，', '你的**素材**。'],
        lead: 'DIY-AI 手机端、DIY-AI 模型装载器、DIY-AI 麦克风美声与 DIY-AI 录屏工作台是四款**独立软件**：Windows 的模型装载器在本地运行 AI 模型，提供离线书库与语音、图像、视频、ASR、OCR、音乐/音频生成、实时变声（VC）等全模态创作；Windows 的麦克风美声用参考音频直换实时音色、内置音色提取与去 BGM；精简集成包含自研框架 + 可商用的 UVR/CAM++ 模型 + 精简运行环境（Python/依赖/CUDA/FFmpeg，约 2.0GB）；MeanVC2、VB-Cable 需另行准备；Windows 的录屏工作台支持全屏/窗口/区域录制、系统声+麦克风与竖屏 9:16 成片，并可通过模型装载器的语音识别生成 AI 字幕；Android 手机端可在手机本机加载 GGUF 模型，也适合随身对话、角色卡扮演与多 AI 人物设置，PC 端首次使用信令前需由手机端授权（电脑屏幕上的 8 位授权码）；授权后手机用房间号 + Key 加入同一房间，即可使用电脑上的模型与书库。四款软件可各自单独安装使用，需要时再配合使用；网站素材板块独立提供图片、3D 等素材。',
        meta: ['本地可用', '无账号 / 无追踪', '手机与电脑互联', '素材按需下载'],
        cta: ['下载 Android 端', '获取 Windows 电脑端', '先逛素材'],
        stats: ['在线素材 / ASSETS', '导航入口 / LINKS', '客户端 / CLIENTS', '签到数 / CHECK-INS'],
      },
    },
    features: [
      {
        "id": "fe-diyai-mobile",
        "visual": "p2p",
        "icon": "phone",
        "num": "01",
        "kicker": "ANDROID APP · 手机端",
        "title": "随身对话，角色卡装进口袋",
        "short": "Android 随身 AI 对话与角色卡客户端，可本机加载 GGUF，也可连局域网、线上接口或 P2P 网关；会话与设置保存在本机，不注册账号、没有云端同步。",
        "long": [
          "DIY-AI 手机端是一款独立 Android 应用。连接好模型后即可随时开聊：支持手机本机 GGUF 模型、电脑局域网模型、线上接口与 P2P 模型网关，可分别配置接口地址、密钥与模型分工；对话、聊天列表与设置保存在本机。",
          "需要电脑上的本地模型或离线书库时，再配合另一款独立软件 DIY-AI 模型装载器：PC 端首次使用信令前需由手机端授权（电脑屏幕上的 8 位授权码）；授权后手机用房间号 + Key 加入同一房间，即可经 P2P 使用电脑上的模型与书库。"
        ],
        "bullets": [
          "角色卡专区：手工填写名称、设定与开场白，也能输入角色名、作品名或一句灵感，由主力模型一键生成包含人设、动态、交互开局器与封面的完整角色卡。",
          "内置浏览器：应用内 WebView 搜索或粘贴网址，不跳转外部浏览器，自带收藏夹与历史记录；授权后可浏览同一房间里电脑上的离线书库。",
          "P2P 组网：PC 端首次使用信令前需由手机端授权（电脑屏幕上的 8 位授权码）；授权后装载器「创建房间」得到房间号 + Key，手机填同一组并「加入房间」，同房间设备自动两两互联；可多选本机角色卡导入电脑本地书库。",
          "多 AI 人物：同一聊天页可添加多个 AI，分别设置头像、名字、人设与对话对象；可为每个 AI 导入参考音色、管理最多 8 张人物图片素材。",
          "主题、插件与存档：内置 5 套主题，可自定义应用名称、图标与字号；插件可导入、删除并在聊天页单独开关；存档自动归档聊天列表，支持手动备份与恢复。",
          "角色卡一键载入：在书库角色卡详情点「载入手机角色卡」，可把 PNG、WebP、JPG、JSON（Tavern V1/V2、catai、通用、DIY-AI）与 HTML 角色卡载入手机角色卡专区。"
        ],
        "tags": [
          "本机 GGUF",
          "角色卡专区",
          "P2P 组网",
          "多 AI",
          "5 套主题"
        ]
      },
      {
        "id": "fe-diyai-loader",
        "visual": "model",
        "icon": "desktop",
        "num": "02",
        "kicker": "WINDOWS LOADER · 电脑端",
        "title": "模型自己装，书库离线读",
        "short": "Windows 本地模型装载与离线书库控制台：选一个模型文件夹即可自动识别文本/多模态、ASR、OCR、音乐/音频生成、实时变声（VC）、语音、图像与视频模型并自动切换槽位配置；按 CPU/GPU 与显存比例装载，拉起离线书库；同一界面管理角色卡、世界书与开局器（仅 3D 模型暂不支持）。",
        "long": [
          "选一个模型所在文件夹，软件自动识别模型类型、切换槽位并配好引擎/路径/默认参数：支持文本/多模态、ASR、OCR、音乐/音频生成、实时变声（VC）、TTS、图像与视频，主流模型不用懂环境配置也能直接载入（仅 3D 模型暂不支持）。软件不内置、也不推荐任何具体模型。可调上下文长度（默认 65536）、连接上限与 API KEY（留空不鉴权），多个模型槽位可分别装载、切换，也可聚合本地槽位到统一入口，供书库与外部客户端调用。",
          "支持本机、局域网、公网 IPv4/IPv6 与 P2P 远程互联。PC 端首次使用信令前需由手机端授权；授权后手机端用房间号 + Key 加入同一房间，即可经 P2P 使用电脑上的模型与离线书库；手机角色卡也能导入电脑书库。"
        ],
        "bullets": [
          "CPU / GPU 分配：提供 GPU 全权、CPU+GPU 共同、CPU 全权三种模式；显存占比与内存占比合计恒为 100%，自动换算上卡层数与占用；MoE 模型按专家层留内存，无 Vulkan 显卡可退回纯 CPU。",
          "离线书库：覆盖角色卡、小说、影视、短视频分类，支持搜索、封面与详情浏览，章节与插图本地缓存，断网也能阅读；支持 SQLite 检索、书架、每日增量更新、标签管理、隐藏条目与批量导入本地目录。",
          "角色卡、世界书与开局器：角色卡制作器、独立世界书库与交互开局器，编辑人设、开场白、动态架构与封面并实时预览；支持载入 JSON/PNG/WebP/JPG 角色卡与 HTML 开局器模板，导出 JSON、PNG 与开局器 HTML。",
          "全模态支持：选一个模型文件夹即可自动识别并装载文本/多模态、ASR、OCR、音乐/音频生成、实时变声（VC）、TTS、图像与视频模型；随包集成 Piper ONNX、sd.cpp、ASR、OCR、VC 与音乐运行时，模型权重自行准备，不使用时无需开启（仅 3D 模型暂不支持）。",
          "本地优先：发布包不含模型权重、书库实际内容、日志或本机使用数据，仅含出厂默认配置模板与空数据文件；首次打开书库为空属正常现象。"
        ],
        "tags": [
          "本地 GGUF",
          "离线书库",
          "角色卡制作",
          "全模态（语音/图像/视频/ASR/OCR/音乐/VC）",
          "远程互联"
        ]
      },
      {
        "id": "fe-diyai-voice",
        "visual": "",
        "icon": "desktop",
        "num": "03",
        "kicker": "WINDOWS VOICE · 实时变声",
        "title": "选一段参考音色，实时换成你的声音",
        "short": "Windows 实时变声软件：参考音频直换音色，不用训练、不用转写校准；内置音色提取器自动拆说话人、去背景音乐、统一响度；MeanVC2 120ms + WASAPI 低延迟；精简集成包含自研框架 + 可商用的 UVR/CAM++ 模型 + 精简运行环境（Python/依赖/CUDA/FFmpeg，约 2.0 GB）；不含 MeanVC2（未授权）、VB-Cable（需授权），需另行准备。",
        "long": [
          "旧做法要先把目标声音转写成中文稿、自己照读、再对比校准；现在改成参考音频直换：把目标人的一段干净语音作为参考，软件用 MeanVC2 实时把你的麦克风换成这个音色。换音色就是换参考音频，不训练、不为每个声音单独存模型。",
          "精简集成包含自研框架（主程序/服务/提取脚本/文档/出厂配置）、可商用的 UVR 人声净化模型、CAM++ 声纹模型（附许可/归属）与精简运行环境（Python 3.11/依赖/CUDA/FFmpeg，约 2.0 GB，已随包）；MeanVC2 未获再分发授权、不随包；VB-Cable 为第三方驱动，需自行安装或取得授权。软件会自动定位 MeanVC2 模型与模型装载器；目标音色由你自行从合法来源提取或选择 wav。放置方法见包内《依赖说明.txt》。"
        ],
        "bullets": [
          "参考音频直换音色：下拉选音色 → 应用 → 开始变声；运行中切换参考会热切换（约 0.4 秒重算音色），不需要训练或旧校准流程。",
          "音色提取器：导入视频/音频，自动拆说话人、 CAM++ 聚类；对目标说话人用 MDX-Net 去背景音乐/伴奏、响度统一约 -23dB，原始拼接另存 _raw；音色下拉自动去重并优先净化版。",
          "低延迟：输入/输出自动优先 Windows WASAPI，实测（RTX 3080、120ms 档、3 步）端到端估算约 0.24–0.26 秒；连续运行 xruns=0；不含 VB-Cable/微信/系统缓冲。",
          "电脑盲可用：主界面只留「主通道」「虚拟声卡」；底部自检行直接显示模型/音色/净化状态；模型装载器位置自动查找，找不到才选一次；耳返/设备/启动错误都有中文提示。",
          "精简集成包：含自研框架 + UVR/CAM++ 模型（附许可/归属）+ 精简运行环境（Python/依赖/CUDA/FFmpeg，约 2.0 GB）；不含 MeanVC2（未授权）、VB-Cable（需授权），也不含示例音色、旧校准录音、提取结果或本机使用数据；依赖放置见《依赖说明.txt》《环境说明.txt》。"
        ],
        "tags": [
          "参考音频直换音色",
          "MeanVC2 120ms",
          "WASAPI 低延迟",
          "音色提取 / 去 BGM",
          "精简集成包 · UVR/CAM++ 已含"
        ]
      },
      {
        "id": "fe-diyai-screenrec",
        "visual": "",
        "icon": "desktop",
        "num": "04",
        "kicker": "WINDOWS SCREEN RECORDER · 录屏与 AI 字幕",
        "title": "录屏收进托盘，成片带字幕直接发",
        "short": "Windows 本地录屏工具：全屏 / 窗口 / 区域录制，系统声 + 麦克风，默认竖屏 9:16 成片；托盘后台不抢前台，支持独立工作区与异常恢复；AI 字幕按需调用模型装载器的 ASR 模型，生成 SRT 并烧录成片。",
        "long": [
          "默认收在系统托盘里运行，不占桌面、不抢前台；支持全屏（可指定显示器）、窗口与区域三种画面，系统声音与麦克风分别开关、选设备与调音量，默认输出 1080×1920 竖屏成片，也可横屏原比例或同步双份。",
          "录完后结果栏与托盘菜单会提供“生成字幕（AI）”：调用最新版 DIY-AI 模型装载器本机控制接口按需选择/加载 ASR 模型（多个模型可选，1–3 号槽位占用时由用户决定替换或取消，4 号不参与），转写麦克风讲解，导出 SRT 并烧录带字幕成片，原片保留。设置里的 AI 字幕页显示连接状态、重新检测与模型装载器位置自动查找/浏览，“怎么设置？”提供步骤帮助，无需提前手动启动 ASR 槽位或连接密码；也可把 HTML / 图片 / 文件放进可选工作区，自动锁定新窗口作为录制目标。"
        ],
        "bullets": [
          "托盘后台：默认启动、关闭主窗口和开始录制时收进托盘；停止录制后不弹回主窗口、不抢焦点；F9/F10 全局热键默认关闭，可在设置里开启。",
          "三种画面：全屏、窗口（列表或点选）、区域框选；右侧实时预览，竖屏下就是最终构图；可选独立工作区载入 HTML / 图片 / 文件并自动锁定新窗口。",
          "成片：竖屏 9:16（铺满裁剪 / 完整留边，可拖动取景）、横屏原比例、同步双份；20 / 25 / 30 / 60 fps，标准 / 高清 / 超清画质。",
          "声音：系统声音与麦克风各自开关、选设备、0–200% 音量；AI 字幕只转写麦克风单轨。",
          "AI 字幕：在设置 → AI 字幕 中连接本机模型装载器并按需调用“语音识别（ASR）”模型（/control/v1；无需提前启动槽位或连接密码）；本包不含 ASR / LLM 模型权重；只有点击“生成字幕（AI）”时才通过本机回环接口调用。",
          "可靠性：输出目录、磁盘空间检查、临时文件清理，以及异常退出后下次打开主窗口时的录制恢复。"
        ],
        "tags": [
          "全屏 / 窗口 / 区域",
          "竖屏 9:16",
          "托盘后台",
          "AI 字幕",
          "独立工作区"
        ]
      },
      {
        "id": "fe-diy-earn",
        "visual": "",
        "icon": "book",
        "num": "05",
        "kicker": "DIY 小工具 · 收益账簿",
        "title": "散落各站的收益，收进一本本地账本",
        "short": "Android 收益账簿聚合工具：用「网页标定」在应用内登录任意网站点选收益数字生成配方，没有网页可抓的渠道用「手动记录」补一笔；多账户、多字段、不同单位汇总到同一本本机加密账簿。",
        "long": [
          "不绑定具体平台，也不要求配置 API Key：你平时在哪看收益，就在应用里标定哪个页面；没有网页可标，就手动记一笔。账户、抓取配方与收益快照都保存在本机，统一加密。",
          "应用只做收益 / 余额的记录、汇总与提醒，不代管资金，不提供提现、交易或充值功能；不内置任何网站模板，也不提供 AI 平台余额查询或 API Key 配置。"
        ],
        "bullets": [
          "网页标定：在应用内打开目标网站并登录自己的账户，逐个点选收益数字生成抓取配方，支持多字段、登录态特征与刷新按钮；页面改版后随时重新标定。",
          "手动记录：添加手动账户，填写显示名称、分类、多项收益字段与自由文本单位；手动账户不会自动刷新，可随时进入详情重新记录，并与其他账户一起展示、汇总。",
          "主字段入总账：每个账户第一个字段为主字段，计入收益总额，其余字段只看明细；可逐个账户关闭「计入总额」，百分比 / 比例字段只展示。",
          "按单位汇总：元、美元、积分、小时等按单位分别求和，不做汇率折算、不跨单位混算；可按自媒体、推广联盟、理财、其他、手动筛选，「字段汇总」按字段名看跨账户明细。",
          "后台守护与报警：常驻前台服务 + 15 秒心跳 + 闹钟看门狗，支持开机自启；默认 15 分钟刷新一次，可按账户覆盖周期；低余额、登录失效、主字段缺失或页面改版记入报警中心。",
          "7 套主题与加密：内置青竹账本、翡翠钱包、鎏金账簿等 7 套主题与自定义主色，支持隐藏金额；账户与配方使用 AES-256-GCM 本机加密、Android Keystore 托管密钥。"
        ],
        "tags": [
          "网页标定",
          "手动记录",
          "按单位汇总",
          "后台守护",
          "本机加密"
        ]
      },
      {
        "id": "fe-diy-balance",
        "visual": "",
        "icon": "shield",
        "num": "06",
        "kicker": "DIY 小工具 · 余额监控",
        "title": "模型账户余额，收进一块余额面板",
        "short": "Android API 模型账户余额监控工具：官方平台、套餐余量、New API / One API 与 Sub2API 中转站，以及任意可登录站点和手动余额，统一到一块面板；后台自动守护，余额不足或登录失效第一时间提醒。",
        "long": [
          "不用逐个平台登录看余额，也不用担心模型 Key 突然没钱：把官方平台、套餐余量、中转站和手动余额放进同一块面板，后台定时刷新，低于阈值或登录失效时提醒；凭据与余额快照只保存在本机并加密。",
          "官方平台与中转站按各自接口读取余额；暂无公开余额接口的平台，用网页标定或手动余额接入。自动查询结果取决于你自己的 API Key 与配置。"
        ],
        "bullets": [
          "官方与中转站：预置 DeepSeek、Kimi（国内 / 国际）、硅基流动、阶跃星辰、MiniMax 开放平台、OpenRouter、Novita AI、智谱 GLM Coding Plan 等；支持 New API / One API、Sub2API 中转站，也可用网页标定接入任意可登录站点或手动记账。",
          "网页标定：中转站标定支持 4 个余额槽位，每个槽位可自定义名称、顺序与标题位置，币种自动识别或指定 CNY / USD / %；登录后点选余额数字、登录态特征与刷新按钮即可生成配方。",
          "快照与折算：总览先显示最近一次加密余额快照，再后台异步刷新；可按国内、海外、中转 / 聚合、套餐余量、手动筛选；美元按自定义汇率折算入总余额，百分比套餐余量单独展示、不计入总余额。",
          "后台守护：常驻前台服务 + 15 秒心跳 + 15 分钟闹钟看门狗，支持开机自启与忽略电池优化入口；默认每 15 分钟刷新一次，可按账户单独覆盖，失败时保留上次加密快照并标记过期。",
          "报警中心：为每个账户设置低余额阈值；余额 / 余量过低、登录态失效、Key 或访问令牌失效、404、站点不可访问或网页元素改版时记录并通知；保留未读与历史记录，支持发送测试报警。",
          "6 套主题与加密：星云深空、极光矩阵、赛博脉冲、钛金灰域、量子晨曦、熔岩红移 6 套主题与自定义主色，支持隐藏金额与 TOKEN 图标；API Key、令牌、配方与快照 AES-256-GCM 本机加密。"
        ],
        "tags": [
          "官方平台",
          "中转站",
          "网页标定",
          "后台守护",
          "本机加密"
        ]
      }
    ],
    pages: {
      features: {
      "eyebrow": "FEATURES / 功能",
      "title": "六款**独立软件**，各有各的能耐。",
      "sub": "DIY-AI 手机端、模型装载器、麦克风美声与录屏工作台是四款主程序：手机端与装载器可通过房间号 + Key 互通本地模型与离线书库（PC 端首次使用信令前需手机授权），麦克风美声用参考音频直换实时音色，录屏工作台负责本地录制与 AI 字幕；DIY收益、DIY余额是两款 Android 小工具，分别汇总各站收益与监控模型账户余额。六款软件的数据默认都保存在本机，不注册账号。",
      "meta": [
        "DIY-AI 手机端",
        "DIY-AI 模型装载器",
        "DIY-AI 麦克风美声",
        "DIY-AI 录屏工作台",
        "DIY收益",
        "DIY余额",
        "无账号",
        "本机保存"
      ],
      "stepsEyebrow": "GET STARTED / 三步开始",
      "stepsTitle": "从下载到第一句对话，**三步**。",
      "steps": [
        {
          "title": "装好 DIY-AI 模型装载器",
          "text": "下载并完整解压 Windows 端的 DIY-AI 模型装载器，按需选择模型与书库所在目录，即可在本地开始对话、阅读与创作。"
        },
        {
          "title": "装上手机端，随身对话",
          "text": "安装 Android 手机端，可加载手机本机 GGUF 模型或配置模型接口后随身对话；角色卡专区支持 AI 一键生成角色卡，还可添加多个 AI 并分别设置头像、人设与音色。"
        },
        {
          "title": "手机与电脑互联",
          "text": "PC 端首次使用信令前需由手机端授权（电脑屏幕上的 8 位授权码）；授权后电脑端「远程互联」创建房间，手机在「组网」填同一房间号 + Key 并加入；之后手机可经 P2P 使用电脑上的模型和离线书库，并把角色卡一键载入手机专区。DIY收益、DIY余额在下载页单独获取。"
        }
      ]
    },
      cards: {
        eyebrow: 'ASSETS / 素材下载',
        title: '挑一张图，**直接下载**。',
        sub: '素材来自网站素材库，共 **{count}** 项。点击图片可完整查看大图与介绍：4K 主图可直接下载，2K、1080P 由 4K 主图实时生成；手机竖屏先搜索手机型号自动匹配尺寸，再由你自己拖动裁剪后下载；全部为可商用素材，来源网站、署名与授权逐图写明。',
        hint: '4K 主图保存在站内，点击「下载 4K 主图」即可直接保存；2K、1080P 在点击时由服务器从 4K 主图实时生成；手机竖屏搜索手机型号后进入裁剪界面，由你拖动选择保留的画面再下载，系统不会替你决定裁剪位置。每张图均可商用，来源与授权以弹窗内的「来源与授权」为准。',
        searchPlaceholder: '搜素材名称、标签或分类…',
        loadMore: '加载更多',
        emptyTitle: '没有找到匹配的素材',
        emptyText: '换一个关键词，或者切回「全部」分类再看看。',
      },
      downloads: {
        eyebrow: 'DOWNLOADS / 软件发布',
        title: '下载，**然后把它带走**。',
        sub: '',
        installEyebrow: 'INSTALL / 安装',
        installTitle: '拿到文件之后，**怎么开始**。',
        steps: [
          { num: 'APK', title: 'DIY-AI 手机端', text: '用手机浏览器下载 APK，按系统提示允许「安装未知应用」。本版本（v1.56 / 292）与上一发布版 v1.54（290）同包名、同签名，可直接覆盖升级并保留本地数据；v290 等同包名版本会被覆盖升级，更早且包名不同的旧版可共存安装，不会覆盖该旧版或迁移其旧数据；安装后无需注册即可使用。界面与主题体验修复——所有主题统一保持新版界面布局（左侧抽屉导航 + 顶栏三杠/齿轮快捷入口），切换主题只改变配色与动效；「搜全部对话」改为跟随当前主题样式的应用内搜索面板（圆角搜索框 + 实时结果列表），支持清空、点击结果跳转到对应消息。其余功能与上一发布版 v1.54（290）一致。' },
          { num: 'PC', title: 'DIY-AI 模型装载器', text: '下载并完整解压 ZIP，运行电脑端程序；首次使用请先阅读并同意使用须知，再选择模型所在文件夹（自动识别类型与参数）和书库所在目录。' },
          { num: 'VC', title: 'DIY-AI 麦克风美声', text: '下载并解压精简集成包（已含精简运行环境 Python/依赖/CUDA/FFmpeg，约 2.0GB，UVR/CAM++ 已随包）；MeanVC2 模型/代码与 VB-Cable 另行准备；运行 麦克风美声.exe，首次启动阅读并同意使用须知，用音色提取器准备目标音色；开始变声后在微信/游戏里把麦克风选成「美声」。' },
          { num: 'REC', title: 'DIY-AI 录屏工作台', text: '下载并完整解压 ZIP，运行 录屏工作台.exe；程序默认收进系统托盘，左键托盘图标打开主界面；需要 AI 字幕时在“设置 → AI 字幕”里接入本机模型装载器（按需调用 ASR 模型，无需提前启动槽位或连接密码）。' },
          { num: '互联', title: '连接手机与电脑', text: 'PC 端首次使用信令前需由手机端授权（电脑屏幕上的 8 位授权码）；授权后电脑端「远程互联」点「创建房间」得到房间号 + Key，手机在「组网」里填同一组房间号 + Key 并点「加入房间」，即可经 P2P 使用电脑上的模型与离线书库，并可在电脑书库角色卡详情点「载入手机角色卡」把角色卡一键载入手机「角色卡专区」。' },
        ],
        changelogTitle: 'DIY-AI Android 端最近更新日志',
        note: '',
      },
      nav: {
        eyebrow: 'NAVIGATION / 导航',
        title: '一张**AI 导航图**。',
        sub: 'AI 工具、DIY 硬件、素材站点——都是平时自己会点的入口。分类与条目来自网站后台的导航配置。',
        searchPlaceholder: '搜导航名称或描述…',
      },
    },
  };

  const SCHEMA = [
    { group: '首页 · 主视觉', fields: [
      ['home.hero.eyebrow', '顶部小标签', 'text'],
      ['home.hero.title.0', '主标题 · 第 1 行', 'text'],
      ['home.hero.title.1', '主标题 · 第 2 行', 'text'],
      ['home.hero.title.2', '主标题 · 第 3 行', 'text'],
      ['home.hero.lead', '主视觉说明（可用 **加粗**）', 'textarea'],
      ['home.hero.meta.0', '特性小标签 1', 'text'],
      ['home.hero.meta.1', '特性小标签 2', 'text'],
      ['home.hero.meta.2', '特性小标签 3', 'text'],
      ['home.hero.meta.3', '特性小标签 4', 'text'],
      ['home.hero.cta.0', '主按钮 · 手机端', 'text'],
      ['home.hero.cta.1', '主按钮 · 电脑端', 'text'],
      ['home.hero.cta.2', '主按钮 · 素材', 'text'],
      ['home.hero.stats.0', '统计 1 · 素材', 'text'],
      ['home.hero.stats.1', '统计 2 · 导航', 'text'],
      ['home.hero.stats.2', '统计 3 · 客户端', 'text'],
      ['home.hero.stats.3', '统计 4 · 签到数（前台固定显示）', 'text'],
    ]},
    { group: '功能页', fields: [
      ['pages.features.eyebrow', '眉标', 'text'],
      ['pages.features.title', '页面标题', 'text'],
      ['pages.features.sub', '页面说明', 'textarea'],
      ['pages.features.meta.0', '标签 1', 'text'],
      ['pages.features.meta.1', '标签 2', 'text'],
      ['pages.features.meta.2', '标签 3', 'text'],
      ['pages.features.meta.3', '标签 4', 'text'],
      ['pages.features.meta.4', '标签 5', 'text'],
      ['pages.features.meta.5', '标签 6', 'text'],
      ['pages.features.meta.6', '标签 7', 'text'],
      ['pages.features.meta.7', '标签 8', 'text'],
      ['pages.features.stepsEyebrow', '三步 · 眉标', 'text'],
      ['pages.features.stepsTitle', '三步 · 标题', 'text'],
      ['pages.features.steps.0.title', '步骤 1 · 标题', 'text'],
      ['pages.features.steps.0.text', '步骤 1 · 说明', 'textarea'],
      ['pages.features.steps.1.title', '步骤 2 · 标题', 'text'],
      ['pages.features.steps.1.text', '步骤 2 · 说明', 'textarea'],
      ['pages.features.steps.2.title', '步骤 3 · 标题', 'text'],
      ['pages.features.steps.2.text', '步骤 3 · 说明', 'textarea'],
    ]},
    { group: '素材页', fields: [
      ['pages.cards.eyebrow', '眉标', 'text'],
      ['pages.cards.title', '页面标题', 'text'],
      ['pages.cards.sub', '页面说明（可用 **加粗**、{count}）', 'textarea'],
      ['pages.cards.hint', '顶部「怎么下载」说明', 'textarea'],
      ['pages.cards.searchPlaceholder', '搜索框占位', 'text'],
      ['pages.cards.loadMore', '加载更多按钮', 'text'],
      ['pages.cards.emptyTitle', '空结果标题', 'text'],
      ['pages.cards.emptyText', '空结果说明', 'textarea'],
    ]},
    { group: '下载页', fields: [
      ['pages.downloads.eyebrow', '眉标', 'text'],
      ['pages.downloads.title', '页面标题', 'text'],
      ['pages.downloads.sub', '页面说明', 'textarea'],
      ['pages.downloads.installEyebrow', '安装 · 眉标', 'text'],
      ['pages.downloads.installTitle', '安装 · 标题', 'text'],
      ['pages.downloads.steps.0.num', '步骤 1 · 标签', 'text'],
      ['pages.downloads.steps.0.title', '步骤 1 · 标题', 'text'],
      ['pages.downloads.steps.0.text', '步骤 1 · 说明', 'textarea'],
      ['pages.downloads.steps.1.num', '步骤 2 · 标签', 'text'],
      ['pages.downloads.steps.1.title', '步骤 2 · 标题', 'text'],
      ['pages.downloads.steps.1.text', '步骤 2 · 说明', 'textarea'],
      ['pages.downloads.steps.2.num', '步骤 3 · 标签', 'text'],
      ['pages.downloads.steps.2.title', '步骤 3 · 标题', 'text'],
      ['pages.downloads.steps.2.text', '步骤 3 · 说明', 'textarea'],
      ['pages.downloads.steps.3.num', '步骤 4 · 标签', 'text'],
      ['pages.downloads.steps.3.title', '步骤 4 · 标题', 'text'],
      ['pages.downloads.steps.3.text', '步骤 4 · 说明', 'textarea'],
      ['pages.downloads.steps.4.num', '步骤 5 · 标签', 'text'],
      ['pages.downloads.steps.4.title', '步骤 5 · 标题', 'text'],
      ['pages.downloads.steps.4.text', '步骤 5 · 说明', 'textarea'],
      ['pages.downloads.changelogTitle', '更新日志标题', 'text'],
      ['pages.downloads.note', '下载页底部说明', 'textarea'],
    ]},
    { group: '导航页', fields: [
      ['pages.nav.eyebrow', '眉标', 'text'],
      ['pages.nav.title', '页面标题', 'text'],
      ['pages.nav.sub', '页面说明', 'textarea'],
      ['pages.nav.searchPlaceholder', '搜索框占位', 'text'],
    ]},
  ];

  const META_FIELDS = [
    ['siteName', '站点名称（浏览器标题 / 页脚）', 'text'],
    ['tagline', '副标题（浏览器标题）', 'text'],
    ['brandSub', '页头小字', 'text'],
    ['owner', '署名', 'text'],
    ['since', '起始年份', 'text'],
    ['intro', '站点简介（首页页脚）', 'textarea'],
    ['footer', '页脚版权行', 'text'],
    ['footerTags', '页脚标签（逗号分隔）', 'text'],
    ['icpText', '备案号', 'text'],
    ['icpHref', '备案链接', 'text'],
    ['footerNote', '页脚右侧小字', 'text'],
  ];

  function getPath(obj, path) {
    return String(path).split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
  }
  window.DIYAI_SITE_DEFAULTS = D;
  window.DIYAI_SITE_SCHEMA = SCHEMA;
  window.DIYAI_META_FIELDS = META_FIELDS;
  window.DIYAI_SITE_META_DEFAULTS = {
    brandSub: 'WASABI LAB · 本地 AI 终端',
    footerTags: ['本地优先', '无账号', '无第三方埋点'],
    icpText: '吉ICP备2026013381号',
    icpHref: 'https://beian.miit.gov.cn/',
    footerNote: '本地优先 · 不上传 · 不追踪',
  };
})();