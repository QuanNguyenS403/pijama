const STANDARD_ALLOWED_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp'])
const HEIC_MIME = new Set(['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence'])

function isHeicFile(file) {
  const type = String(file?.type || '').toLowerCase()
  const name = String(file?.name || '').toLowerCase()
  return HEIC_MIME.has(type) || /\.heic$|\.heif$/i.test(name)
}

function isSupportedImageFile(file) {
  const type = String(file?.type || '').toLowerCase()
  const name = String(file?.name || '').toLowerCase()
  if (STANDARD_ALLOWED_MIME.has(type)) return true
  if (isHeicFile(file)) return true
  return /\.(jpe?g|png|webp)$/i.test(name)
}

function loadBitmapOrImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve({ width: img.naturalWidth || img.width, height: img.naturalHeight || img.height, source: img })
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Không thể giải mã hình ảnh'))
    }
    img.src = objectUrl
  })
}

function canvasToJpegBlob(canvas, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality)
  })
}

/**
 * Chuẩn hóa, tự chuyển HEIC (nếu trình duyệt hỗ trợ giải mã như iOS Safari) và nén ảnh camera > 1.8MB
 * trước khi gửi lên server. Ảnh JPEG/PNG/WebP <= 1.8MB được giữ nguyên bản 100%.
 */
export async function prepareUploadImage(
  file,
  {
    maxSizeBytes = 5 * 1024 * 1024,
    compressThresholdBytes = 1.8 * 1024 * 1024,
    maxDimension = 1800,
  } = {}
) {
  if (!file) {
    return { ok: false, error: 'Chưa chọn tệp hình ảnh.' }
  }

  const heic = isHeicFile(file)
  if (!isSupportedImageFile(file)) {
    return { ok: false, error: 'Chỉ hỗ trợ ảnh định dạng JPEG, PNG hoặc WebP.' }
  }

  // Ảnh chuẩn và gọn nhẹ -> giữ nguyên bản để không làm giảm chất lượng trên Desktop
  if (!heic && file.size <= compressThresholdBytes) {
    return { ok: true, file, converted: false }
  }

  try {
    const decoded = await loadBitmapOrImage(file)
    const qualities = [0.86, 0.76, 0.66]
    const dimensionSteps = [maxDimension, 1400, 1100]

    for (const dim of dimensionSteps) {
      const scale = Math.min(1, dim / Math.max(decoded.width || 1, decoded.height || 1))
      const targetWidth = Math.max(1, Math.round(decoded.width * scale))
      const targetHeight = Math.max(1, Math.round(decoded.height * scale))

      const canvas = document.createElement('canvas')
      canvas.width = targetWidth
      canvas.height = targetHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) break

      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, targetWidth, targetHeight)
      ctx.drawImage(decoded.source, 0, 0, targetWidth, targetHeight)

      for (const quality of qualities) {
        const blob = await canvasToJpegBlob(canvas, quality)
        if (blob && blob.size <= maxSizeBytes) {
          const baseName = String(file.name || 'photo').replace(/\.[^.]+$/, '')
          const convertedFile = new File([blob], `${baseName}.jpg`, {
            type: 'image/jpeg',
            lastModified: Date.now(),
          })
          return { ok: true, file: convertedFile, converted: true }
        }
      }
    }

    return { ok: false, error: 'Dung lượng ảnh quá lớn sau khi nén (tối đa 5MB). Vui lòng chọn ảnh khác.' }
  } catch {
    if (heic) {
      return {
        ok: false,
        error: 'Trình duyệt hiện tại chưa tự chuyển được ảnh HEIC/HEIF. Vui lòng chụp lại bằng định dạng JPEG/PNG hoặc đổi ảnh khác.',
      }
    }
    if (file.size <= maxSizeBytes && !heic) {
      return { ok: true, file, converted: false }
    }
    return { ok: false, error: 'Dung lượng ảnh không được vượt quá 5MB.' }
  }
}
