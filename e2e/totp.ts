import { createHmac } from 'node:crypto'

const STEP_MS = 30_000
export const stepAt = (now = Date.now()) => Math.floor(now / STEP_MS)

function bytesOf(base32: string) {
  let bits = ''
  for (const char of base32) bits += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(char).toString(2).padStart(5, '0')
  return Buffer.from(Array.from({ length: Math.floor(bits.length / 8) }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8), 2)))
}

/** The six digits an authenticator shows for this key at this step (RFC 6238, SHA-1). */
export function codeAt(key: string, step: number) {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const digest = createHmac('sha1', bytesOf(key)).update(counter).digest()
  const offset = digest[19] & 15
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}
