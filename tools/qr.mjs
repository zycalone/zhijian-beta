// 纯 JS QR Code 生成器（字节模式，纠错等级 M，版本 1-6）。零依赖，供构建脚本生成静态 SVG。
// 算法结构参照 ISO/IEC 18004：Reed-Solomon 纠错、掩模惩罚评分、格式信息 BCH。
const ECC_M = {
  1: { total: 26, ec: 10, blocks: 1 },
  2: { total: 44, ec: 16, blocks: 1 },
  3: { total: 70, ec: 26, blocks: 1 },
  4: { total: 100, ec: 18, blocks: 2 },
  5: { total: 134, ec: 24, blocks: 2 },
  6: { total: 172, ec: 16, blocks: 4 },
}
const ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34] }

function gfMul(x, y) {
  let z = 0
  for (let i = 7; i >= 0; i--) {
    z = ((z << 1) ^ ((z >>> 7) * 0x11d)) & 0xff
    z ^= ((y >>> i) & 1) * x
  }
  return z
}

function rsDivisor(degree) {
  const result = new Array(degree).fill(0)
  result[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMul(result[j], root)
      if (j + 1 < degree) result[j] ^= result[j + 1]
    }
    root = gfMul(root, 2)
  }
  return result
}

function rsRemainder(data, divisor) {
  const result = new Array(divisor.length).fill(0)
  for (const b of data) {
    const factor = b ^ result.shift()
    result.push(0)
    divisor.forEach((coef, i) => (result[i] ^= gfMul(coef, factor)))
  }
  return result
}

const getBit = (x, i) => ((x >>> i) & 1) !== 0

