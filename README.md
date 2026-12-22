# 纸间 · 内测版官网（静态站点）

纸间（刷题 · 批注 · 手写笔记 App）**内测版 v1.0.2** 的官方网站。纯静态、零依赖，
页面自身不引用任何第三方资源，可直接托管在 Gitee Pages / AtomGit Pages / GitHub Pages。

线上地址：`https://zycalone.github.io/zhijian-beta/`（当前已上线并通过 29 项线上自检）
国内镜像仓库：`https://gitee.com/zhijian-site/zhijian`（Gitee Pages 服务已停止，仅作国内下载源与代码镜像）

> 国内站点通道的现状与可选方案见 `docs/部署与维护.md` 第一节。

## 这个站点是什么

- **面向用户**：内测版 v1.0.2 的下载中心 + 说明（内测期限、联网校时、在线更新、安装、隐私）。
- **面向已安装的 App**：按 App 现有接口契约提供 `beta.json`、`updates.html`、
  `zhijian-1.0.2.apk`、`zhijian-desktop-1.0.2.zip`，以后把 App 的更新地址切到这里即可无缝使用。
- **不修改**任何已有工程、已有网站或已有更新接口；只读引用他们的发布文件。

## 目录结构

```
index.html                    构建产物：官网首页（单页）
beta.json                     构建产物：版本接口，App（BetaRelease.java）与网页共用
updates.html                  构建产物：电脑版查更新用的 postMessage 桥
zhijian-1.0.2.apk             发布文件：Android 内测版（与工程归档逐字节一致）
zhijian-android-1.0.2.zip     发布文件：内测分发包（APK + 内测说明.txt）
zhijian-desktop-1.0.2.zip     发布文件：电脑版网页压缩包
内测说明.txt                   发布文件：内测版使用说明
robots.txt / sitemap.xml      构建产物
assets/                       构建产物：样式、脚本、图标、二维码、产品截图
src/                          源文件：index.html 模板、site.css、site.js、内测说明、截图
tools/qr.mjs                  零依赖 QR Code 生成器（字节模式 / 纠错等级 M / 版本 1-6）
tools/shots.mjs               无头 Edge 打开内测版电脑端，截取真实界面
tools/verify.mjs              站点自检（接口契约、下载、链接、交互、响应式、外部请求）
tools/privacy-audit.mjs       私有内容与凭据自检
tools/deploy-gitee.ps1        构建 + 推送 + 尝试开启 Gitee Pages
build.mjs                     构建脚本
site.config.json              站点配置（版本、包名、内测期限、发布文件、更新日志）
docs/                         设计说明、测试记录、部署与维护、站点效果图
```

## 重新构建

```powershell
# 本地自检（用 http://127.0.0.1:8787/ 作为临时地址）
$env:SITE_BASE_URL='http://127.0.0.1:8787/'; node build.mjs
node tools/verify.mjs
node tools/privacy-audit.mjs

# 正式构建（写入真实域名）
$env:SITE_BASE_URL='https://<用户名>.gitee.io/zhijian/'; node build.mjs
```

`build.mjs` 会校验：`notes` ≤ 500 字、`versionName` 形如 `x.y.z`、渠道必须是 `beta`/`cn.zhijian.beta`、
`beta.json` ≤ 16 KB、二维码内容 ≤ 106 字节、页面占位符全部替换完毕。任一不满足直接报错，不会产出半成品。

## 版本接口契约（与 App 一致，不要改字段）

```json
{
  "channel": "beta",
  "packageName": "cn.zhijian.beta",
  "versionName": "1.0.2",
  "versionCode": 3,
  "notes": "…（≤500 字）…",
  "size": 107103,
  "sha256": "5CBC442F8CFE8FFE3A73209F5DFD70DB61D38A24D77BB6D0D06D18E83B5CD1A0"
}
```

前 7 个字段是 App 读取并逐项校验的（顺序、类型、取值范围都照旧）；后面追加的
`download` / `window` / `history` / `site` / `updatedAt` 等字段只给网页与人工查询用，App 会忽略。
App 只认两个固定路径：`<站点>/beta.json` 与 `<站点>/zhijian-<versionName>.apk`；
电脑版额外用 `<站点>/updates.html` 在 iframe 里取数后 `postMessage` 回来。

发布新版本、维护与迁移，见 `docs/部署与维护.md`。
