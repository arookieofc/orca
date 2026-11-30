import { sha256 } from './sha256'

const BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

/** Unpadded base64url sha256 digest; byte-identical to node's createHash('sha256').update(...).digest('base64url'). */
export function sha256Base64Url(message: Uint8Array): string {
  const digest = sha256(message)
  let encoded = ''
  for (let index = 0; index < digest.length; index += 3) {
    const byte0 = digest[index]
    const byte1 = digest[index + 1]
    const byte2 = digest[index + 2]
    encoded += BASE64URL_ALPHABET[byte0 >> 2]
    encoded += BASE64URL_ALPHABET[((byte0 & 3) << 4) | ((byte1 ?? 0) >> 4)]
    if (byte1 === undefined) {
      break
    }
    encoded += BASE64URL_ALPHABET[((byte1 & 15) << 2) | ((byte2 ?? 0) >> 6)]
    if (byte2 === undefined) {
      break
    }
    encoded += BASE64URL_ALPHABET[byte2 & 63]
  }
  return encoded
}
