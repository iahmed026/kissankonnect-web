export async function compressPhoto(file: File, minimum = { width: 480, height: 360 }) {
  if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 16 * 1024 * 1024) {
    throw new Error('invalid_photo')
  }
  const image = await createImageBitmap(file)
  try {
    if (image.width < minimum.width || image.height < minimum.height) throw new Error('invalid_photo')
    const ratio = Math.min(1, 1440 / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.width * ratio)
    canvas.height = Math.round(image.height * ratio)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('invalid_photo')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82))
    if (!blob || blob.size > 3 * 1024 * 1024) throw new Error('invalid_photo')
    return blob
  } finally {
    image.close()
  }
}

