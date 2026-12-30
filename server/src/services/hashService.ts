import crypto from 'node:crypto';
import fs from 'node:fs';

const SAMPLE_BYTES = 65536;
const DOUBLE_SAMPLE_BYTES = SAMPLE_BYTES * 2;

/**
 * Computes a fast partial SHA-256 hash from the file size, the first 64KB,
 * and the last 64KB. Files smaller than 128KB are hashed in full.
 */
export async function computeFileHash(filePath: string): Promise<string> {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const stats = await handle.stat();
    const size = stats.size;
    const hash = crypto.createHash('sha256');
    const sizeMarker = Buffer.alloc(8);
    sizeMarker.writeBigUInt64LE(BigInt(size));
    hash.update(sizeMarker);

    if (size <= DOUBLE_SAMPLE_BYTES) {
      const buffer = Buffer.alloc(size);
      if (size > 0) {
        await handle.read(buffer, 0, size, 0);
      }
      hash.update(buffer);
    } else {
      const first = Buffer.alloc(SAMPLE_BYTES);
      const last = Buffer.alloc(SAMPLE_BYTES);
      await handle.read(first, 0, SAMPLE_BYTES, 0);
      await handle.read(last, 0, SAMPLE_BYTES, size - SAMPLE_BYTES);
      hash.update(first);
      hash.update(last);
    }

    return hash.digest('hex');
  } finally {
    await handle.close();
  }
}
