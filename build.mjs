// 纸间内测版官网构建：读取 site.config.json 与站点根目录下的真实发布文件，生成静态站点。
// 零依赖。用法：node build.mjs（可用环境变量 SITE_BASE_URL 覆盖地址，用于本地自检）
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { toSvg, toMatrix } from './tools/qr.mjs'
import { matrixToPng } from './tools/png.mjs'

const root = import.meta.dirname
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'site.config.json'), 'utf8'))
const p = (...parts) => path.join(root, ...parts)
const assert = (cond, msg) => { if (!cond) throw new Error('构建失败：' + msg) }
const sha256 = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').toUpperCase()
const sizeText = bytes => bytes >= 1048576 ? (bytes / 1048576).toFixed(2) + ' MB' : (bytes / 1024).toFixed(1) + ' KB'

/* ---------- 1. 真实发布文件与校验值 ---------- */
const pick = key => {
  const file = p(cfg.files[key])
  assert(fs.existsSync(file), '缺少发布文件：' + cfg.files[key])
  const label = cfg.files[key + 'Label'] || path.basename(file)
  return { name: path.basename(file), label, size: fs.statSync(file).size, sha256: sha256(file) }
}
const files = {
  apk: pick('apk'),
  androidZip: pick('androidZip'),
  desktopZip: pick('desktopZip'),
}

/* ---------- 2. 地址 ---------- */
const baseUrl = String(process.env.SITE_BASE_URL || cfg.baseUrl || '').replace(/\/?$/, '/')
assert(/^https:\/\/[^\s]+\.[^\s]+/.test(baseUrl) || /^http:\/\/127\.0\.0\.1:\d+\//.test(baseUrl),
  'baseUrl 必须是正式 https 地址（本地自检可用 http://127.0.0.1:端口/）：' + baseUrl)
assert(!/REPLACE|example\.com|localhost/i.test(baseUrl), 'baseUrl 仍是占位值：' + baseUrl)
const url = {
  site: baseUrl,
  apk: baseUrl + encodeURIComponent(files.apk.name),
  androidZip: baseUrl + encodeURIComponent(files.androidZip.name),
  desktopZip: baseUrl + encodeURIComponent(files.desktopZip.name),
  json: baseUrl + 'beta.json',
  updates: baseUrl + 'updates.html',
  readme: baseUrl + encodeURIComponent(path.basename(cfg.files.state || '内测说明.txt')),
}
for (const [k, v] of Object.entries({ site: url.site, apk: url.apk }))
  assert(Buffer.byteLength(v, 'utf8') <= 106, '二维码内容过长：' + k + ' = ' + v)

/* ---------- 3. 二维码 ---------- */
fs.mkdirSync(p('assets'), { recursive: true })
fs.writeFileSync(p('assets', 'qr-site.svg'), toSvg(url.site, { scale: 9, quiet: 3 }))
fs.writeFileSync(p('assets', 'qr-download.svg'), toSvg(url.apk, { scale: 9, quiet: 3 }))
fs.writeFileSync(p('assets', 'qr-site.png'), matrixToPng(toMatrix(url.site), { scale: 8, quiet: 4 }))
fs.writeFileSync(p('assets', 'qr-download.png'), matrixToPng(toMatrix(url.apk), { scale: 8, quiet: 4 }))

/* ---------- 4. 静态资源 ---------- */
for (const f of ['site.css', 'site.js', 'qr-client.js', 'favicon.svg']) fs.copyFileSync(p('src', f), p('assets', f))
fs.mkdirSync(p('assets', 'shots'), { recursive: true })
for (const f of fs.readdirSync(p('src', 'shots'))) fs.copyFileSync(p('src', 'shots', f), p('assets', 'shots', f))

/* ---------- 5. 首页 ---------- */
const map = {
  BASE_URL: url.site,
  VERSION: cfg.versionName,
  VERSION_CODE: String(cfg.versionCode),
  RELEASE_DATE: cfg.releaseDate,
  MIN_ANDROID: cfg.minAndroid,
  PACKAGE: cfg.packageName,
  CHANNEL: cfg.channel,
  EDITION: cfg.edition,
  WIN_START: cfg.window.start,
  WIN_END: cfg.window.end,
  WIN_ZONE: cfg.window.zone,
  APK_URL: url.apk, APK_NAME: files.apk.label, APK_FILE: files.apk.name,
  APK_SIZE: String(files.apk.size), APK_SIZE_TEXT: sizeText(files.apk.size), APK_SIZE_COMMA: files.apk.size.toLocaleString('en-US'), APK_SHA256: files.apk.sha256,
  AZIP_URL: url.androidZip, AZIP_NAME: files.androidZip.label, AZIP_FILE: files.androidZip.name,
  AZIP_SIZE_TEXT: sizeText(files.androidZip.size), AZIP_SHA256: files.androidZip.sha256,
  DZIP_URL: url.desktopZip, DZIP_NAME: files.desktopZip.label, DZIP_FILE: files.desktopZip.name,
  DZIP_SIZE_TEXT: sizeText(files.desktopZip.size), DZIP_SHA256: files.desktopZip.sha256,
  JSON_URL: url.json, UPDATES_URL: url.updates, README_URL: url.readme,
  NOTES: cfg.notes,
}
let html = fs.readFileSync(p('src', 'index.html'), 'utf8')
for (const [k, v] of Object.entries(map)) html = html.split('{{' + k + '}}').join(v)
const leftover = html.match(/\{\{[A-Z0-9_]+\}\}/g)
assert(!leftover, '还有未替换的占位符：' + (leftover || []).join(', '))
fs.writeFileSync(p('index.html'), html)

