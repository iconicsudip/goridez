import { spawn } from 'child_process';
import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';

// Web-friendly target: H.264 + AAC in an MP4 with the index at the front (plays while downloading).
export const MAX_VIDEO_DIMENSION = 1280; // long edge, px
export const MAX_VIDEO_UPLOAD_BYTES = 300 * 1024 * 1024; // refuse anything above this before processing
const TRANSCODE_TIMEOUT_MS = 85_000; // stay under typical 100s HTTP gateway limits

function ffmpegPath(): string | null {
  try {
    // required lazily so a missing optional binary never breaks the whole route
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const p = require('ffmpeg-static') as string | null;
    return p || null;
  } catch {
    return null;
  }
}

export interface CompressedVideo {
  buffer: Buffer;
  contentType: string;
  ext: string;
  originalSize: number;
  compressed: boolean;
}

/**
 * Compresses a video for the web. Returns the original untouched (compressed: false) if ffmpeg is
 * unavailable, fails, times out, or would not make the file smaller.
 */
export async function compressVideo(input: Buffer, originalName = 'video'): Promise<CompressedVideo> {
  const originalExt = path.extname(originalName).toLowerCase() || '.mp4';
  const asIs: CompressedVideo = {
    buffer: input,
    contentType: originalExt === '.webm' ? 'video/webm' : originalExt === '.mov' ? 'video/quicktime' : 'video/mp4',
    ext: originalExt,
    originalSize: input.length,
    compressed: false,
  };

  const bin = ffmpegPath();
  if (!bin) {
    console.warn('compressVideo: ffmpeg binary not available, storing original');
    return asIs;
  }

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vid-'));
  const inFile = path.join(dir, `in${originalExt}`);
  const outFile = path.join(dir, 'out.mp4');

  try {
    await fs.writeFile(inFile, input);

    const scale =
      `scale='if(gt(iw,ih),min(${MAX_VIDEO_DIMENSION},iw),-2)':'if(gt(iw,ih),-2,min(${MAX_VIDEO_DIMENSION},ih))'`;
    const args = [
      '-y', '-i', inFile,
      '-vf', scale,
      '-fpsmax', '30',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28',
      '-maxrate', '2500k', '-bufsize', '5000k',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '96k', '-ac', '2',
      '-movflags', '+faststart',
      '-threads', '2',
      outFile,
    ];

    await new Promise<void>((resolve, reject) => {
      const proc = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
      let stderr = '';
      proc.stderr.on('data', (d) => { stderr = (stderr + d.toString()).slice(-2000); });
      const timer = setTimeout(() => { proc.kill('SIGKILL'); reject(new Error('ffmpeg timed out')); }, TRANSCODE_TIMEOUT_MS);
      proc.on('error', (e) => { clearTimeout(timer); reject(e); });
      proc.on('close', (code) => {
        clearTimeout(timer);
        code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}: ${stderr.split('\n').slice(-4).join(' | ')}`));
      });
    });

    const out = await fs.readFile(outFile);
    if (out.length === 0 || out.length >= input.length) {
      return asIs; // not smaller: keep the original
    }
    return { buffer: out, contentType: 'video/mp4', ext: '.mp4', originalSize: input.length, compressed: true };
  } catch (err) {
    console.error('compressVideo failed, storing original:', err);
    return asIs;
  } finally {
    fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
