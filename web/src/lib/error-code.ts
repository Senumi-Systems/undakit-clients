const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

/** Short code a person can quote to support, e.g. "ERR-7Q2K". Random per error, not an Engine request id. */
export function makeErrorCode(random: () => number = Math.random): string {
  let code = ''
  for (let i = 0; i < 4; i++) code += ALPHABET[Math.floor(random() * ALPHABET.length)]
  return `ERR-${code}`
}

/** Time stamp shown next to the code, e.g. "16 Nov 11:42". */
export function formatErrorTime(at: Date): string {
  return at.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
}
