export interface Source {
  canvas: HTMLCanvasElement;
  name: string;
  width: number;
  height: number;
}

export async function decode(file: File | undefined, signal: AbortSignal): Promise<Source> {
  const image = new Image();
  const url = file ? URL.createObjectURL(file) : new URL('./sample.avif', import.meta.url).href;
  const cancel = (): void => { image.removeAttribute('src'); };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    image.src = url;
    await image.decode();
    signal.throwIfAborted();
    const { naturalWidth: width, naturalHeight: height } = image;
    if (!width || !height) throw new Error('Image has no dimensions');
    // Keep a single bounded copy for every edit. Browser decoding applies EXIF orientation.
    const scale = Math.min(1, 2400 / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { canvas, width, height, name: file ? file.name || 'image' : '' };
  } finally {
    signal.removeEventListener('abort', cancel);
    if (file) URL.revokeObjectURL(url);
    cancel();
  }
}

// Checking document.fonts alone would also accept unknown names that fall back to a generic face.
export function isInstalled(font: string): boolean {
  const ctx = document.createElement('canvas').getContext('2d')!;
  const family = font.split(',')[0]!;
  const widths = ['serif', 'monospace', 'sans-serif'].map(fallback => {
    ctx.font = '32px ' + family + ', ' + fallback;
    return ctx.measureText('MimwAx.#123!').width;
  });
  return new Set(widths).size === 1;
}
