/**
 * Converts a vehicle image URL into a transparent-background cutout URL
 * suitable for dark luxury card stages.
 *
 * - `/api/uploads/...` -> appends `?cutout=1` (processed directly from DB by sharp)
 * - Allowed external HTTPS URLs -> routed via `/api/car-cutout?url=...`
 */
export function toCutoutUrl(src?: string | null): string {
  if (!src || typeof src !== 'string') return '';
  if (src.includes('cutout=1') || src.startsWith('/api/car-cutout')) return src;

  if (src.startsWith('/api/uploads/')) {
    return src.includes('?') ? `${src}&cutout=1` : `${src}?cutout=1`;
  }

  if (src.startsWith('https://')) {
    return `/api/car-cutout?url=${encodeURIComponent(src)}`;
  }

  return src;
}
