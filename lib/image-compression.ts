/**
 * Comprime y convierte una imagen a formato WebP en el navegador antes de subirla
 * a Firebase Storage. Mantiene la relación de aspecto, limita el ancho/alto máximo
 * y devuelve el archivo original si ocurre cualquier error o si es GIF animado.
 */
export async function compressImageToWebP(
  file: File,
  options: { maxDimension?: number; quality?: number } = {}
): Promise<File> {
  const { maxDimension = 1600, quality = 0.82 } = options

  // No alterar archivos que no sean imágenes o GIFs (para no perder animación)
  if (!file.type.startsWith("image/") || file.type === "image/gif") {
    return file
  }

  // Si ya es WebP y pesa menos de 180 KB, mantener tal cual
  if (file.type === "image/webp" && file.size <= 180 * 1024) {
    return file
  }

  try {
    const imageBitmap = await createImageBitmap(file)
    let { width, height } = imageBitmap

    if (width > maxDimension || height > maxDimension) {
      const ratio = Math.min(maxDimension / width, maxDimension / height)
      width = Math.round(width * ratio)
      height = Math.round(height * ratio)
    }

    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext("2d")
    if (!ctx) {
      imageBitmap.close()
      return file
    }

    ctx.drawImage(imageBitmap, 0, 0, width, height)
    imageBitmap.close()

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/webp", quality)
    )

    if (!blob || blob.size >= file.size) {
      return file
    }

    const baseName = file.name.replace(/\.[^.]+$/, "")
    return new File([blob], `${baseName}.webp`, {
      type: "image/webp",
      lastModified: Date.now(),
    })
  } catch {
    return file
  }
}
