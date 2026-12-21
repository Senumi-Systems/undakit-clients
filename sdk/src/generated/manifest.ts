// This manifest pins the Engine source revision and bytes used to generate
// engine-v2.ts. Regenerate it only when the Engine contract artifact changes.
export const ENGINE_CONTRACT_MANIFEST = {
  schemaVersion: 2,
  sourceRevision: 'cb2272c04aa077e07e8359641b38b6c10982c611',
  sourceTree: 'uncommitted',
  artifact: 'contract/generated/engine-v2.ts',
  artifactSHA256: 'f655b9dd8f66d2c94897ca389e183aacc1632cd745a84df8c06fbcfd4302d08f',
  schemaSHA256: '6c940ea03084e5a28e16362836e346f51e4f143c8f9131788ac8e47da9632bca',
} as const
