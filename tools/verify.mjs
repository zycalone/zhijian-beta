// 站点自检：本地起静态服务，用无头 Edge 验证首页、链接、响应式、交互、版本接口与更新契约。
// 用法：node tools/verify.mjs [公网地址]   —— 不带参数时验证本地构建产物。
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, existsSync, writeFileSync, mkdirSync, createReadStream, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const remote = process.argv[2] || ''
const wait = ms => new Promise(r => setTimeout(r, ms))
const results = []
const ok = (name, extra = '') => { results.push(['OK', name, extra]); console.log('  ✓', name, extra ? '— ' + extra : '') }
const bad = (name, err) => { results.push(['FAIL', name, err]); console.log('  ✗', name, '—', err) }

/* ---------- 本地静态服务 ---------- */
let server, localBase = ''
if (!remote) {
  server = createServer((req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1')
      const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html'
      const file = path.join(root, rel)
      if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); res.end('404'); return }
      const type = file.endsWith('.html') ? 'text/html; charset=utf-8'
        : file.endsWith('.css') ? 'text/css; charset=utf-8'
        : file.endsWith('.js') ? 'text/javascript; charset=utf-8'
        : file.endsWith('.json') ? 'application/json; charset=utf-8'
        : file.endsWith('.txt') ? 'text/plain; charset=utf-8'
        : file.endsWith('.svg') ? 'image/svg+xml'
        : file.endsWith('.png') ? 'image/png'
        : 'application/octet-stream'
      res.writeHead(200, { 'content-type': type, 'content-length': statSync(file).size })
      createReadStream(file).pipe(res)
    } catch (e) { res.writeHead(500); res.end(String(e)) }
  })
  await new Promise(r => server.listen(8787, '127.0.0.1', r))
  localBase = 'http://127.0.0.1:8787/'
}
const base = remote || localBase
console.log('验证目标：' + base)

/* ---------- 版本接口：按 App（BetaRelease.java）的校验规则逐条核对 ---------- */
const beta = await (async () => {
  try {
    const r = await fetch(new URL('beta.json', base), { cache: 'no-store' })
    if (r.status !== 200) throw new Error('HTTP ' + r.status)
    const raw = Buffer.from(await r.arrayBuffer())
    if (raw.length > 16384) throw new Error('响应 ' + raw.length + ' 字节，超过 App 上限 16384')
    ok('版本接口 beta.json 可访问', `HTTP 200，${raw.length} 字节（App 上限 16384）`)
    return JSON.parse(raw.toString('utf8'))
  } catch (e) { bad('版本接口 beta.json', e.message); return null }
})()

if (beta) {
  const checks = [
    [beta.channel === 'beta', 'channel 必须是 "beta"，实际 ' + JSON.stringify(beta.channel)],
    [beta.packageName === 'cn.zhijian.beta', 'packageName 必须是 cn.zhijian.beta，实际 ' + JSON.stringify(beta.packageName)],
    [/^[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}$/.test(String(beta.versionName)), 'versionName 格式不合法：' + beta.versionName],
    [Number.isSafeInteger(beta.versionCode) && beta.versionCode > 0, 'versionCode 必须是正整数：' + beta.versionCode],
    [typeof beta.notes === 'string' && beta.notes.length > 0 && beta.notes.length <= 500, 'notes 必须 1~500 字，实际 ' + (beta.notes?.length ?? 'null')],
    [Number.isSafeInteger(beta.size) && beta.size > 0 && beta.size <= 64 * 1024 * 1024, 'size 超出 1~64MB：' + beta.size],
    [/^[0-9a-fA-F]{64}$/.test(String(beta.sha256)), 'sha256 必须是 64 位十六进制'],
  ]
  const failed = checks.filter(c => !c[0])
  failed.length ? bad('beta.json 符合 App 校验契约（7 个字段）', failed.map(f => f[1]).join('；'))
    : ok('beta.json 符合 App 校验契约（7 个字段）', `v${beta.versionName} / code ${beta.versionCode} / ${beta.size} 字节 / notes ${beta.notes.length} 字`)

  // App 只认这两个固定路径：<站点>/beta.json 与 <站点>/zhijian-<versionName>.apk
  try {
    const r = await fetch(new URL(`zhijian-${beta.versionName}.apk`, base))
    if (r.status !== 200) throw new Error('HTTP ' + r.status)
    const buf = Buffer.from(await r.arrayBuffer())
    const hash = createHash('sha256').update(buf).digest('hex').toUpperCase()
    if (buf.length !== beta.size) throw new Error(`大小不符 ${buf.length} ≠ ${beta.size}`)
    if (hash !== String(beta.sha256).toUpperCase()) throw new Error('SHA-256 不符')
    ok('App 约定路径 zhijian-' + beta.versionName + '.apk 可取且与接口一致', `${buf.length} 字节，SHA-256 一致`)
  } catch (e) { bad('App 约定路径 zhijian-' + beta.versionName + '.apk', e.message) }

  for (const [key, item] of Object.entries(beta.download || {})) {
    try {
      const r = await fetch(item.url)
      if (r.status !== 200) throw new Error('HTTP ' + r.status)
      const buf = Buffer.from(await r.arrayBuffer())
      const hash = createHash('sha256').update(buf).digest('hex').toUpperCase()
      if (buf.length !== item.size) throw new Error(`大小不符 ${buf.length}≠${item.size}`)
      if (hash !== item.sha256) throw new Error('SHA-256 不符')
      ok('下载文件与接口一致：' + key, `${item.fileName} ${buf.length} 字节`)
    } catch (e) { bad('下载文件：' + key, e.message) }
  }

  // 电脑版查更新桥
  try {
    const r = await fetch(new URL('updates.html', base))
    if (r.status !== 200) throw new Error('HTTP ' + r.status)
    const text = await r.text()
    if (!text.includes("fetch('/beta.json") || !text.includes('window.parent.postMessage')) throw new Error('缺少取数或 postMessage 逻辑')
    ok('电脑版更新桥 updates.html 存在且契约正确', '同源读取 beta.json 并 postMessage 给父页面')
  } catch (e) { bad('电脑版更新桥 updates.html', e.message) }
}

