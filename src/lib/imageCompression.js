const TARGET_IMAGE_BYTES = 1024 * 1024 - 1024;
const MAX_SOURCE_IMAGE_BYTES = 20 * 1024 * 1024;

/**
 * Converts user-selected images to WebP and repeatedly reduces quality/resolution
 * until the resulting file is strictly smaller than 1 MB.
 */
export async function compressImageUnder1MB(file) {
  if (!file || !file.type?.startsWith('image/')) {
    throw new Error('Pilih file gambar yang valid.');
  }
  if (file.size > MAX_SOURCE_IMAGE_BYTES) {
    throw new Error('Ukuran gambar asli maksimal 20 MB.');
  }

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('Gambar tidak dapat dibaca. Coba simpan ulang sebagai JPG, PNG, atau WebP.');
  }

  try {
    const canvas = document.createElement('canvas');
    let scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));

    for (let pass = 0; pass < 12; pass += 1) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d', { alpha: true });
      if (!context) throw new Error('Browser tidak mendukung pemrosesan gambar.');

      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      for (let quality = 0.88; quality >= 0.32; quality -= 0.08) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
        if (blob && blob.size > 0 && blob.size <= TARGET_IMAGE_BYTES) {
          const originalName = file.name || 'gambar';
          const baseName = originalName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-') || 'gambar';
          return new File([blob], baseName + '.webp', {
            type: 'image/webp',
            lastModified: Date.now()
          });
        }
      }
      scale *= 0.78;
    }

    throw new Error('Gambar belum dapat dikompres hingga di bawah 1 MB. Coba gunakan gambar dengan resolusi lebih kecil.');
  } finally {
    bitmap.close?.();
  }
}
