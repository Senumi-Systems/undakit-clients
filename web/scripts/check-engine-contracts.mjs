import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const artifactPath = resolve('src/generated/engine-v2.ts')
const manifestPath = resolve('src/generated/engine-v2.manifest.ts')
const [artifact, manifest] = await Promise.all([readFile(artifactPath), readFile(manifestPath, 'utf8')])
const expected = manifest.match(/artifactSHA256:\s*'([a-f0-9]{64})'/)?.[1]
const actual = createHash('sha256').update(artifact).digest('hex')
if (!expected || expected !== actual) {
  throw new Error(`Engine contract bundle drift: expected ${expected ?? 'missing digest'}, got ${actual}`)
}
const engineSource = process.env.UNDAKIT_ENGINE_CONTRACT_PATH
if (engineSource) {
  const source = await readFile(resolve(engineSource))
  const sourceDigest = createHash('sha256').update(source).digest('hex')
  if (sourceDigest !== actual) throw new Error(`Standalone UI contract differs from Engine source: ${sourceDigest}`)
}
console.log(`Engine v2 contract bundle verified (${actual})`)
