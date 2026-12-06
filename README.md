# GitHub 爆火榜 · 桌面挂件

一个钉在桌面上、常驻置顶的小挂件，实时看 GitHub 上「今日/本周/本月」最火的开源项目。

## 特性
- 🪟 无边框 / 透明 / 可拖拽 / **总在最前** 的小窗口，系统托盘常驻
- 🔥 今日 / 本周 / 本月 切换（= 该周期内新增 Star，真正的"爆火"信号）
- 🌐 按 20 种编程语言筛选
- ⏱ 每 10 分钟自动刷新，也可点右上角手动刷新
- 🖥 跨平台：Windows / macOS / Linux

## 运行（开发模式）
需要先装好 [Node.js](https://nodejs.org/)（16+）。

```bash
cd github-trending-widget
npm install        # 会按你的系统自动下载对应平台的 Electron
npm start          # 弹出桌面挂件
```

## 打包成安装包（可选）
```bash
npm run dist:win     # Windows -> dist/*.exe (NSIS 安装包)
npm run dist:mac     # macOS   -> dist/*.dmg
npm run dist:linux   # Linux   -> dist/*.AppImage
```
> 注意：`electron-builder` 一般要在目标系统上打包；跨平台打包需要额外工具链。
> 只给自己用的话，`npm start` 已经足够。

## 目录结构
```
github-trending-widget/
├── package.json          # 依赖与打包配置
├── server.js             # 零依赖后端：抓 GitHub Trending，失败自动切 Search API 兜底，5 分钟缓存
├── gen-icons.js          # 生成 PNG 图标（可选，已生成好）
├── electron/
│   ├── main.js           # Electron 主进程：内嵌启动后端 + 创建挂件窗口 + 托盘
│   └── preload.js        # 安全桥：只暴露窗口最小化/关闭/置顶
└── public/
    ├── index.html        # 界面（暗色卡片 / 切换 / 筛选 / 自动刷新；?widget=1 时启用挂件外壳）
    ├── manifest.webmanifest / sw.js   # PWA 支持（网页模式用）
    └── icon-192.png / icon-512.png / icon.svg
```

## 使用小贴士
- 拖动：按住窗口顶部标题条拖动。
- 关闭（✕）只是隐藏到托盘；真正退出请用托盘右键 → 退出。
- 📌 按钮切换"总在最前"。
- 数据源为 GitHub Trending 页面；若某次抓取超时会自动用 GitHub Search API 兜底，右下角会显示"兜底源"。

## 说明
本仓库由 AI 助手在无显示器的 Linux(arm64) 沙箱内构建，**代码逻辑与后端接口均已验证**，但 GUI 需在你本机运行 `npm start` 查看。
