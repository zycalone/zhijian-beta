# 把官网构建并推送到 Gitee 仓库，然后尝试通过 API 开启 Gitee Pages。
# 用法：
#   pwsh -NoProfile -File tools/deploy-gitee.ps1 -User <Gitee用户名> -Token <私人令牌> [-Repo zhijian] [-Branch master] [-Force]
# 令牌只在本次命令里使用，不会写进仓库、远程地址或任何文件。
param(
  [Parameter(Mandatory = $true)][string]$User,
  [Parameter(Mandatory = $true)][string]$Token,
  [string]$Repo = 'zhijian',
  [string]$Branch = 'master',
  [string]$BaseUrl = '',
  [switch]$Force,
  [switch]$SkipRebuild
)
$ErrorActionPreference = 'Stop'
$site = Split-Path $PSScriptRoot -Parent
Set-Location $site
if (-not $BaseUrl) { $BaseUrl = "https://$User.gitee.io/$Repo/" }
$BaseUrl = $BaseUrl.TrimEnd('/') + '/'
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = 'D:\qq机器人\SnowLuma\node.exe' }
if (-not (Test-Path $node)) { throw '找不到 node，可用环境变量或直接改脚本里的路径' }

Write-Host "1/5 按正式地址重新构建：$BaseUrl"
if (-not $SkipRebuild) {
  $env:SITE_BASE_URL = $BaseUrl
  & $node build.mjs
  if ($LASTEXITCODE -ne 0) { throw '构建失败' }
}

Write-Host '2/5 提交本地改动'
if (-not (Test-Path '.git')) {
  git init -q
  git config user.name 'zhijian-site'
  git config user.email 'zhijian-site@localhost'
}
git add -A
$pending = git status --porcelain
if ($pending) {
  git commit -q -m "deploy: update site $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
  if ($LASTEXITCODE -ne 0) { throw '提交失败' }
} else { Write-Host '    没有新的改动' }
git branch -M $Branch

Write-Host '3/5 检查 / 创建 Gitee 仓库'
$api = 'https://gitee.com/api/v5'
$repoUrl = "$api/repos/$User/$Repo"
try {
  $null = Invoke-RestMethod -Method Get -Uri "$repoUrl`?access_token=$Token" -TimeoutSec 20
  Write-Host "    仓库已存在：$User/$Repo"
} catch {
  $body = @{ access_token = $Token; name = $Repo; description = '纸间 · 官网（静态站点）'; private = 'false'; auto_init = 'false'; has_issues = 'false'; gitignore_template = '' }
  $null = Invoke-RestMethod -Method Post -Uri "$api/user/repos" -Body $body -TimeoutSec 25
  Write-Host "    仓库已创建：$User/$Repo"
}

Write-Host '4/5 推送代码'
$pushUrl = "https://${User}:${Token}@gitee.com/$User/$Repo.git"
$args2 = @('push', '--porcelain', $pushUrl, "HEAD:refs/heads/$Branch")
if ($Force) { $args2 += '--force' }
$out = & git @args2 2>&1
$code = $LASTEXITCODE
$out | ForEach-Object { ($_ -replace [regex]::Escape($Token), '***') } | Write-Host
if ($code -ne 0) {
  Write-Host ''
  Write-Host '推送失败。常见原因：远程分支已有不同历史（加 -Force 覆盖），或令牌没有 projects 权限。'
  throw '推送失败'
}
git remote remove origin 2>$null | Out-Null
git remote add origin "https://gitee.com/$User/$Repo.git"
Write-Host '    已推送；远程地址不含令牌'

Write-Host '5/5 尝试开启 Gitee Pages'
$pagesUrl = "https://$User.gitee.io/$Repo/"
$enabled = $false
foreach ($variant in @(
    @{ branch = $Branch; dir = '/'; path = '/' },
    @{ branch = $Branch; directory = '/' },
    @{ branch = $Branch }
  )) {
  try {
    $body = $variant.Clone(); $body.access_token = $Token
    $null = Invoke-RestMethod -Method Post -Uri "$repoUrl/pages" -Body $body -TimeoutSec 25
    $enabled = $true
    Write-Host '    API 已请求开启 Pages'
    break
  } catch { }
}
if (-not $enabled) {
  Write-Host '    API 未能开启（Gitee 免费仓库常要求人工点一次），请手动：'
}
Write-Host ''
Write-Host '下一步：'
Write-Host "  1) 打开 https://gitee.com/$User/$Repo → 服务 → Gitee Pages"
Write-Host "     部署分支 $Branch，部署目录留空（根目录），点「启动」；以后每次推送后点「更新」"
Write-Host "  2) 线上地址：$pagesUrl"
Write-Host "  3) 自检：$node tools/verify.mjs $pagesUrl"
