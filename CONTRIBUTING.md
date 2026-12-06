# 参与贡献

感谢你愿意花时间。这个项目很小，所以流程也尽量简单。

## 提 Issue 之前

1. 确认你的 Node 版本 ≥ 18（`node -v`）。
2. 先看一眼 [README 的「抓不到数据？先看证书」](README.md#抓不到数据先看证书) ——大部分「没有数据」的问题都出在本地代理或加速工具的证书上，而不是代码。
3. 搜索一下已有的 Issue，避免重复。

提 Issue 时请带上：操作系统、Node 版本、复现步骤、控制台报错原文（后端日志和开发者工具里的都算）。

## 提 PR

```bash
git clone https://github.com/huangruixuan/02.git
cd 02
npm install
git checkout -b feat/your-feature
# 改完自测
npm start
```

提交前请自行确认：

- [ ] `node --check server.js` 通过（CI 也会跑这个）
- [ ] 桌面模式和网页模式（`npm run start:web`）都还能正常出数据
- [ ] 没有把 `certs/`、`node_modules/`、`dist/` 或任何密钥提交进来
- [ ] 一个 PR 只做一件事，标题能一眼看懂

## 代码风格

- 后端保持**零运行时依赖**（只用 Node 内置模块），这是本项目的底线。
- 前端是单文件 `public/index.html`，不引入构建工具；新增样式沿用现有的 CSS 变量。
- 注释写「为什么」，别写「是什么」。

## Commit message

用的是一种简化版的 Conventional Commits：

```
feat: 新增语言筛选记忆
fix: 修复兜底源缺少新增星数
docs: 补充证书排查步骤
chore: 升级 electron
```

## 行为准则

参与本项目即表示同意遵守 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。