function encode(text, forceMask = null) {
  const bytes = [...Buffer.from(text, 'utf8')]
  let version = 0
  for (let v = 1; v <= 6; v++) {
    const { total, ec, blocks } = ECC_M[v]
    const dataCodewords = total - ec * blocks
    if (bytes.length + 2 <= dataCodewords) {
      version = v
      break
    }
  }
  if (!version) throw new Error('内容过长（最多 106 字节）')
  const { total, ec, blocks } = ECC_M[version]
  const dataCodewords = total - ec * blocks

  // 位流：模式 0100 + 8 位长度 + 数据
  const bits = []
  const push = (value, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((value >>> i) & 1)
  }
  push(4, 4)
  push(bytes.length, 8)
  for (const b of bytes) push(b, 8)
  const capacity = dataCodewords * 8
  for (let i = 0; i < 4 && bits.length < capacity; i++) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)
  const codewords = []
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j]
    codewords.push(v)
  }
  for (let pad = 0xec; codewords.length < dataCodewords; pad ^= 0xec ^ 0x11) codewords.push(pad)

  // 分块 + 纠错 + 交织
  const blockSize = dataCodewords / blocks
  if (!Number.isInteger(blockSize)) throw new Error('分块异常')
  const dataBlocks = [],
    eccBlocks = []
  const divisor = rsDivisor(ec)
  for (let i = 0; i < blocks; i++) {
    const chunk = codewords.slice(i * blockSize, (i + 1) * blockSize)
    dataBlocks.push(chunk)
    eccBlocks.push(rsRemainder(chunk, divisor))
  }
  const final = []
  for (let i = 0; i < blockSize; i++) for (const b of dataBlocks) final.push(b[i])
  for (let i = 0; i < ec; i++) for (const b of eccBlocks) final.push(b[i])

  // 矩阵
  const size = version * 4 + 17
  const modules = Array.from({ length: size }, () => new Array(size).fill(false))
  const isFunction = Array.from({ length: size }, () => new Array(size).fill(false))
  const setFn = (x, y, dark) => {
    modules[y][x] = dark
    isFunction[y][x] = true
  }
  const drawFinder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy))
        const x = cx + dx,
          y = cy + dy
        if (x >= 0 && x < size && y >= 0 && y < size) setFn(x, y, dist !== 2 && dist !== 4)
      }
  }
  const drawAlign = (cx, cy) => {
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) setFn(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
  }
  // 顺序与规范一致：先定位/定时，再画三个定位图形与校正图形（定位图形覆盖定时线）
  for (let i = 0; i < size; i++) {
    setFn(6, i, i % 2 === 0)
    setFn(i, 6, i % 2 === 0)
  }
  drawFinder(3, 3)
  drawFinder(size - 4, 3)
  drawFinder(3, size - 4)
  const align = ALIGN[version]
  for (let i = 0; i < align.length; i++)
    for (let j = 0; j < align.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === align.length - 1) || (i === align.length - 1 && j === 0)) continue
      drawAlign(align[i], align[j])
    }

  // 格式信息占位（先填 0，掩模选完再写）
  const drawFormat = mask => {
    const data = (0 << 3) | mask // 纠错等级 M 的 formatBits = 0
    let rem = data
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
    const bits = ((data << 10) | rem) ^ 0x5412
    for (let i = 0; i <= 5; i++) setFn(8, i, getBit(bits, i))
    setFn(8, 7, getBit(bits, 6))
    setFn(8, 8, getBit(bits, 7))
    setFn(7, 8, getBit(bits, 8))
    for (let i = 9; i < 15; i++) setFn(14 - i, 8, getBit(bits, i))
    for (let i = 0; i < 8; i++) setFn(size - 1 - i, 8, getBit(bits, i))
    for (let i = 8; i < 15; i++) setFn(8, size - 15 + i, getBit(bits, i))
    setFn(8, size - 8, true)
  }
  drawFormat(0)

  // 数据位按之字形填入
  const dataBits = []
  for (const b of final) for (let i = 7; i >= 0; i--) dataBits.push((b >>> i) & 1)
  let bitIndex = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j
        const upward = ((right + 1) & 2) === 0
        const y = upward ? size - 1 - vert : vert
        if (!isFunction[y][x] && bitIndex < dataBits.length) {
          modules[y][x] = dataBits[bitIndex] === 1
          bitIndex++
        }
      }
    }
  }

  const maskAt = (mask, x, y) => {
    switch (mask) {
      case 0: return (x + y) % 2 === 0
      case 1: return y % 2 === 0
      case 2: return x % 3 === 0
      case 3: return (x + y) % 3 === 0
      case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0
      case 5: return ((x * y) % 2) + ((x * y) % 3) === 0
      case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0
      case 7: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
    }
  }
  const applyMask = mask => {
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) if (!isFunction[y][x] && maskAt(mask, x, y)) modules[y][x] = !modules[y][x]
  }
  const penalty = () => {
    let score = 0
    const runScore = line => {
      let run = 1
      for (let i = 1; i <= line.length; i++) {
        if (i < line.length && line[i] === line[i - 1]) run++
        else {
          if (run >= 5) score += run - 2
          run = 1
        }
      }
    }
    for (let y = 0; y < size; y++) runScore(modules[y])
    for (let x = 0; x < size; x++) runScore(modules.map(row => row[x]))
    for (let y = 0; y < size - 1; y++)
      for (let x = 0; x < size - 1; x++) {
        const c = modules[y][x]
        if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) score += 3
      }
    const pattern = [true, false, true, true, true, false, true, false, false, false, false]
    const quiet = [false, false, false, false, true, false, true, true, true, false, true]
    const finderPenalty = line => {
      // 规范要求：1:1:3:1:1 且任一侧有 4 个浅色模块。行首行尾相当于各补 4 个浅色模块。
      const padded = [...Array(4).fill(false), ...line, ...Array(4).fill(false)]
      let n = 0
      for (let i = 0; i + 11 <= padded.length; i++) {
        const win = padded.slice(i, i + 11)
        if (win.every((v, k) => v === pattern[k])) n++
        else if (win.every((v, k) => v === quiet[k])) n++
      }
      return n
    }
    for (let y = 0; y < size; y++) score += finderPenalty(modules[y]) * 40
    for (let x = 0; x < size; x++) score += finderPenalty(modules.map(row => row[x])) * 40
    const dark = modules.flat().filter(Boolean).length
    const total = size * size
    // k = 最小的非负整数，使深浅比例落在 50%±5k% 内
    const k = Math.max(0, Math.floor((Math.abs(dark * 20 - total * 10) + total - 1) / total) - 1)
    score += k * 10
    return score
  }

  let best = { mask: 0, score: Infinity }
  const scores = []
  for (let mask = 0; mask < 8; mask++) {
    applyMask(mask)
    drawFormat(mask)
    const score = penalty()
    scores.push(score)
    if (score < best.score) best = { mask, score }
    applyMask(mask) // 还原
  }
  if (forceMask !== null) best = { mask: forceMask, score: scores[forceMask] }
  applyMask(best.mask)
  drawFormat(best.mask)
  return { size, modules, version, mask: best.mask, scores }
}

// 调试用：返回全部 8 个掩模的惩罚分
export function maskScores(text) {
  return encode(text).scores
}

// 调试用：强制指定掩模
export function toMatrixWithMask(text, mask) {
  return encode(text, mask).modules
}

export function toSvg(text, { scale = 8, quiet = 4, dark = '#0f172a', light = '#ffffff' } = {}) {
  const { size, modules } = encode(text)
  const dim = size + quiet * 2
  let path = ''
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) if (modules[y][x]) path += `M${x + quiet} ${y + quiet}h1v1h-1z`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${dim * scale}" height="${dim * scale}" shape-rendering="crispEdges" role="img">` +
    `<rect width="${dim}" height="${dim}" fill="${light}"/><path d="${path}" fill="${dark}"/></svg>`
  )
}

export function toMatrix(text) {
  return encode(text).modules
}
