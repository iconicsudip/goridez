import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { removeWhiteBackground } from '@/lib/removeWhiteBg';

export const dynamic = 'force-dynamic';

// Files live in a Postgres bytea column. For byte-range requests (video playback/seeking) we ask the
// database for just the requested slice instead of loading the whole blob on every request.
const MAX_RANGE_CHUNK = 1024 * 1024; // 1 MB per partial response; browsers keep requesting the next chunk

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string[] }> }
) {
  try {
    const { slug } = await params;
    if (!slug || slug.length === 0) {
      return new NextResponse('Bad request', { status: 400 });
    }

    const fullPath = slug.join('/');
    const baseName = slug[slug.length - 1];

    const where = {
      OR: [
        { filename: fullPath },
        { filename: `uploads/${baseName}` },
        { filename: baseName },
        { id: baseName },
        { filename: { endsWith: baseName } },
      ],
    };

    const rangeHeader = request.headers.get('range');
    const m = rangeHeader ? /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim()) : null;

    const baseHeaders = (contentType: string) => ({
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=31536000, immutable',
    });

    // ── Range request: metadata first (no blob), then fetch only the slice ──
    if (m) {
      const meta = await prisma.uploadedFile.findFirst({
        where,
        select: { id: true, mimeType: true, size: true },
      });
      if (!meta) return new NextResponse('File not found', { status: 404 });

      const total = meta.size;
      const contentType = meta.mimeType || 'application/octet-stream';

      let start = m[1] === '' ? NaN : parseInt(m[1], 10);
      let end = m[2] === '' ? NaN : parseInt(m[2], 10);
      if (Number.isNaN(start)) {
        // suffix range: last N bytes
        start = Math.max(0, total - (Number.isNaN(end) ? 0 : end));
        end = total - 1;
      } else if (Number.isNaN(end) || end >= total) {
        end = total - 1;
      }
      if (start > end || start >= total) {
        return new NextResponse(null, {
          status: 416,
          headers: { ...baseHeaders(contentType), 'Content-Range': `bytes */${total}` },
        });
      }
      // cap partial responses so the first bytes arrive quickly; the browser asks for the rest
      end = Math.min(end, start + MAX_RANGE_CHUNK - 1);
      const length = end - start + 1;

      const rows = await prisma.$queryRaw<{ chunk: Uint8Array }[]>`
        SELECT substring("data" from ${start + 1}::int for ${length}::int) AS chunk
        FROM "UploadedFile" WHERE id = ${meta.id}`;
      const chunk = rows[0]?.chunk ? Buffer.from(rows[0].chunk) : null;
      if (!chunk) return new NextResponse('File not found', { status: 404 });

      return new NextResponse(chunk, {
        status: 206,
        headers: {
          ...baseHeaders(contentType),
          'Content-Range': `bytes ${start}-${start + chunk.length - 1}/${total}`,
          'Content-Length': String(chunk.length),
        },
      });
    }

    // ── Normal request: whole file (images etc. are small) ──
    const file = await prisma.uploadedFile.findFirst({ where });
    if (!file || !file.data) {
      return new NextResponse('File not found', { status: 404 });
    }

    const data = Buffer.from(file.data);
    const wantsCutout = new URL(request.url).searchParams.get('cutout') === '1';
    const isImage = (file.mimeType || '').startsWith('image/') && file.mimeType !== 'image/svg+xml';

    if (wantsCutout && isImage) {
      try {
        const cutout = await removeWhiteBackground(data, `db:${file.id}`);
        return new NextResponse(new Uint8Array(cutout), {
          status: 200,
          headers: {
            ...baseHeaders('image/webp'),
            'Content-Length': String(cutout.length),
          },
        });
      } catch (cutoutErr) {
        console.error('Cutout processing failed, serving original image:', cutoutErr);
      }
    }

    return new NextResponse(data, {
      status: 200,
      headers: { ...baseHeaders(file.mimeType || 'image/webp'), 'Content-Length': String(data.length) },
    });
  } catch (error) {
    console.error('Error serving uploaded file from DB:', error);
    return new NextResponse('Internal server error', { status: 500 });
  }
}
