# 安全策略

## 支持的版本

项目处于早期阶段，只维护 `main` 分支上的最新版本。

## 报告漏洞

**请不要公开开 Issue。** 请通过以下任一方式私下告知：

1. GitHub 的 [私密漏洞报告](https://docs.github.com/zh/code-security/security-advisories/guidance-on-reporting-and-writing/privately-reporting-a-security-vulnerability)：仓库页面 → Security → Report a vulnerability；
2. 或直接邮件联系仓库维护者（见 GitHub 个人主页）。

请尽量包含：影响版本、复现步骤、可能的后果。我会在收到后 7 天内回复，确认问题后修复并在 Release Notes 里致谢（如果你愿意署名）。

## 本项目相关的安全边界

这些是**设计如此**，不算漏洞，但欢迎讨论：

- 本地后端默认监听 `127.0.0.1`，只服务本机，不对外网开放。
- 抓取只针对 `github.com` 与 `api.github.com` 两个固定域名，不接受任意 URL 输入。
- 渲染进程关闭了 `nodeIntegration`，只通过 `preload.js` 暴露最小窗口控制接口。
- `certs/local-ca.pem` 用于追加信任本机代理根证书，**只追加、不关闭校验**；任何试图全局禁用证书校验的 PR 都不会被合并。

## 已知的使用风险（请知情）

如果你使用了 GitHub 加速工具或公司代理，它们通过中间人证书解密流量。一旦你在 `certs/local-ca.pem` 里信任了它的根证书，该工具就具备解密你所有 github.com 流量的能力，包括你可能填写的 token。这是这类工具的固有代价，不是本项目引入的。