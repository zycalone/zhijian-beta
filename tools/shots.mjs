// 用本机 Edge（无头）打开内测版 v1.0.2 电脑端，截取真实界面，产出官网用的产品截图。
// 用法：node tools/shots.mjs
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const releaseDir = process.env.PAPER_RELEASE_DIR || 'D:\\gpt日常工作区\\刷题app\\版本合集\\v1.0.2'
const appPath = path.join(releaseDir, '纸间-内测版-v1.0.2-电脑版.html')
const outDir = path.join(root, 'src', 'shots')
if (!existsSync(appPath)) throw new Error('找不到内测版电脑端文件：' + appPath)
mkdirSync(outDir, { recursive: true })

const dir = mkdtempSync(path.join(tmpdir(), 'zj-shot-'))
const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', [
  '--headless=new', '--no-first-run', '--disable-extensions', '--disable-sync',
  '--remote-debugging-port=0', '--user-data-dir=' + dir, 'about:blank',
], { stdio: 'ignore', windowsHide: true })

const wait = ms => new Promise(r => setTimeout(r, ms))
let ws, id = 0
const callbacks = {}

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
  ws.onmessage = e => {
    const m = JSON.parse(e.data)
    callbacks[m.id]?.(m.result)
    if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true })
  }
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const key = ++id
      const timer = setTimeout(() => reject(new Error('Edge timeout ' + method)), 20000)
      callbacks[key] = result => { clearTimeout(timer); delete callbacks[key]; resolve(result) }
      ws.send(JSON.stringify({ method, id: key, params }))
    })
  const run = async expression => {
    const v = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (v.exceptionDetails) throw new Error(v.result?.description || 'eval failed')
    return v.result.value
  }
  const viewport = (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile })
  const shot = async (name, width, height, mobile = false) => {
    await viewport(width, height, mobile)
    await wait(400)
    const data = (await send('Page.captureScreenshot', { format: 'png' })).data
    writeFileSync(path.join(outDir, name), Buffer.from(data, 'base64'))
    console.log('saved', name, width + 'x' + height)
  }
  const stroke = async (points, x0, y0) => {
    for (let i = 0; i < points.length; i++) {
      const type = i === 0 ? 'mousePressed' : 'mouseMoved'
      await send('Input.dispatchMouseEvent', { type, x: x0 + points[i][0], y: y0 + points[i][1], button: 'left', buttons: 1, clickCount: 1 })
    }
    const last = points[points.length - 1]
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x0 + last[0], y: y0 + last[1], button: 'left', buttons: 0, clickCount: 1 })
    await wait(120)
  }
  const handPath = (seed, x0, y0, w, h, n = 26) => {
    const pts = []
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1)
      pts.push([x0 + t * w, y0 + Math.sin(t * Math.PI * 2 + seed) * h * 0.35 + Math.sin(t * 9 + seed) * h * 0.12])
    }
    return pts
  }

  await send('Runtime.enable'); await send('Page.enable')
  await send('Page.navigate', { url: pathToFileURL(appPath).href })
  // 内测版首次打开必须完成联网校时，等它通过
  let trial = ''
  for (let i = 0; i < 120; i++) {
    trial = await run("document.body?.dataset?.trial || ''")
    if (trial === 'active') break
    if (trial && trial !== 'checking' && !/active/.test(trial)) {
      const msg = await run("document.querySelector('#trialGate p')?.textContent||''")
      throw new Error('内测版校时未通过：state=' + trial + ' ' + msg)
    }
    await wait(250)
  }
  if (trial !== 'active') throw new Error('内测版校时超时（state=' + trial + '）')
  for (let i = 0; i < 80; i++) { if (await run("typeof ready!=='undefined'&&ready")) break; await wait(200) }
  console.log('内测版已通过校时并完成启动')
  await viewport(900, 1000)
  await wait(500)

  // 1. 首次启动空库
  await shot('ui-01-first-run.png', 900, 1000)

  // 2. 导入审核（示例数据，明确标注为示例）
  const sample = JSON.stringify([
    { s: '示例题目（仅用于展示导入审核界面，不是真实题库内容）：下列说法正确的是（）', t: 'single', o: ['选项甲', '选项乙', '选项丙', '选项丁'], a: 'A', e: '界面演示用示例解析。', c: '演示章节' },
    { s: '示例判断题（界面演示）：这句话是对的。', t: 'judge', a: true, c: '演示章节' },
    { s: '示例填空题（界面演示）：请填写________。', t: 'fill', a: '示例答案', c: '演示章节' },
    { s: '示例简答题（界面演示）：简述你的理解。', t: 'short', a: '示例参考答案', c: '演示章节' },
  ])
  await viewport(1280, 820)
  await run("$('#manage').click();true")
  await wait(300)
  await run(`$('#bankName').value='示例题库（界面演示）';$('#raw').value=${JSON.stringify(sample)};$('#raw').dispatchEvent(new Event('input'));true`)
  await wait(200)
  await run("$('#addBank').click();true")
  await wait(700)
  await shot('ui-02-import-review.png', 1280, 820)

  // 3. 入库后进入练习页（示例题）
  await run("[...document.querySelectorAll('#review button')].find(b=>b.textContent.startsWith('全部入库'))?.click();true")
  await wait(800)
  await run("document.querySelector('#banks')?.open&&document.querySelector('#banks').close();switchView('practice');true")
  await wait(500)
  await run("[...document.querySelectorAll('#qOpts button')][0]?.click();true")
  await wait(400)
  await shot('ui-03-practice.png', 1280, 820)

  // 4. 随课笔记：文字 + 手写
  await run("switchView('notes');true")
  await wait(400)
  await run("$('#newNote').click();true")
  await wait(400)
  await run("$('#noteTitle').value='第一章 · 随课笔记';$('#noteTitle').dispatchEvent(new Event('input'));$('#words').value='把错题和随堂想法写在一起，右侧手写区直接圈画。';$('#words').dispatchEvent(new Event('input'));true")
  await wait(300)
  await run("$('#addPage').click();true")
  await wait(400)
  await run("document.querySelector('#penBar button')?.click();true")
  await wait(200)
  const box = await run("(()=>{const r=$('#sheetPaper').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()")
  if (box?.[2] > 100) {
    const [bx, by, bw, bh] = box
    for (const [i, yy] of [0.28, 0.46, 0.64].entries())
      await stroke(handPath(i * 1.7, bw * 0.16, bh * yy, bw * 0.5, bh * 0.06), bx, by)
  }
  await wait(300)
  await shot('ui-04-note.png', 1280, 820)

  // 5. 设置页：内测期限 + 检查更新
  await run("switchView('settings');true")
  await wait(600)
  await shot('ui-05-update.png', 1280, 820)

  console.log('done')
} catch (e) {
  console.error('shots failed:', e.message)
  process.exitCode = 1
} finally {
  try { ws?.close() } catch {}
  try { edge.kill() } catch {}
}
