import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { config } from '../config';

// Keys are server-generated (uuid + ext), never user input, so no path traversal.
export async function storeFile(key: string, buf: Buffer) {
  await mkdir(config.STORAGE_DIR, { recursive: true });
  await writeFile(join(config.STORAGE_DIR, key), buf, { flag: 'wx', mode: 0o600 }); // wx: originals are never overwritten
}

export function readStoredFile(key: string) {
  return readFile(join(config.STORAGE_DIR, key));
}

/** Account deletion only (PRD §8.5); originals are otherwise never removed. */
export function deleteStoredFile(key: string) {
  return unlink(join(config.STORAGE_DIR, key));
}
