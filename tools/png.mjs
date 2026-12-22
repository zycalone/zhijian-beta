// 把 QR 矩阵渲染成 PNG（灰度图，无依赖）。用于给扫码工具做端到端解码验证，也作为 SVG 的备用图。
import zlib from 'node:zlib'

const crcTable = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

const crc32 = buf => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const chunk = (type, data) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body), 0)
  return Buffer.concat([len, body, crc])
}

/**
 * @param {boolean[][]} modules 二维码矩阵（true = 深色）
 * @param {{scale?:number, quiet?:number}} opts
 * @returns {Buffer} PNG 二进制
 */
export function matrixToPng(modules, { scale = 8, quiet = 4 } = {}) {
  const size = modules.length
  const dim = (size + quiet * 2) * scale
  const raw = Buffer.alloc((dim + 1) * dim, 0xff)
  for (let y = 0; y < dim; y++) {
    const rowStart = y * (dim + 1)
    raw[rowStart] = 0 // 每行首个字节是滤波器类型 0
    const sy = Math.floor(y / scale) - quiet
    for (let x = 0; x < dim; x++) {
      const sx = Math.floor(x / scale) - quiet
      const dark = sy >= 0 && sy < size && sx >= 0 && sx < size && modules[sy][sx]
      raw[rowStart + 1 + x] = dark ? 0x0f : 0xff
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(dim, 0)
  ihdr.writeUInt32BE(dim, 4)
  ihdr[8] = 8 // 位深
  ihdr[9] = 0 // 灰度
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
