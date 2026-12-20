import { fitWithin } from './upload-rules'

const MAX_SIDE = 2000
const JPEG_QUALITY = 0.85
const SHRINKABLE = ['image/jpeg', 'image/png', 'image/webp']

/** Resize a photo on the device before upload: longest side 2000 px, JPEG at 0.85. Anything else, or a browser without canvas, is returned as is. */
export async function shrinkImageForUpload(file: File): Promise<File> {
  if (!SHRINKABLE.includes(file.type) || typeof createImageBitmap !== 'function' || typeof OffscreenCanvas === 'undefined') return file
  const bitmap = await createImageBitmap(file)
  const size = fitWithin(bitmap.width, bitmap.height, MAX_SIDE)
  const canvas = new OffscreenCanvas(size.width, size.height)
  const context = canvas.getContext('2d')
  if (!context) return file
  context.drawImage(bitmap, 0, 0, size.width, size.height)
  bitmap.close()
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: JPEG_QUALITY })
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
}
