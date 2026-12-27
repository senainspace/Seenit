import { tx } from './i18n.js'

// Reads a chosen file. The caller releases it with releasePicture when it is no longer shown.
export async function loadPicture(file) {
  const picture = new Image()
  picture.src = URL.createObjectURL(file)
  try {
    await picture.decode()
  } catch {
    releasePicture(picture)
    throw new Error(tx('This file cannot be read as a picture. Please try a JPEG or PNG.'))
  }
  return picture
}

export const releasePicture = (picture) => URL.revokeObjectURL(picture.src)

// The part of a W x H picture to keep: always inside the picture and always of the wanted shape.
// view = { x, y, zoom }: the centre as a share of the picture (0-1), and 1 = as much as possible fits.
export function cropBox(W, H, aspect, { x, y, zoom }) {
  const w = Math.min(W, H * aspect) / zoom
  const h = w / aspect
  const inside = (value, max) => Math.min(Math.max(value, 0), Math.max(max, 0))
  return { left: inside(x * W - w / 2, W - w), top: inside(y * H - h / 2, H - h), w, h }
}

// Draws the chosen part as a JPEG of at most maxBytes. Drawing it again also drops hidden data such as the location.
export async function cutPicture(picture, box, width, height, maxBytes) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff' // behind transparent pictures
  ctx.fillRect(0, 0, width, height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(picture, box.left, box.top, box.w, box.h, 0, 0, width, height)
  for (const quality of [0.85, 0.7, 0.5]) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (blob && blob.size <= maxBytes) return blob
  }
  throw new Error(tx('The picture could not be prepared. Please try another one.'))
}
