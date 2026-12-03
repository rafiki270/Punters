import { randomBytes, randomInt } from 'node:crypto'

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz'

/** Short random identifier, e.g. `it_k3v9x0a2bq7m`. */
export function id(prefix: string): string {
  let out = ''
  for (const byte of randomBytes(12)) out += ALPHABET[byte % ALPHABET.length]
  return `${prefix}_${out}`
}

/** Letters and digits that cannot be mistaken for each other across a room. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** Pairing code shown on a TV as two groups of four, e.g. `K7QM 2XHP`. */
export function pairingCode(length = 8): string {
  let out = ''
  for (let i = 0; i < length; i++) out += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]
  return out
}

export function secret(bytes = 24): string {
  return randomBytes(bytes).toString('base64url')
}
