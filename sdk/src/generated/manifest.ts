// This manifest pins the Engine source revision and bytes used to generate
// engine-v2.ts. Regenerate it only when the Engine contract artifact changes.
export const ENGINE_CONTRACT_MANIFEST = {
  schemaVersion: 2,
  sourceRevision: '8415fa88280d2385660f866f8ea2d3a126635cf1',
  sourceTree: 'clean',
  artifact: 'contract/generated/engine-v2.ts',
  artifactSHA256: 'adeb8cf80d659d6309bda2f9c1bbe7c699a7e22b30d431bbb3d2576f72240b28',
  schemaSHA256: '8a8667ecc55545a10bcf176b643c75c98e9845d28669e38bc97d7069245120da',
} as const
