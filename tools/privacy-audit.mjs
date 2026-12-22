// 发布前自检：确认站点里只有内测版 v1.0.2 的公开文件，没有个人版文件、私人题库、密钥或令牌。
// 用法：node tools/privacy-audit.mjs
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const site = path.resolve(import.meta.dirname, '..')
const project = 'D:/gpt日常工作区/刷题app'
const read = f => fs.readFileSync(f, 'utf8')
const sha256 = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').toUpperCase()
let fail = 0
const pass = (name, extra = '') => console.log('  ✓', name, extra ? '— ' + extra : '')
const die = (name, extra = '') => { fail++; console.log('  ✗', name, '—', extra) }

/* 1. 站点里的发布文件必须与工程里那一版逐字节一致 */
const expected = {
  'zhijian-1.0.2.apk': path.join(project, '版本合集/v1.0.2/纸间-内测版-v1.0.2.apk'),
  'zhijian-android-1.0.2.zip': path.join(project, '版本合集/v1.0.2/纸间-内测分发包-v1.0.2.zip'),
  'zhijian-desktop-1.0.2.zip': path.join(project, 'sites/zhijian-beta/dist/zhijian-desktop-1.0.2.zip'),
}
for (const [name, src] of Object.entries(expected)) {
  const dst = path.join(site, name)
  if (!fs.existsSync(dst)) { die('站点存在 ' + name); continue }
  if (!fs.existsSync(src)) { die('工程里找不到对照文件 ' + src); continue }
  sha256(dst) === sha256(src) ? pass(name + ' 与工程归档逐字节一致', sha256(dst).slice(0, 16) + '…') : die(name + ' 与工程归档一致', '哈希不同')
}

/* 2. 站点里绝不能出现个人版（含内置题库）或公开版的发行包 */
const personalArtifacts = [
  path.join(project, 'dist/纸间-个人版-v1.0.0.apk'),
  path.join(project, 'public-edition/dist/纸间-无题库版-v1.0.0.apk'),
  path.join(project, 'dist/纸间-v0.2.0.apk'),
].filter(f => fs.existsSync(f))
const personalHashes = new Set(personalArtifacts.map(sha256))
const siteBinaries = fs.readdirSync(site).filter(f => /\.(apk|zip)$/i.test(f))
const leaked = siteBinaries.filter(f => personalHashes.has(sha256(path.join(site, f))))
leaked.length ? die('站点不含个人版/公开版发行包', leaked.join(', ')) : pass('站点不含个人版/公开版发行包', siteBinaries.length + ' 个包已比对')

/* 3. 收集私有题库字符串并扫描站点文本 */
const privateStrings = new Set()
const personalHtml = path.join(project, 'www/index.html')
if (fs.existsSync(personalHtml)) {
  const m = read(personalHtml).match(/const BANK = (\[.*?\]);\n/s)
  if (m) {
    for (const q of JSON.parse(m[1])) {
      for (const t of [q.s, q.id, q.note, q.e, q.src, ...(q.o || [])]) {
        if (typeof t === 'string' && t.length >= 14 && /[\u4e00-\u9fa5]{4}/.test(t)) privateStrings.add(t)
      }
    }
  }
  for (const f of ['src/evidence.js', 'src/concepts.js']) {
    const p = path.join(project, f)
    if (fs.existsSync(p)) for (const mm of read(p).matchAll(/'((?:sf|jl|ai)-\d{4})'\s*:\s*'([^']{10,})'/g)) privateStrings.add(mm[2])
  }
}
pass('已收集私有字符串', privateStrings.size + ' 条')

const skip = new Set(['.git', 'node_modules'])
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? (skip.has(e.name) ? [] : walk(path.join(dir, e.name))) : [path.join(dir, e.name)])
const files = walk(site).filter(f => path.basename(f) !== 'privacy-audit.mjs')
const textFiles = files.filter(f => /\.(html|css|js|mjs|cjs|json|txt|md|svg|xml)$/i.test(f))
let leaks = 0
for (const f of textFiles) {
  const body = read(f)
  for (const s of privateStrings) if (body.includes(s)) { leaks++; if (leaks <= 5) console.log('    泄漏：', path.relative(site, f), '←', s.slice(0, 30)) }
}
leaks ? die('站点文本中不含私有题库/解析内容', leaks + ' 处命中') : pass('站点文本中不含私有题库/解析内容', textFiles.length + ' 个文本文件已扫')

/* 4. 内部标识、凭据与其它渠道 */
const forbidden = [
  [/cn\.zhijian\.study/, '个人版包名'],
  [/cn\.zhijian\.paper/, '公开版包名'],
  [/paper_study(?!_)|paper_public_study|paper_beta_study/, '其它版本存储名'],
  [/shuike_bank/, '旧题库键'],
  [/ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}/, 'GitHub 令牌'],
  [/sk-[A-Za-z0-9]{20,}/, 'API Key'],
  [/BEGIN [A-Z ]*PRIVATE KEY/, '私钥'],
  [/\.p12|\.dpapi|beta-signing/, '签名凭据'],
  [/access_token=/, '访问令牌参数'],
]
let hits = 0
for (const f of textFiles) {
  const body = read(f)
  for (const [re, label] of forbidden) if (re.test(body)) { hits++; console.log('    命中：', path.relative(site, f), '→', label) }
}
hits ? die('站点中不含内部标识与凭据', hits + ' 处命中') : pass('站点中不含内部标识与凭据', forbidden.length + ' 类模式已查')

/* 5. 不该出现的文件类型 */
const badExt = files.filter(f => /\.(p12|jks|keystore|dpapi|pem|key|bak|log)$/i.test(f))
badExt.length ? die('没有密钥/日志类文件', badExt.map(f => path.relative(site, f)).join(', ')) : pass('没有密钥/日志类文件')

/* 6. 版本接口只在站点根目录，且不含私有字段 */
const betaPath = path.join(site, 'beta.json')
if (fs.existsSync(betaPath)) {
  const beta = JSON.parse(read(betaPath))
  const contractOk = beta.channel === 'beta' && beta.packageName === 'cn.zhijian.beta' && beta.versionName === '1.0.2' && beta.versionCode === 3
  contractOk ? pass('beta.json 指向内测版 v1.0.2（code 3）') : die('beta.json 版本信息正确', JSON.stringify({ c: beta.channel, p: beta.packageName, v: beta.versionName, n: beta.versionCode }))
  const raw = read(betaPath)
  const sensitive = /access_token|"apiKey"|"key"|password/i
  sensitive.test(raw) ? die('beta.json 不含敏感字段') : pass('beta.json 不含敏感字段', Buffer.byteLength(raw, 'utf8') + ' 字节')
} else die('站点存在 beta.json')

console.log('')
console.log(fail ? `私有内容自检未通过：${fail} 项失败` : '私有内容自检通过：站点只含内测版 v1.0.2 的公开文件')
if (fail) process.exitCode = 1
