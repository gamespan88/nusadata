// NusaData — Indonesia in Numbers: delivery program for the make.fun bounty
// "Make the best national statistics site" (best-national-statistics-site-20261126-0539).
//
// The entry itself is a dependency-free static site under app/ (classic scripts,
// no build step, no network): 45 real World Bank indicators for Indonesia across
// 9 topics, hand-rolled SVG charts, a data explorer and an indicator comparator.
// This program is only the courier: it copies app/ and screenshots/ from beside
// itself into the output directory and writes the make.fun dossier for them with
// the vendored library. It never deletes the output directory itself (the grader
// mounts it); it only writes into it.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_PATH_MAX_BYTES, buildDossier, DossierError } from './vendor/makefun-frontend.ts';
import type { DossierCaps } from './vendor/makefun-frontend.ts';

/** The caps this bounty grades with; passing them all makes this program refuse exactly where the scorer would. */
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  app_max_files: 993,
  app_max_bytes: 16777216,
  app_path_max_bytes: APP_PATH_MAX_BYTES,
};

/** One directory entry, walked the same way the dossier library walks it. */
interface WalkedEntry {
  /** Path relative to the walked root, POSIX separators. */
  rel: string;
  bytes: number;
  isDirectory: boolean;
}

/** Every file and directory under dir, recursively, in path order. */
function walk(dir: string, prefix: string, out: WalkedEntry[]): void {
  const names = readdirSync(dir).sort();
  for (const name of names) {
    const full = join(dir, name);
    const rel = prefix === '' ? name : `${prefix}/${name}`;
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push({ rel, bytes: 0, isDirectory: true });
      walk(full, rel, out);
    } else {
      out.push({ rel, bytes: st.size, isDirectory: false });
    }
  }
}

const isPng = (bytes: Buffer): boolean =>
  bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
const isJpeg = (bytes: Buffer): boolean => bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8;

/**
 * Every reason the dossier for outDir would be refused, collected in one pass so a
 * failure reports all of them at once instead of only the first: the app tree past
 * its file, byte or path caps (or missing its page), and the screenshots past their
 * count or byte caps, empty, or holding a file that is neither PNG nor JPEG.
 */
function dossierRefusals(outDir: string, caps: DossierCaps): string[] {
  const refusals: string[] = [];

  const appDir = join(outDir, 'app');
  if (!existsSync(appDir)) {
    refusals.push('app/: no such directory (an app is a directory of static files, its index.html at its root)');
  } else {
    const entries: WalkedEntry[] = [];
    walk(appDir, '', entries);
    if (caps.app_max_files !== undefined && entries.length > caps.app_max_files) {
      refusals.push(`app/: holds ${entries.length} files and directories, more than the ${caps.app_max_files} allowed (app_max_files)`);
    }
    const totalBytes = entries.reduce((sum, e) => sum + e.bytes, 0);
    if (caps.app_max_bytes !== undefined && totalBytes > caps.app_max_bytes) {
      refusals.push(`app/: its files come to ${totalBytes} bytes, more than the ${caps.app_max_bytes} allowed (app_max_bytes)`);
    }
    const pathCap = caps.app_path_max_bytes ?? APP_PATH_MAX_BYTES;
    for (const e of entries) {
      const pathBytes = Buffer.byteLength(e.rel, 'utf8');
      if (pathBytes > pathCap) {
        refusals.push(`app/${e.rel}: a path of ${pathBytes} bytes, over the ${pathCap} allowed (app_path_max_bytes)`);
      }
    }
    if (!existsSync(join(appDir, 'index.html'))) {
      refusals.push('app/index.html: no such file (an app is a directory of static files, its index.html at its root)');
    }
  }

  const shotsDir = join(outDir, 'screenshots');
  const shotCaps = caps.screenshots;
  if (shotCaps !== undefined) {
    if (!existsSync(shotsDir)) {
      refusals.push('screenshots/: no such directory (an entry hands in at least one screenshot)');
    } else {
      const shots: WalkedEntry[] = [];
      walk(shotsDir, '', shots);
      const files = shots.filter((e) => !e.isDirectory);
      if (files.length === 0) {
        refusals.push('screenshots/: holds no image (an entry hands in at least one screenshot)');
      }
      if (files.length > shotCaps.max) {
        refusals.push(`screenshots/: holds ${files.length} images, more than the ${shotCaps.max} allowed (screenshots.max)`);
      }
      for (const f of files) {
        if (f.bytes > shotCaps.max_bytes) {
          refusals.push(`screenshots/${f.rel}: ${f.bytes} bytes, over the ${shotCaps.max_bytes} a screenshot may be (screenshots.max_bytes)`);
        }
        const head = readFileSync(join(shotsDir, f.rel));
        if (!isPng(head) && !isJpeg(head)) {
          refusals.push(`screenshots/${f.rel}: neither PNG nor JPEG (a screenshot is a PNG or JPEG capture of the running app)`);
        }
      }
    }
  }

  return refusals;
}

function main(): void {
  const here = dirname(fileURLToPath(import.meta.url));
  const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(out, { recursive: true });
  for (const name of ['app', 'screenshots']) {
    const src = join(here, name);
    if (existsSync(src)) cpSync(src, join(out, name), { recursive: true });
  }

  const refusals = dossierRefusals(out, CAPS);
  if (refusals.length > 0) {
    for (const r of refusals) console.error(`refused: ${r}`);
    process.exitCode = 1;
    return;
  }

  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, CAPS));
    console.log(`main.ts: app/ and screenshots/ copied to ${out}; dossier.json written`);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`refused: ${err.message}`);
      // The library stops at the first refusal; list any others our own pass can see.
      for (const r of dossierRefusals(out, CAPS)) {
        if (r !== err.message) console.error(`refused: ${r}`);
      }
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

main();
