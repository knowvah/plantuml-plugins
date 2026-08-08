#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * Build the vendored stdlib asset archive (D3).
 *
 * AWS and tupadr3 — where the Azure sprites live — are remote-only upstream:
 * their eager modules were removed, `remoteStdlib` ships no default baseUrl,
 * and nothing is published, so there is no CDN to fetch from. The JetBrains
 * plugin therefore carries the raw `.puml` assets itself and renders those
 * diagrams with no network at all.
 *
 * One zip, not 7,700 loose files: a single hashable artifact that the JVM can
 * read entry-by-entry through java.util.zip.ZipFile.
 *
 * The zip is written **deterministically** — entries sorted, timestamps fixed,
 * one compression level — so an unchanged asset tree reproduces the same bytes
 * and the same hash. (Zlib's deflate output is stable for a given zlib version;
 * a Node major that ships a different zlib could shift the bytes. The `.sha256`
 * sidecar is regenerated in the same run, so that surfaces as a diff, never as
 * a build failure.)
 *
 * Usage:  pnpm run build:assets
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, '..', 'src', 'main', 'resources', 'plantuml');
const ZIP_PATH = join(OUT_DIR, 'stdlib-assets.zip');
const SHA_PATH = `${ZIP_PATH}.sha256`;

/**
 * The two asset trees, named by the `!include` root they serve:
 * `<awslib14/…>` and `<tupadr3/…>`. Entry names are the path below `assets/`,
 * which is exactly what an include path resolves to.
 */
const SOURCE_PACKAGES = ['stdlib-aws', 'stdlib-tupadr3'];

/**
 * Locate the sibling plantuml-ts `packages/` directory.
 *
 * `stdlib-aws` and `stdlib-tupadr3` are not dependencies of anything in this
 * repo — only their assets are wanted, once, at asset-build time. `stdlib`
 * *is* a dependency of core, and it is a `link:` into the same sibling
 * checkout, so following that symlink locates the others without adding two
 * multi-megabyte packages to the workspace.
 */
function packagesDir() {
  const override = process.env.PLANTUML_TS_PACKAGES;
  if (override) return override;
  const core = realpathSync(join(HERE, '..', 'node_modules', '@knowvah', 'plantuml-core'));
  const stdlib = realpathSync(join(core, 'node_modules', '@knowvah', 'plantuml-stdlib'));
  return dirname(stdlib);
}

/** Every `.puml` under `dir`, as `{ name, path }` with POSIX-style names. */
function collect(dir) {
  const found = [];
  const walk = (current) => {
    for (const item of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, item.name);
      if (item.isDirectory()) walk(path);
      else if (item.name.endsWith('.puml')) {
        found.push({ name: relative(dir, path).split(sep).join('/'), path });
      }
    }
  };
  walk(dir);
  return found;
}

// --- minimal deterministic zip writer ---------------------------------------
//
// Hand-rolled rather than pulled from npm: the whole point is byte-for-byte
// reproducibility, which means controlling every field a general-purpose
// archiver fills in from the clock and the filesystem.

/** 1980-01-01 00:00:00 — the zero of the DOS timestamp format. */
const DOS_TIME = 0;
const DOS_DATE = 0x0021;
const VERSION = 20;
const METHOD_DEFLATE = 8;

function localHeader(entry) {
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(VERSION, 4);
  header.writeUInt16LE(METHOD_DEFLATE, 8);
  header.writeUInt16LE(DOS_TIME, 10);
  header.writeUInt16LE(DOS_DATE, 12);
  header.writeUInt32LE(entry.crc, 14);
  header.writeUInt32LE(entry.compressed.length, 18);
  header.writeUInt32LE(entry.size, 22);
  header.writeUInt16LE(entry.nameBytes.length, 26);
  return header;
}

function centralHeader(entry) {
  const header = Buffer.alloc(46);
  header.writeUInt32LE(0x02014b50, 0);
  header.writeUInt16LE(VERSION, 4);
  header.writeUInt16LE(VERSION, 6);
  header.writeUInt16LE(METHOD_DEFLATE, 10);
  header.writeUInt16LE(DOS_TIME, 12);
  header.writeUInt16LE(DOS_DATE, 14);
  header.writeUInt32LE(entry.crc, 16);
  header.writeUInt32LE(entry.compressed.length, 20);
  header.writeUInt32LE(entry.size, 24);
  header.writeUInt16LE(entry.nameBytes.length, 28);
  header.writeUInt32LE(entry.offset, 42);
  return header;
}

function endOfCentralDirectory(count, size, offset) {
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(count, 8);
  end.writeUInt16LE(count, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  return end;
}

/** Deflate one file into the fields both headers need. */
function prepare(file, offset) {
  const contents = readFileSync(file.path);
  return {
    nameBytes: Buffer.from(file.name, 'utf8'),
    crc: crc32(contents) >>> 0,
    size: contents.length,
    compressed: deflateRawSync(contents, { level: 9 }),
    offset,
  };
}

function buildZip(files) {
  const body = [];
  const central = [];
  let offset = 0;
  for (const file of files) {
    const entry = prepare(file, offset);
    const header = localHeader(entry);
    body.push(header, entry.nameBytes, entry.compressed);
    central.push(centralHeader(entry), entry.nameBytes);
    offset += header.length + entry.nameBytes.length + entry.compressed.length;
  }
  const directory = Buffer.concat(central);
  return Buffer.concat([
    ...body,
    directory,
    endOfCentralDirectory(files.length, directory.length, offset),
  ]);
}

// --- main --------------------------------------------------------------------

const root = packagesDir();
const files = SOURCE_PACKAGES.flatMap((pkg) => collect(join(root, pkg, 'assets')));
// Sorted by name so entry order depends on the content, not on readdir order,
// which varies by filesystem.
files.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

const zip = buildZip(files);
const digest = createHash('sha256').update(zip).digest('hex');

writeFileSync(ZIP_PATH, zip);
writeFileSync(SHA_PATH, `${digest}  stdlib-assets.zip\n`);

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
console.log(`stdlib-assets.zip — ${files.length} entries, ${mb(zip.length)}`);
console.log(`sha256 ${digest}`);
