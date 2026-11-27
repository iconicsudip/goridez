import sharp from 'sharp';

/**
 * Removes solid/near-white studio backgrounds from vehicle photos using
 * 4-connected border flood-fill + white-matte edge decontamination so cars
 * (including white cars) blend cleanly onto dark surfaces with zero white box
 * and zero jagged white halo.
 *
 * Outdoor / non-white-background photos and images that already have transparent
 * borders are returned untouched (optimized WebP).
 */

const CACHE_MAX = 60;
const cutoutCache = new Map<string, Buffer>();

function getCached(key: string): Buffer | undefined {
  const hit = cutoutCache.get(key);
  if (!hit) return undefined;
  // refresh LRU recency
  cutoutCache.delete(key);
  cutoutCache.set(key, hit);
  return hit;
}

function setCached(key: string, value: Buffer) {
  if (cutoutCache.size >= CACHE_MAX) {
    const oldest = cutoutCache.keys().next().value;
    if (oldest !== undefined) cutoutCache.delete(oldest);
  }
  cutoutCache.set(key, value);
}

function isNearWhite(r: number, g: number, b: number, a: number, threshold = 236, maxChroma = 16): boolean {
  if (a < 16) return true;
  if (r < threshold || g < threshold || b < threshold) return false;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max - min <= maxChroma;
}

export async function removeWhiteBackground(input: Buffer, cacheKey?: string): Promise<Buffer> {
  if (cacheKey) {
    const cached = getCached(cacheKey);
    if (cached) return cached;
  }

  const { data, info } = await sharp(input)
    .ensureAlpha()
    .resize({ width: 900, height: 900, fit: 'inside', withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height } = info;
  const total = width * height;
  const px = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);

  // Check border pixels: if already transparent or NOT predominantly white, skip flood-fill
  let borderCount = 0;
  let borderTransparent = 0;
  let borderWhite = 0;

  const inspectBorder = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    const r = px[idx];
    const g = px[idx + 1];
    const b = px[idx + 2];
    const a = px[idx + 3];
    borderCount++;
    if (a < 200) {
      borderTransparent++;
    } else if (isNearWhite(r, g, b, a, 238, 16)) {
      borderWhite++;
    }
  };

  for (let x = 0; x < width; x++) {
    inspectBorder(x, 0);
    inspectBorder(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    inspectBorder(0, y);
    inspectBorder(width - 1, y);
  }

  // Already has transparent background OR is an outdoor/colored scene -> return as WebP directly
  if (borderTransparent > borderCount * 0.5 || borderWhite < borderCount * 0.45) {
    const passThrough = await sharp(px, { raw: { width, height, channels: 4 } })
      .webp({ quality: 90, alphaQuality: 95 })
      .toBuffer();
    if (cacheKey) setCached(cacheKey, passThrough);
    return passThrough;
  }

  // 4-connected BFS flood-fill starting from all near-white border pixels
  const bg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const trySeed = (x: number, y: number) => {
    const p = y * width + x;
    if (bg[p]) return;
    const idx = p * 4;
    if (isNearWhite(px[idx], px[idx + 1], px[idx + 2], px[idx + 3], 238, 16)) {
      bg[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < width; x++) {
    trySeed(x, 0);
    trySeed(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    trySeed(0, y);
    trySeed(width - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % width;
    const y = (p - x) / width;

    // 4-neighbor expansion keeps thin anti-aliased outlines on white cars intact
    if (x > 0) {
      const np = p - 1;
      if (!bg[np]) {
        const idx = np * 4;
        if (isNearWhite(px[idx], px[idx + 1], px[idx + 2], px[idx + 3], 236, 16)) {
          bg[np] = 1;
          queue[tail++] = np;
        }
      }
    }
    if (x + 1 < width) {
      const np = p + 1;
      if (!bg[np]) {
        const idx = np * 4;
        if (isNearWhite(px[idx], px[idx + 1], px[idx + 2], px[idx + 3], 236, 16)) {
          bg[np] = 1;
          queue[tail++] = np;
        }
      }
    }
    if (y > 0) {
      const np = p - width;
      if (!bg[np]) {
        const idx = np * 4;
        if (isNearWhite(px[idx], px[idx + 1], px[idx + 2], px[idx + 3], 236, 16)) {
          bg[np] = 1;
          queue[tail++] = np;
        }
      }
    }
    if (y + 1 < height) {
      const np = p + width;
      if (!bg[np]) {
        const idx = np * 4;
        if (isNearWhite(px[idx], px[idx + 1], px[idx + 2], px[idx + 3], 236, 16)) {
          bg[np] = 1;
          queue[tail++] = np;
        }
      }
    }
  }

  // Zero alpha on background pixels
  for (let p = 0; p < total; p++) {
    if (bg[p]) {
      px[p * 4 + 3] = 0;
    }
  }

  // Pass 1 & 2: De-fringe silhouette pixels touching the removed white background
  // Removes the light-grey matte halo around dark tires/trim when rendered on dark cards.
  const ring1 = new Uint8Array(total);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      if (bg[p]) continue;
      if (bg[p - 1] || bg[p + 1] || bg[p - width] || bg[p + width]) {
        ring1[p] = 1;
        const idx = p * 4;
        const r = px[idx];
        const g = px[idx + 1];
        const b = px[idx + 2];
        const lum = (r + g + b) / 3;
        const chroma = Math.max(r, g, b) - Math.min(r, g, b);

        if (lum >= 185 && chroma <= 22) {
          // Soft alpha ramp + un-matte white background bleed
          const alphaFrac = Math.min(1, Math.max(0.04, (246 - lum) / (246 - 175)));
          const unmatte = (c: number) =>
            Math.min(255, Math.max(0, Math.round((c - (1 - alphaFrac) * 255) / alphaFrac)));
          px[idx] = unmatte(r);
          px[idx + 1] = unmatte(g);
          px[idx + 2] = unmatte(b);
          px[idx + 3] = Math.round(px[idx + 3] * alphaFrac);
        }
      }
    }
  }

  // Subtle 2nd-ring JPEG anti-halo softening for very bright edge pixels
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      if (bg[p] || ring1[p]) continue;
      if (ring1[p - 1] || ring1[p + 1] || ring1[p - width] || ring1[p + width]) {
        const idx = p * 4;
        const r = px[idx];
        const g = px[idx + 1];
        const b = px[idx + 2];
        const lum = (r + g + b) / 3;
        const chroma = Math.max(r, g, b) - Math.min(r, g, b);
        if (lum >= 228 && chroma <= 14) {
          const alphaFrac = Math.min(1, Math.max(0.35, (250 - lum) / (250 - 210)));
          px[idx + 3] = Math.round(px[idx + 3] * alphaFrac);
        }
      }
    }
  }

  const output = await sharp(px, { raw: { width, height, channels: 4 } })
    .webp({ quality: 90, alphaQuality: 95 })
    .toBuffer();

  if (cacheKey) setCached(cacheKey, output);
  return output;
}
