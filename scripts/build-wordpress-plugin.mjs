#!/usr/bin/env node
/**
 * Build a reproducible WordPress plugin ZIP archive into dist/gtm-growth-wordpress-1.0.0.zip.
 * Usage: node --import tsx scripts/build-wordpress-plugin.mjs [--out <path>]
 */
import fs from "node:fs";
import path from "node:path";
import { buildWordPressPluginZip } from "../src/integrations/wordpress-zip.ts";

const args = process.argv.slice(2);
const outIndex = args.indexOf("--out");
const archive = buildWordPressPluginZip();
const outPath = outIndex >= 0 && args[outIndex + 1]
  ? path.resolve(args[outIndex + 1])
  : path.resolve("dist", archive.filename);

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, archive.buffer);
console.log(JSON.stringify({
  filename: archive.filename,
  outPath,
  version: archive.version,
  bytes: archive.bytes,
  files: archive.files.length,
  sha256: archive.sha256,
}, null, 2));
