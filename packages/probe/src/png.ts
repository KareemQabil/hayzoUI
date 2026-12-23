// A small PNG reader and writer for the screenshots Chromium makes: 8 bits per channel, RGB or RGBA, not interlaced.
import { deflateSync, inflateSync } from 'node:zlib'

export interface Bitmap {
  width: number
  height: number
  /** RGBA. */
  data: Uint8Array
}

export function decodePng(png: Buffer): Bitmap {
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  const depth = png[24]
  const colour = png[25]
  const channels = colour === 6 ? 4 : colour === 2 ? 3 : 0
  if (depth !== 8 || channels === 0 || png[28] !== 0) throw new Error('unsupported PNG layout')
  const parts: Buffer[] = []
  for (let at = 8; at < png.length; ) {
    const size = png.readUInt32BE(at)
    if (png.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(png.subarray(at + 8, at + 8 + size))
    at += size + 12
  }
  const raw = inflateSync(Buffer.concat(parts))
  const stride = width * channels
  const lines = new Uint8Array(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!
    for (let x = 0; x < stride; x++) {
      const at = y * stride + x
      const left = x >= channels ? lines[at - channels]! : 0
      const up = y > 0 ? lines[at - stride]! : 0
      const corner = x >= channels && y > 0 ? lines[at - stride - channels]! : 0
      let add = 0
      if (filter === 1) add = left
      else if (filter === 2) add = up
      else if (filter === 3) add = (left + up) >> 1
      else if (filter === 4) {
        const p = left + up - corner
        const a = Math.abs(p - left)
        const b = Math.abs(p - up)
        const c = Math.abs(p - corner)
        add = a <= b && a <= c ? left : b <= c ? up : corner
      }
      lines[at] = raw[y * (stride + 1) + 1 + x]! + add
    }
  }
  if (channels === 4) return { width, height, data: lines }
  const data = new Uint8Array(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = lines[i * 3]!
    data[i * 4 + 1] = lines[i * 3 + 1]!
    data[i * 4 + 2] = lines[i * 3 + 2]!
    data[i * 4 + 3] = 255
  }
  return { width, height, data }
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc = (b: Buffer): number => {
  let c = 0xffffffff
  for (const v of b) c = CRC[(c ^ v) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type: string, body: Buffer): Buffer => {
  const out = Buffer.alloc(body.length + 12)
  out.writeUInt32BE(body.length, 0)
  out.write(type, 4, 'latin1')
  body.copy(out, 8)
  out.writeUInt32BE(crc(out.subarray(4, body.length + 8)), body.length + 8)
  return out
}

export function encodePng({ width, height, data }: Bitmap): Buffer {
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head[8] = 8
  head[9] = 6
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) raw.set(data.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

export interface InkLoss {
  /** Device pixels of ink that only appear when the clipping is lifted, inside the region. */
  lost: number
  /** Ink inside the region's row band and above it: all ink of the lifted picture. */
  total: number
  /** How many device-pixel rows, and columns, hold lost ink. */
  rows: number
  columns: number
}

const darkness = (b: Bitmap, i: number): number => 255 - Math.min(b.data[i]!, b.data[i + 1]!, b.data[i + 2]!)

/** Compares black-on-white renderings with and without clipping. `region` is in device pixels. */
export function inkLoss(clipped: Bitmap, lifted: Bitmap, region: { x0: number; y0: number; x1: number; y1: number }): InkLoss {
  let lost = 0
  let total = 0
  const rows = new Set<number>()
  const columns = new Set<number>()
  const w = Math.min(clipped.width, lifted.width)
  const h = Math.min(clipped.height, lifted.height)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const now = darkness(lifted, (y * lifted.width + x) * 4)
      if (now < 128) continue
      total++
      if (y < region.y0 || y >= region.y1 || x < region.x0 || x >= region.x1) continue
      if (darkness(clipped, (y * clipped.width + x) * 4) < 64) {
        lost++
        rows.add(y)
        columns.add(x)
      }
    }
  }
  return { lost, total, rows: rows.size, columns: columns.size }
}

/** The lifted rendering with the lost ink in red: the picture that explains the finding. */
export function markLoss(clipped: Bitmap, lifted: Bitmap): Bitmap {
  const data = new Uint8Array(lifted.data)
  for (let y = 0; y < Math.min(clipped.height, lifted.height); y++) {
    for (let x = 0; x < Math.min(clipped.width, lifted.width); x++) {
      const i = (y * lifted.width + x) * 4
      const d = darkness(lifted, i)
      if (d > 40 && darkness(clipped, (y * clipped.width + x) * 4) < d - 100) {
        data[i] = 214
        data[i + 1] = 40
        data[i + 2] = 40
      }
    }
  }
  return { width: lifted.width, height: lifted.height, data }
}
