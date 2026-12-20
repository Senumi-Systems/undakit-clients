import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const sourcePath = resolve('src/generated/engine-v2.ts')
const checkerPath = resolve('scripts/check-engine-contracts.mjs')
const directory = await mkdtemp(join(tmpdir(), 'undakit-engine-contract-drift-'))
const staleSourcePath = join(directory, 'engine-v2.ts')

try {
  const producerArtifact = await readFile(sourcePath, 'utf8')
  await writeFile(staleSourcePath, `${producerArtifact}\n// deliberately stale producer copy\n`)
  const result = spawnSync(process.execPath, [checkerPath], {
    encoding: 'utf8',
    env: { ...process.env, UNDAKIT_ENGINE_CONTRACT_PATH: staleSourcePath },
  })
  assert.notEqual(result.status, 0, 'contract check must fail against changed Engine producer bytes')
  assert.match(result.stderr, /Standalone UI contract differs from Engine source/)
} finally {
  await rm(directory, { recursive: true, force: true })
}

console.log('Engine contract drift check rejects changed producer bytes')