/* ---------- 浏览器检查 ---------- */
const dir = mkdtempSync(path.join(tmpdir(), 'zj-verify-'))
const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', [
  '--headless=new', '--no-first-run', '--disable-extensions', '--disable-sync',
  '--remote-debugging-port=0', '--user-data-dir=' + dir, 'about:blank',
], { stdio: 'ignore', windowsHide: true })

let ws, id = 0
const callbacks = {}
const consoleErrors = []
const externalRequests = []
const failedRequests = []
try {
  for (let i = 0; i < 80 && !existsSync(dir + '/DevToolsActivePort'); i++) await wait(150)
  const port = readFileSync(dir + '/DevToolsActivePort', 'utf8').split('\n')[0]
  const tabs = await (await fetch('http://127.0.0.1:' + port + '/json')).json()
  ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Edge websocket timeout')), 8000)
    ws.onopen = () => { clearTimeout(timer); resolve() }
    ws.onerror = () => reject(new Error('Edge websocket unavailable'))
  })
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const key = ++id
      const timer = setTimeout(() => reject(new Error('Edge timeout ' + method)), 20000)
      callbacks[key] = result => { clearTimeout(timer); delete callbacks[key]; resolve(result) }
      ws.send(JSON.stringify({ method, id: key, params }))
    })
  ws.onmessage = e => {
    const m = JSON.parse(e.data)
    callbacks[m.id]?.(m.result)
    if (m.method === 'Runtime.exceptionThrown') consoleErrors.push(m.params.exceptionDetails?.exception?.description || 'exception')
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') consoleErrors.push(m.params.args.map(a => a.value || a.description).join(' '))
    if (m.method === 'Network.requestWillBeSent') {
      const u = m.params.request.url
      if (/^https?:/.test(u) && !u.startsWith(new URL(base).origin)) externalRequests.push(u)
    }
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) failedRequests.push(m.params.response.status + ' ' + m.params.response.url)
    if (m.method === 'Network.loadingFailed') failedRequests.push('LOADFAIL ' + m.params.errorText)
  }
  const run = async expression => {
    const v = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (v.exceptionDetails) throw new Error(v.result?.description || 'eval failed')
    return v.result.value
  }
  const viewport = (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile })
  const shot = async (file, width, height, full = false, mobile = false) => {
    await viewport(width, height, mobile)
    await wait(320)
    const params = { format: 'png' }
    if (full) {
      const m = await send('Page.getLayoutMetrics')
      const h = Math.min(Math.ceil(m.cssContentSize?.height || m.contentSize.height), 9000)
      params.clip = { x: 0, y: 0, width, height: h, scale: 1 }
      params.captureBeyondViewport = true
    }
    const data = (await send('Page.captureScreenshot', params)).data
    const out = path.join(root, 'docs', file)
    mkdirSync(path.dirname(out), { recursive: true })
    writeFileSync(out, Buffer.from(data, 'base64'))
    console.log('    截图 ->', path.relative(root, out), `${width}×${height}${full ? '（整页）' : ''}`)
  }

  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable')
  await send('Page.navigate', { url: base })
  for (let i = 0; i < 60; i++) { if (await run("document.readyState==='complete'")) break; await wait(150) }
  await wait(800)

  const title = await run('document.title')
  ok('首页可访问', 'title = ' + title)
  const top = await run("[document.body.dataset.version, document.querySelector('h1').innerText.replace(/\\n/g,' '), document.querySelectorAll('a[download]').length]")
  ok('首屏内容与下载入口', `版本 ${top[0]}；标题「${top[1]}」；下载链接 ${top[2]} 个`)

  /* 站内链接与图片 */
  const hrefs = await run(`[...new Set([...document.querySelectorAll('a[href]')].map(a=>a.href))]`)
  const checkable = hrefs.filter(h => h.startsWith(base.split('#')[0]))
  let broken = 0
  for (const h of checkable) {
    const r = await fetch(h).catch(() => ({ status: 0 }))
    if (r.status !== 200) { broken++; console.log('    断链：', h, r.status) }
  }
  broken ? bad('站内链接全部可用', broken + ' 个不可用（共 ' + checkable.length + '）') : ok('站内链接全部可用', checkable.length + ' 个链接返回 200')

  const imgs = await run(`[...new Set([...document.querySelectorAll('img')].map(i=>i.src))]`)
  let brokenImg = 0
  for (const src of imgs) {
    const r = await fetch(src).catch(() => ({ status: 0 }))
    if (r.status !== 200) { brokenImg++; console.log('    图片不可用：', src, r.status) }
  }
  brokenImg ? bad('图片全部可用', brokenImg + ' 张不可用') : ok('图片全部可用', imgs.length + ' 张图片返回 200')

  const qr = await run("[document.querySelector('#heroQr').src, document.querySelector('#siteQr').src]")
  ok('二维码已生成', qr.map(s => s.split('/').pop()).join(' / '))

  /* 交互 */
  await run("document.querySelector('.device-tabs button[data-shot=practice]').click();true")
  const tabOk = await run("document.querySelector('#deviceScreen img.on').dataset.key==='practice'")
  tabOk ? ok('首屏界面切换可用') : bad('首屏界面切换', '点击后未切换')

  await run("document.querySelector('.zoomable').click();true")
  const zoomOk = await run("document.querySelector('#zoom').classList.contains('show')")
  zoomOk ? ok('图片放大可用') : bad('图片放大', '未打开浮层')
  await run("document.querySelector('#zoomClose').click();true")

  await run("window.__copied='';navigator.clipboard.writeText=t=>{window.__copied=t;return Promise.resolve()};document.querySelector('[data-copy=\"#siteUrl\"]').click();true")
  await wait(250)
  const copied = await run('window.__copied')
  copied === base ? ok('复制官网网址可用') : bad('复制官网网址', '得到 ' + JSON.stringify(copied))

  const faqOpen = await run("(()=>{const d=document.querySelector('.faq details');d.open=true;const h=d.getBoundingClientRect().height;d.open=false;return h>document.querySelector('.faq details summary').getBoundingClientRect().height})()")
  faqOpen ? ok('常见问题可展开') : bad('常见问题', '展开后未变高')

  /* 页面内读取版本接口 + 电脑端更新桥（iframe postMessage 契约） */
  const betaInPage = await run("fetch('beta.json',{cache:'no-store'}).then(r=>r.json()).then(j=>j.versionName+'|'+j.packageName+'|'+j.versionCode)")
  ok('浏览器内读取版本接口', betaInPage)
  const bridge = await run(`new Promise(res=>{
    const f=document.createElement('iframe');f.hidden=true;
    const done=v=>{clearTimeout(t);removeEventListener('message',on);f.remove();res(v)};
    const t=setTimeout(()=>done('timeout'),9000);
    function on(e){if(e.source===f.contentWindow&&e.data&&typeof e.data==='object')done(e.data.versionName+'|'+e.data.channel+'|'+e.data.packageName+'|'+e.data.sha256.slice(0,8))}
    addEventListener('message',on);f.src='updates.html?check=verify';document.body.append(f);
  })`)
  const bridgeOk = /^1\.0\.2\|beta\|cn\.zhijian\.beta\|/.test(String(bridge))
  bridgeOk ? ok('电脑端更新桥 postMessage 契约可用', bridge) : bad('电脑端更新桥 postMessage 契约', String(bridge))

  /* 响应式：不得横向滚动 */
  for (const [w, h, mobile] of [[1440, 900, false], [1280, 820, false], [768, 1024, true], [390, 844, true], [360, 740, true]]) {
    await viewport(w, h, mobile)
    await wait(260)
    const [sw, cw] = await run('[document.documentElement.scrollWidth, document.documentElement.clientWidth]')
    if (sw > cw) {
      const offenders = await run(`(()=>{const out=[];for(const el of document.querySelectorAll('body *')){const r=el.getBoundingClientRect();if(r.width&&r.right>${w}+1)out.push(el.tagName+'.'+(el.className||'').toString().slice(0,40))}return out.slice(0,6)})()`)
      bad(`无横向滚动 @${w}px`, `scrollWidth=${sw} clientWidth=${cw} 溢出：${offenders.join(', ')}`)
    } else ok(`无横向滚动 @${w}px`, `scrollWidth=${cw}`)
    const clipped = await run(`(()=>{let n=0;for(const el of document.querySelectorAll('a,button,h1,h2,h3,p,dd,dt,code')){if(el.scrollWidth>el.clientWidth+2&&getComputedStyle(el).overflow!=='visible')n++}return n})()`)
    if (clipped) bad(`文字无截断 @${w}px`, clipped + ' 个元素被裁切')
  }

  /* 布局方向与首屏下载入口 */
  await viewport(1440, 900)
  await wait(300)
  const desk = await run("(()=>{const a=document.querySelector('.hero-copy').getBoundingClientRect(),b=document.querySelector('.hero-visual').getBoundingClientRect();return [Math.round(a.left),Math.round(b.left),Math.round(a.top),Math.round(b.top)]})()")
  desk[1] > desk[0] + 200 && Math.abs(desk[2] - desk[3]) < 200
    ? ok('桌面端首屏左右布局', `左文案 x=${desk[0]} / 右设备 x=${desk[1]}`)
    : bad('桌面端首屏左右布局', JSON.stringify(desk))
  await viewport(390, 844, true)
  await wait(300)
  const phone = await run("(()=>{const a=document.querySelector('.hero-copy').getBoundingClientRect(),b=document.querySelector('.hero-visual').getBoundingClientRect(),btn=document.querySelector('#heroApk').getBoundingClientRect();return [Math.round(a.top),Math.round(b.top),Math.round(btn.top),Math.round(btn.bottom),Math.round(btn.width)]})()")
  phone[1] > phone[0] + 100 ? ok('手机端首屏上下布局', `文案 y=${phone[0]} / 设备 y=${phone[1]}`) : bad('手机端首屏上下布局', JSON.stringify(phone))
  phone[3] < 844 && phone[4] > 200 ? ok('手机端首屏即见下载按钮', `按钮 y=${phone[2]}~${phone[3]}，宽 ${phone[4]}px`) : bad('手机端首屏即见下载按钮', JSON.stringify(phone))

  externalRequests.length ? bad('无第三方外部请求', externalRequests.slice(0, 5).join(' ; ')) : ok('无第三方外部请求', '页面只请求本站资源')
  consoleErrors.length ? bad('无控制台错误', consoleErrors.slice(0, 3).join(' ; ')) : ok('无控制台错误')
  failedRequests.length ? bad('无失败请求', failedRequests.slice(0, 4).join(' ; ')) : ok('无失败请求')

  /* 效果图 */
  for (const [file, w, h, full, mobile] of [
    ['site-desktop-1440.png', 1440, 900, false, false],
    ['site-desktop-full.png', 1440, 900, true, false],
    ['site-tablet-768.png', 768, 1024, false, true],
    ['site-mobile-390.png', 390, 844, false, true],
    ['site-mobile-full.png', 390, 844, true, true],
  ]) {
    await send('Page.navigate', { url: base })
    await wait(900)
    await run("document.querySelectorAll('.reveal').forEach(e=>e.classList.add('in'));true")
    await shot(file, w, h, full, mobile)
  }
} catch (e) {
  bad('浏览器检查异常', e.message)
} finally {
  try { ws?.close() } catch {}
  try { edge.kill() } catch {}
  try { server?.close() } catch {}
}

const failed = results.filter(r => r[0] === 'FAIL')
console.log('')
console.log(`检查项 ${results.length} 个，失败 ${failed.length} 个`)
if (failed.length) { for (const f of failed) console.log('  FAIL:', f[1], '—', f[2]); process.exitCode = 1 }
writeFileSync(path.join(root, 'docs', remote ? 'test-remote.txt' : 'test-local.txt'),
  `验证目标：${base}\n时间：${new Date().toISOString()}\n\n` + results.map(r => `${r[0]}  ${r[1]}${r[2] ? ' — ' + r[2] : ''}`).join('\n') + `\n\n合计 ${results.length} 项，失败 ${failed.length} 项\n`)
