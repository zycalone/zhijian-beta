# 📥 [下载纸间安卓内测版 APK](https://github.com/zycalone/zhijian-beta/releases/download/v1.1.4/zhijian-1.1.4.apk)

**v1.1.4**　·　安卓手机和平板　·　Android 8.0 及以上

已安装 v1.0.2 或更高版本的用户，联网重新打开应用即可检查更新。看到「发现新版纸间」后点「下载更新」，再按安卓提示确认安装。也可以前往「设置」→「检查更新」。

点击上方蓝色标题即可下载，无需登录 GitHub。下载后在手机的「文件管理 → 下载」中打开 `zhijian-1.1.4.apk`，按系统提示安装。

**下载不了 APK？** [下载备用 ZIP（含安装说明）](https://github.com/zycalone/zhijian-beta/releases/download/v1.1.4/zhijian-android-1.1.4.zip)，解压后打开里面的 APK。如果在微信里点不开，请从右上角菜单选择「在浏览器打开」。

> **已安装旧版？** 请先在「设置 → 备份与恢复」中导出备份，再覆盖安装，保留原应用。
>
> 本批内测统一于 **2027 年 1 月 22 日 17:04（北京时间）** 截止。重装不会延期，到期后仍可导出备份。

## 导入题库

- **一键清除待审**　先核对想保留的题，再点底部「一键清除待审」。确认后会排除本批全部待审题，包含其他页和筛选隐藏的题。可导入的题与已有题库会保留。导入前可点「恢复已清除」，也可在「已丢弃」里逐题恢复。
- **底部确认导入**　选文件后自动预览，粘贴后点「检查预览」。点「去核对」处理待审题，再点「确认导入 N 题」。筛选只改变显示范围，以按钮上的总题数为准。
- **排版整理提示词**　题干和选项混在一起时，可以点「复制提示词」，交给信任的工具整理，把完整 JSON 数组粘贴回「核对原文」。请核对答案，勿向外部工具发送敏感内容。
- **扫描 PDF 提速**　支持的设备会自动加速本机扫描识别。识别结果仍需逐题核对。

纸间支持分屏刷题、手写批注和错题整理。内测版不含内置题库。联网打开「纸间·内测」，点击「导入题库」选择文件或粘贴题目，也可以直接写总笔记。

可导入 Word（DOC、DOCX）、文字 PDF、扫描 PDF、CSV、TSV、TXT 和 JSON。每个文件最多 24 MB，PDF 最多 300 页。系统会在本机识别扫描页，若文字乱码，可勾选「整份 PDF 用扫描识别」后重新选择文件。请逐题对照原件，尤其要检查选项和答案。

[查看版本说明和下载附件](https://github.com/zycalone/zhijian-beta/releases/tag/v1.1.4)　·　[重新下载 APK](https://github.com/zycalone/zhijian-beta/releases/download/v1.1.4/zhijian-1.1.4.apk)

<details>
<summary>如何选择下载文件？</summary>

| 在 GitHub 上看到的文件 | 应该怎么选 |
|---|---|
| [zhijian-1.1.4.apk](https://github.com/zycalone/zhijian-beta/releases/download/v1.1.4/zhijian-1.1.4.apk) | **推荐**，安卓直接安装 |
| [zhijian-android-1.1.4.zip](https://github.com/zycalone/zhijian-beta/releases/download/v1.1.4/zhijian-android-1.1.4.zip) | 备用，解压后安装 |
| Code → Download ZIP、Source code | 仓库文件，安装应用时请跳过 |

</details>

<details>
<summary>联网、更新与数据保存</summary>

启动时会自动检查新版本，用户确认后才下载更新。应用在启动时和使用期间每 15 分钟联网校时。题库、笔记和练习记录保存在本机，校时和版本请求不包含这些学习资料。卸载或清除应用数据前请先导出备份。

</details>

<details>
<summary>核对安装包信息</summary>

- 应用 ID 为 `cn.zhijian.beta`，版本码为 7。
- APK 大小为 7,737,954 字节。
- APK 的 SHA-256 为 `3083A714C08367290479D7B1DFAE234711D77D311AD72B1C1D7ECF7521943C8B`。

</details>

---

<details>
<summary>开发者资料 · 站点结构、构建和更新接口</summary>


# 纸间 · 内测版官网（静态站点）

纸间（刷题 · 批注 · 手写笔记 App）**内测版 v1.0.2** 的官方网站。纯静态、零依赖，
页面自身不引用任何第三方资源，可直接托管在 Gitee Pages / AtomGit Pages / GitHub Pages。

历史站点地址 `https://zycalone.github.io/zhijian-beta/` 在本次检查时返回 404。下载请用本页顶部的 APK 链接。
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

</details>
