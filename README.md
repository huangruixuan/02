# GitHub 爆火榜 · 桌面挂件

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](https://nodejs.org/)
[![Electron](https://img.shields.io/badge/electron-31-2B2E3A.svg)](https://www.electronjs.org/)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey.svg)](#)

一个钉在桌面角落、常驻置顶的小挂件，实时看 GitHub 上「今日 / 本周 / 本月」涨星最快的开源项目。

![界面截图](docs/screenshot.png)

> 上图为 Web / PWA 视图。桌面模式是去掉标题栏、透明圆角、可拖动、总在最前的挂件窗口，关闭后收进系统托盘。

## 特性

- **真·爆火信号**：展示的是该周期内**新增的 Star**，不是总星数
- **无边框挂件**：透明、圆角、可拖拽、总在最前，托盘常驻，关闭不等于退出
- **19 种语言**筛选，今日 / 本周 / 本月 一键切换
- **三个数据源策略**：抓取 trending → 失败切 GitHub Search API → 服务端 5 分钟缓存兜底
- **前端一体两用**：同一套界面既能跑在 Electron 里，也能作为 PWA 装进浏览器

## 快速开始

需要 Node.js 18+（推荐 20）。

```bash
git clone https://github.com/huangruixuan/02.git
cd 02
npm install     # 会按系统下载对应平台的 Electron
npm start       # 弹出桌面挂件
```

只想要网页版：

```bash
npm run start:web     # 然后打开 http://127.0.0.1:8000
```

拖动：按住窗口顶部细条拖动。关闭（✕）只是隐藏到托盘，真正退出请用托盘右键 → 退出。📌 按钮切换「总在最前」。

## 数据从哪来

1. **主源**：抓取 `github.com/trending` 页面，解析仓库名、语言、总星数、周期内新增星数。
2. **兜底**：主源超时或被限流时，改用 GitHub Search API（近 30 天创建、星数 > 200 的仓库）。

已知限制：

- 兜底状态下拿不到「周期新增星数」，三个时间维度看到的是同一批「新星」，界面会标注「兜底源」。
- 未鉴权的 Search API 限流约 10 次/分钟，密集点击刷新仍可能失败。

## 抓不到数据？先看证书

如果界面一直提示 `抓取出错`，且后端日志里有 `UNABLE_TO_VERIFY_LEAF_SIGNATURE`，说明本机的 **GitHub 加速工具 / 公司代理在做 TLS 中间人**（用自签根证书签发了 github.com 的证书）。浏览器走 Windows 证书库所以没事，但 Node 只认自带的 CA 列表，于是校验失败。

处理办法（追加信任，不关闭校验）：

```bash
npm run export-ca      # 从 Windows 证书库导出加速工具的根证书 -> certs/local-ca.pem
npm start              # 重启生效
```

自动没找到时，先列出本机可疑根证书，再把关键字传给脚本：

```powershell
Get-ChildItem Cert:\LocalMachine\Root | Where-Object { $_.Subject -notlike "*Microsoft*" } | Select Subject,NotAfter
powershell -ExecutionPolicy Bypass -File scripts/export-local-ca.ps1 -Match '*证书里的关键字*'
```

也支持用环境变量指定任意 PEM（优先级最高）：

```powershell
$env:GH_WIDGET_EXTRA_CA = "D:\path\to\ca.pem"; npm start
```

> `certs/` 已加入 .gitignore：这是「你本机」的信任锚，不该随仓库或安装包分发。
> 不要用 `rejectUnauthorized: false` 之类的办法全局关掉校验，那等于把 GitHub 流量交给任何中间人。

打包成 exe 分发时 `certs/` 不会进 asar，改用下面任一方式（优先级从高到低）：

1. 环境变量 `GH_WIDGET_EXTRA_CA` 指向你的 PEM；
2. 把 PEM 命名为 `local-ca.pem` 放进应用数据目录：
   - 开发模式 `%APPDATA%\github-trending-widget\`
   - 安装版 `%APPDATA%\GitHub爆火榜\`
3. 项目内 `certs/local-ca.pem`（仅开发模式有效）。

> 只支持追加信任，代码里没有任何关闭证书校验的开关。

## 打包

```bash
npm run dist:win     # Windows -> dist/*.exe (NSIS 安装包)
npm run dist:mac     # macOS   -> dist/*.dmg
npm run dist:linux   # Linux   -> dist/*.AppImage
```

`electron-builder` 一般要在目标系统上打包；跨平台打包需要额外工具链。只给自己用的话，`npm start` 已经足够。

## 目录结构

```
02/
├── package.json            # 依赖与打包配置
├── server.js               # 零依赖后端：抓 GitHub Trending，失败切 Search API，5 分钟缓存
├── gen-icons.js            # 零依赖生成 PNG 图标（zlib + crc32 手写，不需要图形库）
├── scripts/
│   └── export-local-ca.ps1 # 导出本机加速工具的根证书，供 Node 追加信任
├── electron/
│   ├── main.js             # 主进程：内嵌启动后端 + 挂件窗口 + 托盘
│   └── preload.js          # 安全桥：只暴露最小化/关闭/置顶
├── public/
│   ├── index.html          # 界面（暗色卡片 / 切换 / 筛选 / 自动刷新；?widget=1 启用挂件外壳）
│   ├── manifest.webmanifest / sw.js   # PWA 支持（网页模式用）
│   └── icon-192.png / icon-512.png / icon.svg
└── docs/
    └── screenshot.png
```

## 参与贡献

欢迎提 Issue 和 PR，细节见 [CONTRIBUTING.md](CONTRIBUTING.md)。安全问题请按 [SECURITY.md](SECURITY.md) 私下报告，不要公开开 Issue。

## License

[MIT](LICENSE) © 2026 huangruixuan