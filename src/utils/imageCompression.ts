export function compressDataUrlImage(
  dataUrl: string,
  maxDimension = 720,
  quality = 0.72,
  maxChars = 240_000
): Promise<string> {
  return new Promise((resolve) => {
    if (!dataUrl.startsWith('data:image/')) {
      resolve(dataUrl);
      return;
    }

    if (dataUrl.length <= maxChars) {
      resolve(dataUrl);
      return;
    }

    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(1, maxDimension / Math.max(img.width, img.height, 1));
      const width = Math.max(1, Math.round(img.width * ratio));
      const height = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl.slice(0, maxChars));
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);

      let currentQuality = quality;
      let compressed = canvas.toDataURL('image/jpeg', currentQuality);
      while (compressed.length > maxChars && currentQuality > 0.35) {
        currentQuality = Number((currentQuality - 0.1).toFixed(2));
        compressed = canvas.toDataURL('image/jpeg', currentQuality);
      }

      if (compressed.length > maxChars) {
        const smallerCanvas = document.createElement('canvas');
        smallerCanvas.width = Math.max(1, Math.round(width * 0.65));
        smallerCanvas.height = Math.max(1, Math.round(height * 0.65));
        const sCtx = smallerCanvas.getContext('2d');
        if (sCtx) {
          sCtx.drawImage(canvas, 0, 0, smallerCanvas.width, smallerCanvas.height);
          compressed = smallerCanvas.toDataURL('image/jpeg', 0.65);
        }
      }

      resolve(compressed);
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export function compressImageFileToDataUrl(
  file: File,
  maxDimension = 720,
  quality = 0.74
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      if (!raw) {
        reject(new Error('EMPTY_IMAGE'));
        return;
      }
      void compressDataUrlImage(raw, maxDimension, quality).then(resolve);
    };
    reader.onerror = () => reject(new Error('READ_IMAGE_FAILED'));
    reader.readAsDataURL(file);
  });
}
