import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Skoolpath Android app download. Runs at build time only.
 *
 * The download section stays off the site until src/data/skoolpath.json has
 * "download.show": true. Once it is on, the build stops with a clear message
 * if the file is missing, is not an APK, or is too big, so a dead download
 * button can never go live.
 *
 * Two places the APK can live:
 *   - up to 25 MiB: public/downloads/, with src "/downloads/<file>.apk"
 *   - bigger: a GitHub Release on this repo, with src set to its https link.
 *     The repo must be public, and size and sha256 must be typed in the JSON.
 */
export interface ApkSettings { show: boolean; src: string; version: string; minAndroid: string; size: string; sha256: string }
export interface Apk { href: string; version: string; minAndroid: string; size: string; sha256: string }

const LIMIT = 25 * 1024 * 1024; // Cloudflare Workers static assets, per file

export function getApk(d: ApkSettings): Apk | null {
  if (!d.show) return null;
  const fail = (msg: string): never => { throw new Error(`Skoolpath download: ${msg} (src/data/skoolpath.json, "download")`); };
  if (!d.version || !d.minAndroid) fail('fill in "version" and "minAndroid" first');
  const base = { href: d.src, version: d.version, minAndroid: d.minAndroid };

  if (d.src.startsWith('https://')) {
    if (!d.size || !d.sha256) fail('"size" and "sha256" are needed when the APK is hosted elsewhere');
    return { ...base, size: d.size, sha256: d.sha256 };
  }

  if (!/^\/downloads\/[\w.-]+\.apk$/.test(d.src)) fail('"src" must look like /downloads/skoolpath-1.0.0.apk');
  const path = join(process.cwd(), 'public', d.src);
  if (!existsSync(path)) fail(`no file at public${d.src}`);
  const file = readFileSync(path);
  if (file.length > LIMIT) fail('the APK is over 25 MiB, which Cloudflare refuses. Use a GitHub Release link instead');
  if (file.subarray(0, 2).toString('latin1') !== 'PK') fail('that file is not an APK');
  return {
    ...base,
    size: `${(file.length / 1e6).toFixed(1)} MB`,
    sha256: createHash('sha256').update(file).digest('hex'),
  };
}
