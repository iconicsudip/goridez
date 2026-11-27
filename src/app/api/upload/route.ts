import { NextResponse } from 'next/server';
import path from 'path';
import { compressImage } from '@/lib/compressImage';
import { compressVideo, MAX_VIDEO_UPLOAD_BYTES } from '@/lib/compressVideo';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';
// Video transcoding can take a while; allow it where the host honours this.
export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
    }

    const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(file.name);
    if (isVideo && file.size > MAX_VIDEO_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: `Video is too large (${Math.round(file.size / 1048576)} MB). Please upload a file under ${Math.round(MAX_VIDEO_UPLOAD_BYTES / 1048576)} MB.` },
        { status: 413 }
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;

    let buffer: Buffer;
    let contentType: string;
    let ext: string;
    let compressed = false;

    if (isVideo) {
      const v = await compressVideo(bytes, file.name);
      buffer = v.buffer;
      contentType = v.contentType;
      ext = v.ext;
      compressed = v.compressed;
    } else {
      const img = await compressImage(bytes, file.type);
      buffer = img.buffer;
      contentType = img.contentType;
      ext = contentType === 'image/webp'
        ? '.webp'
        : contentType === 'image/jpeg'
          ? '.jpg'
          : (path.extname(file.name) || '.webp');
    }

    const filename = `${uniqueSuffix}${ext}`;

    // Save directly to PostgreSQL database
    await prisma.uploadedFile.create({
      data: {
        filename,
        mimeType: contentType,
        data: new Uint8Array(buffer),
        size: buffer.length,
      },
    });

    const fileUrl = `/api/uploads/${filename}`;
    console.log(`File uploaded to database: ${fileUrl} (${file.size} -> ${buffer.length} bytes${isVideo ? (compressed ? ', video compressed' : ', video stored as-is') : ''})`);

    return NextResponse.json({
      url: fileUrl,
      success: true,
      originalSize: file.size,
      size: buffer.length,
      compressed,
    });
  } catch (error) {
    console.error('Upload Error:', error);
    return NextResponse.json({ error: 'Failed to upload file to database' }, { status: 500 });
  }
}
