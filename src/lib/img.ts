// Smaller copies of large photos (made once with Pillow, listed in
// src/data/image-variants.json) so phones and small gallery tiles don't
// download the full 1400px image. Photos with no smaller copy are unchanged.
import variants from '../data/image-variants.json';

const map = variants as Record<string, { w: number; small: string }>;

export function srcsetFor(src?: string): string | undefined {
  const v = src ? map[src] : undefined;
  return v ? `${v.small} 640w, ${src} ${v.w}w` : undefined;
}