/* ---------- 6. 版本接口 beta.json（App 与网页共用） ---------- */
assert(cfg.notes.length > 0 && cfg.notes.length <= 500, 'notes 必须 1~500 字，App 会校验')
assert(/^[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}$/.test(cfg.versionName), 'versionName 格式不被 App 接受')
assert(cfg.channel === 'beta' && cfg.packageName === 'cn.zhijian.beta', '内测版必须是 beta 渠道与 cn.zhijian.beta')
const beta = {
  // App（BetaRelease.java）读取的字段，顺序与取值保持与旧站一致
  channel: cfg.channel,
  packageName: cfg.packageName,
  versionName: cfg.versionName,
  versionCode: cfg.versionCode,
  notes: cfg.notes,
  size: files.apk.size,
  sha256: files.apk.sha256,
  // 以下为网页与人工查询附加字段，App 会忽略
  name: cfg.appName,
  edition: cfg.edition,
  latestVersion: cfg.versionName,
  releaseDate: cfg.releaseDate,
  minAndroid: cfg.minAndroid,
  window: { start: cfg.window.start, end: cfg.window.end, zone: cfg.window.zone, startMs: cfg.window.startMs, endMs: cfg.window.endMs },
  download: {
    apk: { url: url.apk, fileName: files.apk.name, saveAs: files.apk.label, size: files.apk.size, sha256: files.apk.sha256 },
    androidZip: { url: url.androidZip, fileName: files.androidZip.name, saveAs: files.androidZip.label, size: files.androidZip.size, sha256: files.androidZip.sha256 },
    desktopZip: { url: url.desktopZip, fileName: files.desktopZip.name, saveAs: files.desktopZip.label, size: files.desktopZip.size, sha256: files.desktopZip.sha256 },
  },
  apkUrl: url.apk,
  apkSize: files.apk.size,
  apkSha256: files.apk.sha256,
  history: cfg.history,
  site: url.site,
  updatedAt: new Date().toISOString(),
}
const betaText = JSON.stringify(beta, null, 2) + '\n'
assert(Buffer.byteLength(betaText, 'utf8') <= 16384, 'beta.json 超过 16 KB，App 会拒绝读取')
fs.writeFileSync(p('beta.json'), betaText)

/* ---------- 7. 电脑版查更新用的桥页（与原站同契约） ---------- */
fs.writeFileSync(p('updates.html'), `<script>
if(window.parent!==window){
 fetch('beta.json?check='+crypto.getRandomValues(new Uint32Array(2)).join('-'),{cache:'no-store',credentials:'omit',redirect:'error'})
  .then(r=>r.ok?r.json():null).catch(()=>null)
  .then(release=>window.parent.postMessage(release,'*'))
}
</script>
`)

/* ---------- 8. 杂项 ---------- */
fs.writeFileSync(p('.nojekyll'), '')
fs.writeFileSync(p('robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${url.site}sitemap.xml\n`)
fs.writeFileSync(p('sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${url.site}</loc><lastmod>${cfg.releaseDate}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>\n</urlset>\n`)
if (cfg.files.state) fs.copyFileSync(p(cfg.files.state), p(path.basename(cfg.files.state)))

console.log('构建完成：')
console.log('  首页      index.html                 ' + (fs.statSync(p('index.html')).size / 1024).toFixed(1) + ' KB')
console.log('  APK       ' + files.apk.name + '   ' + sizeText(files.apk.size) + '   ' + files.apk.sha256.slice(0, 16) + '…')
console.log('  安卓 ZIP  ' + files.androidZip.name + '   ' + sizeText(files.androidZip.size))
console.log('  电脑 ZIP  ' + files.desktopZip.name + '   ' + sizeText(files.desktopZip.size))
console.log('  版本接口  beta.json ' + Buffer.byteLength(betaText, 'utf8') + ' 字节（App 上限 16384）')
console.log('  站点地址  ' + url.site)
