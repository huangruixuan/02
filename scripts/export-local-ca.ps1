<#
.SYNOPSIS
  把本机「加速工具 / 代理」的根证书导出为 PEM，供本项目 server.js 追加信任。

.DESCRIPTION
  很多 GitHub 加速工具（如 Watt Toolkit / SteamTools / 部分公司代理）会在本机
  做 TLS 中间人，用自签根证书签发 github.com 的证书。
  浏览器走 Windows 证书库所以正常，但 Node 只用自带的 CA 列表，
  于是报 UNABLE_TO_VERIFY_LEAF_SIGNATURE。
  本脚本从 Windows 证书库导出该根证书，写成 certs/local-ca.pem。

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/export-local-ca.ps1
  powershell -ExecutionPolicy Bypass -File scripts/export-local-ca.ps1 -Match '*SteamTools*'
#>
param(
  [string]$Match = '*SteamTools*',
  [string]$OutFile = ''
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
if (-not $OutFile) { $OutFile = Join-Path $root 'certs\local-ca.pem' }
$outDir = Split-Path -Parent $OutFile
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir | Out-Null }

Write-Host "正在 Windows 证书库中查找根证书：$Match"
$candidates = @()
foreach ($store in @('Cert:\LocalMachine\Root', 'Cert:\CurrentUser\Root')) {
  $candidates += Get-ChildItem $store -ErrorAction SilentlyContinue |
    Where-Object { $_.Subject -like $Match -or $_.FriendlyName -like $Match }
}

if (-not $candidates -or $candidates.Count -eq 0) {
  Write-Warning "没找到匹配的根证书。"
  Write-Host "可先用下面这条命令列出所有可疑的本地根证书，再把它填给 -Match："
  Write-Host '  Get-ChildItem Cert:\LocalMachine\Root | Where-Object { $_.Subject -notlike "*Microsoft*" } | Select Subject,NotAfter'
  exit 1
}

# 去重（同一张证书可能同时装在 LocalMachine 和 CurrentUser）
$seen = @{}
$unique = @()
foreach ($c in $candidates) {
  if (-not $seen.ContainsKey($c.Thumbprint)) { $seen[$c.Thumbprint] = $true; $unique += $c }
}

foreach ($c in $unique) {
  Write-Host ("  * " + $c.Subject)
  Write-Host ("    指纹 " + $c.Thumbprint + " / 到期 " + $c.NotAfter)
}

# 多张时全部写入同一个 PEM（Node 的 ca 支持多证书拼接）
$parts = @()
foreach ($c in $unique) {
  $b64 = [Convert]::ToBase64String($c.RawData, 'InsertLineBreaks')
  $parts += "-----BEGIN CERTIFICATE-----`r`n$b64`r`n-----END CERTIFICATE-----"
}
[IO.File]::WriteAllText($OutFile, ($parts -join "`r`n") + "`r`n", (New-Object System.Text.UTF8Encoding($false)))

Write-Host ""
Write-Host "已写入 $OutFile" -ForegroundColor Green
Write-Host "重启应用（npm start）后生效。"
Write-Host "注意：该文件是本机专属信任锚，已加入 .gitignore，不要提交到仓库。"