// 用 GitHub Git Data API 推送静态站点（当本机无法访问 github.com:443 时使用）。
// 用法：$env:GH_TOKEN='…'; node tools/deploy-github-api.mjs <owner> <repo> [branch]
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const [owner, repo, branch = 'main'] = process.argv.slice(2)
const token = process.env.GH_TOKEN
if (!owner || !repo || !token) throw new Error('用法：GH_TOKEN=… node tools/deploy-github-api.mjs <owner> <repo> [branch]')

const api = 'https://api.github.com'
const headers = {
  Authorization: 'Bearer ' + token,
  'User-Agent': 'zhijian-site-deploy',
  Accept: 'application/vnd.github+json',
  'Content-Type': 'application/json; charset=utf-8',
}
const call = async (method, url, body) => {
  const res = await fetch(api + url, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status} ${text.slice(0, 300)}`)
  return text ? JSON.parse(text) : {}
}

const skip = new Set(['.git', 'node_modules'])
const walk = dir =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? (skip.has(e.name) ? [] : walk(path.join(dir, e.name))) : [path.join(dir, e.name)])
const files = walk(root)
console.log('待上传文件：' + files.length)

// 1. 逐个建 blob
const entries = []
let done = 0
const queue = files.slice()
const workers = Array.from({ length: 6 }, async () => {
  while (queue.length) {
    const file = queue.shift()
    const rel = path.relative(root, file).split(path.sep).join('/')
    const buf = fs.readFileSync(file)
    const blob = await call('POST', `/repos/${owner}/${repo}/git/blobs`, {
      content: buf.toString('base64'),
      encoding: 'base64',
    })
    entries.push({ path: rel, mode: '100644', type: 'blob', sha: blob.sha })
    done++
    if (done % 15 === 0) console.log(`  已上传 ${done}/${files.length}`)
  }
})
await Promise.all(workers)

// 2. 树 → 提交
const tree = await call('POST', `/repos/${owner}/${repo}/git/trees`, { tree: entries })

let parent
try {
  const ref = await call('GET', `/repos/${owner}/${repo}/git/ref/heads/${branch}`)
  parent = ref.object.sha
} catch { /* 空仓库，没有父提交 */ }

const commit = await call('POST', `/repos/${owner}/${repo}/git/commits`, {
  message: 'deploy: 纸间内测版 v1.0.2 官网（静态站点）',
  tree: tree.sha,
  ...(parent ? { parents: [parent] } : {}),
})

// 3. 更新/创建分支
if (parent) {
  await call('PATCH', `/repos/${owner}/${repo}/git/refs/heads/${branch}`, { sha: commit.sha, force: true })
} else {
  await call('POST', `/repos/${owner}/${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha: commit.sha })
}
console.log('提交完成：' + commit.sha)

// 4. 开启 Pages
try {
  await call('POST', `/repos/${owner}/${repo}/pages`, { source: { branch, path: '/' } })
  console.log('Pages 已请求开启')
} catch (e) {
  console.log('Pages 开启返回：' + e.message)
}
for (let i = 0; i < 12; i++) {
  await new Promise(r => setTimeout(r, 5000))
  const p = await call('GET', `/repos/${owner}/${repo}/pages`)
  if (p.html_url || p.status) console.log(`Pages 状态：${p.status || 'ok'} → ${p.html_url || p.url || ''}`)
  if (p.status === 'built') break
}
