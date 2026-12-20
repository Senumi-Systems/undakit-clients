import { describe, expect, it } from 'vitest'
import { fitWithin, formatFileSize, refuseUpload, type UploadRules } from './upload-rules'

const rules: UploadRules = { extensions: ['pdf', 'jpg', 'jpeg', 'png'], formatsLabel: 'PDF, JPG or PNG', maxBytes: 10 * 1024 * 1024, maxFiles: 2 }
const MB = 1024 * 1024

describe('refuseUpload', () => {
  it.each([
    { name: 'allowed PDF', file: { name: 'note.pdf', size: 1000 }, attached: 0, reason: null },
    { name: 'upper-case extension is allowed', file: { name: 'SCAN.JPG', size: 1000 }, attached: 0, reason: null },
    { name: 'wrong format names the allowed ones', file: { name: 'stock.xlsx', size: 1000 }, attached: 0, reason: 'Not allowed. Use PDF, JPG or PNG.' },
    { name: 'no extension is refused', file: { name: 'receipt', size: 1000 }, attached: 0, reason: 'Not allowed. Use PDF, JPG or PNG.' },
    { name: 'too big states size and limit', file: { name: 'video.pdf', size: 48 * MB }, attached: 0, reason: 'Too big: 48.0 MB. The limit is 10.0 MB.' },
    { name: 'count limit reached', file: { name: 'a.pdf', size: 1000 }, attached: 2, reason: 'You can attach up to 2 files.' },
  ])('$name', ({ file, attached, reason }) => {
    expect(refuseUpload(file, rules, attached)).toBe(reason)
  })
})

describe('formatFileSize', () => {
  it.each([
    { bytes: 84 * 1024, text: '84 KB' },
    { bytes: 1, text: '1 KB' },
    { bytes: Math.round(2.4 * MB), text: '2.4 MB' },
  ])('$bytes bytes is $text', ({ bytes, text }) => {
    expect(formatFileSize(bytes)).toBe(text)
  })
})

describe('fitWithin', () => {
  it.each([
    { name: 'scales the long side down', size: [4000, 3000], max: 2000, want: { width: 2000, height: 1500 } },
    { name: 'never enlarges', size: [800, 600], max: 2000, want: { width: 800, height: 600 } },
  ])('$name', ({ size, max, want }) => {
    expect(fitWithin(size[0], size[1], max)).toEqual(want)
  })
})
