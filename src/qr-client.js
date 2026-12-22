// 浏览器内用的 QR 编码器（与 tools/qr.mjs 同一套算法：字节模式 / 纠错等级 M / 版本 1-6）。
// 用于按“当前访问域名”现场生成二维码，这样站点换域名或换平台后二维码自动跟着走。
(function () {
  const ECC_M = { 1: { total: 26, ec: 10, blocks: 1 }, 2: { total: 44, ec: 16, blocks: 1 }, 3: { total: 70, ec: 26, blocks: 1 }, 4: { total: 100, ec: 18, blocks: 2 }, 5: { total: 134, ec: 24, blocks: 2 }, 6: { total: 172, ec: 16, blocks: 4 } }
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

  function encode(text) {
    const bytes = [...new TextEncoder().encode(text)]
    let version = 0
    for (let v = 1; v <= 6; v++) {
      const { total, ec, blocks } = ECC_M[v]
      if (bytes.length + 2 <= total - ec * blocks) { version = v; break }
    }
    if (!version) throw new Error('内容过长')
    const { total, ec, blocks } = ECC_M[version]
    const dataCodewords = total - ec * blocks
    const bits = []
    const push = (v, len) => { for (let i = len - 1; i >= 0; i--) bits.push((v >>> i) & 1) }
    push(4, 4); push(bytes.length, 8)
    for (const b of bytes) push(b, 8)
    const capacity = dataCodewords * 8
    for (let i = 0; i < 4 && bits.length < capacity; i++) bits.push(0)
    while (bits.length % 8) bits.push(0)
    const codewords = []
    for (let i = 0; i < bits.length; i += 8) {
      let v = 0
      for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j]
      codewords.push(v)
    }
    for (let pad = 0xec; codewords.length < dataCodewords; pad ^= 0xec ^ 0x11) codewords.push(pad)

    const blockSize = dataCodewords / blocks
    const divisor = rsDivisor(ec)
    const dataBlocks = [], eccBlocks = []
    for (let i = 0; i < blocks; i++) {
      const chunk = codewords.slice(i * blockSize, (i + 1) * blockSize)
      dataBlocks.push(chunk)
      eccBlocks.push(rsRemainder(chunk, divisor))
    }
    const final = []
    for (let i = 0; i < blockSize; i++) for (const b of dataBlocks) final.push(b[i])
    for (let i = 0; i < ec; i++) for (const b of eccBlocks) final.push(b[i])

    const size = version * 4 + 17
    const modules = Array.from({ length: size }, () => new Array(size).fill(false))
    const isFn = Array.from({ length: size }, () => new Array(size).fill(false))
    const setFn = (x, y, dark) => { modules[y][x] = dark; isFn[y][x] = true }
    for (let i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0) }
    const finder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy
        if (x >= 0 && x < size && y >= 0 && y < size) setFn(x, y, dist !== 2 && dist !== 4)
      }
    }
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4)
    const align = ALIGN[version]
    for (let i = 0; i < align.length; i++) for (let j = 0; j < align.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === align.length - 1) || (i === align.length - 1 && j === 0)) continue
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setFn(align[i] + dx, align[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
    }
    const drawFormat = mask => {
      const data = (0 << 3) | mask
      let rem = data
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
      const fb = ((data << 10) | rem) ^ 0x5412
      for (let i = 0; i <= 5; i++) setFn(8, i, getBit(fb, i))
      setFn(8, 7, getBit(fb, 6)); setFn(8, 8, getBit(fb, 7)); setFn(7, 8, getBit(fb, 8))
      for (let i = 9; i < 15; i++) setFn(14 - i, 8, getBit(fb, i))
      for (let i = 0; i < 8; i++) setFn(size - 1 - i, 8, getBit(fb, i))
      for (let i = 8; i < 15; i++) setFn(8, size - 15 + i, getBit(fb, i))
      setFn(8, size - 8, true)
    }
    drawFormat(0)
    const dataBits = []
    for (const b of final) for (let i = 7; i >= 0; i--) dataBits.push((b >>> i) & 1)
    let idx = 0
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5
      for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j
        const upward = ((right + 1) & 2) === 0
        const y = upward ? size - 1 - vert : vert
        if (!isFn[y][x] && idx < dataBits.length) { modules[y][x] = dataBits[idx] === 1; idx++ }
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
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!isFn[y][x] && maskAt(mask, x, y)) modules[y][x] = !modules[y][x]
    }
    const penalty = () => {
      let score = 0
      const runScore = line => {
        let run = 1
        for (let i = 1; i <= line.length; i++) {
          if (i < line.length && line[i] === line[i - 1]) run++
          else { if (run >= 5) score += run - 2; run = 1 }
        }
      }
      for (let y = 0; y < size; y++) runScore(modules[y])
      for (let x = 0; x < size; x++) runScore(modules.map(r => r[x]))
      for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) {
        const c = modules[y][x]
        if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) score += 3
      }
      const p1 = [true, false, true, true, true, false, true, false, false, false, false]
      const p2 = [false, false, false, false, true, false, true, true, true, false, true]
      const fp = line => {
        const padded = [...Array(4).fill(false), ...line, ...Array(4).fill(false)]
        let n = 0
        for (let i = 0; i + 11 <= padded.length; i++) {
          const w = padded.slice(i, i + 11)
          if (w.every((v, k) => v === p1[k]) || w.every((v, k) => v === p2[k])) n++
        }
        return n
      }
      for (let y = 0; y < size; y++) score += fp(modules[y]) * 40
      for (let x = 0; x < size; x++) score += fp(modules.map(r => r[x])) * 40
      const dark = modules.flat().filter(Boolean).length
      const tot = size * size
      const k = Math.max(0, Math.floor((Math.abs(dark * 20 - tot * 10) + tot - 1) / tot) - 1)
      score += k * 10
      return score
    }
    let best = { mask: 0, score: Infinity }
    for (let mask = 0; mask < 8; mask++) {
      applyMask(mask); drawFormat(mask)
      const s = penalty()
      if (s < best.score) best = { mask, score: s }
      applyMask(mask)
    }
    applyMask(best.mask); drawFormat(best.mask)
    return { size, modules }
  }

  window.makeQrSvgDataUrl = function (text, { quiet = 4, dark = '#0f172a', light = '#ffffff' } = {}) {
    const { size, modules } = encode(text)
    const dim = size + quiet * 2
    let path = ''
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (modules[y][x]) path += `M${x + quiet} ${y + quiet}h1v1h-1z`
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="${light}"/><path d="${path}" fill="${dark}"/></svg>`
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  }
})()
