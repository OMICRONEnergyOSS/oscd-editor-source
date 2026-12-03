#!/usr/bin/env node
// Flattens multi-file IEC SCL schemas (SCL.xsd + xs:include) into one
// self-contained file each, as the schema engine loads a single in-memory
// schema. Every `SCL<prefix>/SCL.xsd` under the source folder (the CoMPAS
// layout, e.g. `SCL2007B4/`) becomes `<prefix>/SCL.xsd` under the target, the
// well-known name the plugin looks up in `docs`.
//
// Usage: node scripts/flatten-xsd.mjs <sourceDir> [targetDir=demo/support]
//
// Assumes what the IEC SCL schemas do: one target namespace, xs:include only
// (no xs:import/xs:redefine), and compatible namespace declarations per file.
// IEC content is copied verbatim, copyright annotations included. The only
// rewrite: a file's finalDefault/blockDefault is moved onto that file's own
// top-level definitions, because a default on the merged root would also
// apply to definitions from files that never declared it.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import process from 'node:process';

const INCLUDE = /<xs:include\s+schemaLocation="([^"]+)"\s*\/>/g;
const SCHEMA_DEFAULTS = [
  ['finalDefault', 'final'],
  ['blockDefault', 'block'],
];

function readSchema(path) {
  const text = readFileSync(path, 'utf8').replace(/^\uFEFF?\s*<\?xml[^>]*\?>/, '');
  const open = /<xs:schema\b[^>]*>/.exec(text);
  const close = text.lastIndexOf('</xs:schema>');
  if (open === null || close < 0) {
    throw new Error(`${path}: no <xs:schema> root`);
  }
  if (/<xs:(import|redefine)\b/.test(text)) {
    throw new Error(`${path}: xs:import/xs:redefine is not supported`);
  }
  return {
    header: open[0],
    body: text.slice(open.index + open[0].length, close),
  };
}

function applyOwnDefaults(header, body) {
  return SCHEMA_DEFAULTS.reduce((result, [schemaAttr, attr]) => {
    const value = new RegExp(`\\s${schemaAttr}="([^"]*)"`).exec(header)?.[1];
    if (value === undefined) {
      return result;
    }
    // Top-level definitions only: the IEC files indent them with one tab.
    const topLevel = new RegExp(
      `(\\n\\t<xs:(?:element|complexType|simpleType)\\b)(?![^>]*\\s${attr}=)`,
      'g',
    );
    return result.replace(topLevel, `$1 ${attr}="${value}"`);
  }, body);
}

function flattenXsd(rootPath) {
  const dir = dirname(rootPath);
  const seen = new Set();
  const parts = [];

  const visit = name => {
    if (seen.has(name)) {
      return;
    }
    seen.add(name);
    const { header, body } = readSchema(join(dir, name));
    for (const [, included] of body.matchAll(INCLUDE)) {
      visit(included);
    }
    const own = applyOwnDefaults(header, body.replace(/\s*<xs:include\s[^>]*\/>/g, ''));
    parts.push(`\n\t<!-- ===== ${name} ===== -->${own}`);
  };

  const rootHeader = readSchema(rootPath).header.replace(
    /\s(finalDefault|blockDefault)="[^"]*"/g,
    '',
  );
  visit(basename(rootPath));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!-- Flattened from ${basename(dir)}/${basename(rootPath)} by scripts/flatten-xsd.mjs; IEC content unchanged. -->\n${rootHeader}${parts.join('')}\n</xs:schema>\n`;
}

const [sourceDir, targetDir = 'demo/support'] = process.argv.slice(2);
if (!sourceDir) {
  console.error('Usage: node scripts/flatten-xsd.mjs <sourceDir> [targetDir=demo/support]');
  process.exit(1);
}
const folders = readdirSync(sourceDir, { withFileTypes: true }).filter(
  entry =>
    entry.isDirectory() &&
    /^SCL.+$/.test(entry.name) &&
    existsSync(join(sourceDir, entry.name, 'SCL.xsd')),
);
if (folders.length === 0) {
  console.error(`No SCL<prefix>/SCL.xsd folders in ${sourceDir}`);
  process.exit(1);
}
for (const { name } of folders) {
  const source = join(sourceDir, name, 'SCL.xsd');
  const target = join(targetDir, name.slice('SCL'.length), 'SCL.xsd');
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, flattenXsd(source));
  console.log(`${source} -> ${target}`);
}
