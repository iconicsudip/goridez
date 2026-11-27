import { NextResponse } from 'next/server';
import { removeWhiteBackground } from '@/lib/removeWhiteBg';

export const dynamic = 'force-dynamic';

function isAllowedExternalHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'images.unsplash.com' ||
    host.endsWith('.amazonaws.com') ||
    host.endsWith('.cloudfront.net')
  );
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawUrl = searchParams.get('url');
    if (!rawUrl) {
      return new NextResponse('Missing url parameter', { status: 400 });
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return new NextResponse('Invalid url', { status: 400 });
    }

    if (parsed.protocol !== 'https:' || !isAllowedExternalHost(parsed.hostname)) {
      return new NextResponse('Host not allowed', { status: 403 });
    }

    const upstream = await fetch(parsed.toString(), { next: { revalidate: 86400 } });
    if (!upstream.ok) {
      return new NextResponse('Upstream image unavailable', { status: upstream.status });
    }

    const input = Buffer.from(await upstream.arrayBuffer());
    const output = await removeWhiteBackground(input, `ext:${parsed.toString()}`);

    return new NextResponse(new Uint8Array(output), {
      status: 200,
      headers: {
        'Content-Type': 'image/webp',
        'Content-Length': String(output.length),
        'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
      },
    });
  } catch (error) {
    console.error('Error generating car cutout:', error);
    return new NextResponse('Internal server error', { status: 500 });
  }
}
