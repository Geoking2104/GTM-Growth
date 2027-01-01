/**
 * Deterministic, dependency-free ZIP packager for the GPL-2.0-or-later
 * WordPress plugin located under integrations/wordpress/gtm-growth/.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

export const WORDPRESS_PLUGIN_VERSION = "1.0.0";
export const WORDPRESS_PLUGIN_SLUG = "gtm-growth";
export const WORDPRESS_PLUGIN_FILENAME = `gtm-growth-wordpress-${WORDPRESS_PLUGIN_VERSION}.zip`;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function collectFiles(rootDir: string, relDir = ""): string[] {
  const fullDir = relDir ? path.join(rootDir, relDir) : rootDir;
  const entries = fs.readdirSync(fullDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  const out: string[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...collectFiles(rootDir, rel));
    else if (entry.isFile()) out.push(rel);
  }
  return out;
}

export function defaultWordPressPluginDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, "..", "..", "integrations", "wordpress", WORDPRESS_PLUGIN_SLUG),
    path.resolve(process.cwd(), "integrations", "wordpress", WORDPRESS_PLUGIN_SLUG),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, "gtm-growth.php"))) return candidate;
  }
  return candidates[0];
}

export interface WordPressPluginArchive {
  filename: string;
  version: string;
  sha256: string;
  bytes: number;
  files: string[];
  buffer: Buffer;
}

/**
 * Build a reproducible ZIP archive of the WordPress plugin.
 * Fixed DOS timestamp (1980-01-01 00:00:00) and sorted paths guarantee identical SHA-256 across runs.
 */
export function buildWordPressPluginZip(sourceDir = defaultWordPressPluginDir()): WordPressPluginArchive {
  if (!fs.existsSync(path.join(sourceDir, "gtm-growth.php"))) {
    throw new Error("WORDPRESS_PLUGIN_SOURCE_MISSING");
  }
  const relFiles = collectFiles(sourceDir);
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  const archivePaths: string[] = [];
  let offset = 0;

  // Fixed DOS time (00:00:00) & date (1980-01-01) for reproducible builds.
  const dosTime = 0x0000;
  const dosDate = 0x0021;

  for (const rel of relFiles) {
    const posixName = `${WORDPRESS_PLUGIN_SLUG}/${rel.split(path.sep).join("/")}`;
    archivePaths.push(posixName);
    const nameBuf = Buffer.from(posixName, "utf8");
    const raw = fs.readFileSync(path.join(sourceDir, rel));
    const compressed = zlib.deflateRawSync(raw, { level: 9 });
    const checksum = crc32(raw);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // Local file header signature
    localHeader.writeUInt16LE(20, 4); // Version needed (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(8, 8); // Compression method: DEFLATE
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // Extra field length

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // Central directory signature
    centralHeader.writeUInt16LE(0x0314, 4); // Version made by: Unix, 2.0
    centralHeader.writeUInt16LE(20, 6); // Version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(8, 10); // DEFLATE
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // Extra length
    centralHeader.writeUInt16LE(0, 32); // Comment length
    centralHeader.writeUInt16LE(0, 34); // Disk number start
    centralHeader.writeUInt16LE(0, 36); // Internal attrs
    centralHeader.writeUInt32LE((0o100644 << 16) >>> 0, 38); // External attrs (rw-r--r--)
    centralHeader.writeUInt32LE(offset, 42); // Local header offset

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // End of central directory signature
  eocd.writeUInt16LE(0, 4); // Disk number
  eocd.writeUInt16LE(0, 6); // Start disk
  eocd.writeUInt16LE(archivePaths.length, 8);
  eocd.writeUInt16LE(archivePaths.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // Comment length

  const buffer = Buffer.concat([...localParts, centralBuf, eocd]);
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  return {
    filename: WORDPRESS_PLUGIN_FILENAME,
    version: WORDPRESS_PLUGIN_VERSION,
    sha256,
    bytes: buffer.length,
    files: archivePaths,
    buffer,
  };
}
