export const convertFilesToBase64 = async (
  files: File[]
): Promise<{ data: string; mimeType: string; text?: string; fileName?: string }[]> => {
  const resolveMimeType = (file: File) => {
    if (file.type && file.type.trim().length > 0) return file.type;
    const ext = file.name.toLowerCase().split('.').pop() || '';
    if (ext === 'png') return 'image/png';
    if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
    if (ext === 'webp') return 'image/webp';
    if (ext === 'gif') return 'image/gif';
    if (ext === 'svg') return 'image/svg+xml';
    if (ext === 'pdf') return 'application/pdf';
    if (ext === 'docx')
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (ext === 'doc') return 'application/msword';
    if (ext === 'pptx')
      return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    if (ext === 'ppt') return 'application/vnd.ms-powerpoint';
    if (ext === 'xlsx') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (ext === 'xls') return 'application/vnd.ms-excel';
    if (ext === 'csv') return 'text/csv';
    if (ext === 'txt') return 'text/plain';
    if (ext === 'md') return 'text/markdown';
    if (ext === 'json') return 'application/json';
    return 'application/octet-stream';
  };

  return Promise.all(
    files.map((file) => {
      return new Promise<{ data: string; mimeType: string; text?: string; fileName?: string }>(
        (resolve, reject) => {
          const detectedMime = resolveMimeType(file);
          const isTextFile =
            detectedMime.startsWith('text/') ||
            file.name.endsWith('.md') ||
            file.name.endsWith('.json') ||
            file.name.endsWith('.csv') ||
            file.name.endsWith('.xml') ||
            file.name.endsWith('.yaml') ||
            file.name.endsWith('.yml') ||
            file.name.endsWith('.txt');

          if (isTextFile) {
            const reader = new FileReader();
            reader.onload = () => {
              const textContent = reader.result as string;
              resolve({ data: '', mimeType: detectedMime, text: textContent, fileName: file.name });
            };
            reader.onerror = reject;
            reader.readAsText(file);
          } else {
            const reader = new FileReader();
            reader.onload = () => {
              const result = reader.result as string;
              const isRasterImage =
                detectedMime.startsWith('image/') &&
                !detectedMime.includes('svg') &&
                !detectedMime.includes('gif');

              if (isRasterImage && result.startsWith('data:image/')) {
                // Compress large screenshots/photos to crisp JPEG (<= 1280px) so free
                // vision endpoints accept the payload quickly without 413/5xx failures.
                const img = new Image();
                img.onload = () => {
                  const maxDim = 1280;
                  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
                  if (scale === 1 && result.length <= 450_000) {
                    const base64Data = result.includes(',') ? result.split(',')[1] : result;
                    resolve({ data: base64Data, mimeType: detectedMime, fileName: file.name });
                    return;
                  }
                  try {
                    const canvas = document.createElement('canvas');
                    canvas.width = Math.max(1, Math.round(img.width * scale));
                    canvas.height = Math.max(1, Math.round(img.height * scale));
                    const ctx = canvas.getContext('2d');
                    if (!ctx) {
                      const base64Data = result.includes(',') ? result.split(',')[1] : result;
                      resolve({ data: base64Data, mimeType: detectedMime, fileName: file.name });
                      return;
                    }
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    const compressed = canvas.toDataURL('image/jpeg', 0.85);
                    const base64Data = compressed.includes(',')
                      ? compressed.split(',')[1]
                      : compressed;
                    resolve({ data: base64Data, mimeType: 'image/jpeg', fileName: file.name });
                  } catch {
                    const base64Data = result.includes(',') ? result.split(',')[1] : result;
                    resolve({ data: base64Data, mimeType: detectedMime, fileName: file.name });
                  }
                };
                img.onerror = () => {
                  const base64Data = result.includes(',') ? result.split(',')[1] : result;
                  resolve({ data: base64Data, mimeType: detectedMime, fileName: file.name });
                };
                img.src = result;
                return;
              }

              const base64Data = result.includes(',') ? result.split(',')[1] : result;
              resolve({ data: base64Data, mimeType: detectedMime, fileName: file.name });
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
          }
        }
      );
    })
  );
};
