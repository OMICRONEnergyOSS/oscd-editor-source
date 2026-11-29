// Regenerates src/validation/template/generated/nsd-assets.ts from a local
// checkout of scl-template-validator (not a dependency of this plugin).
//
// Usage: node scripts/generate-nsd-assets.mjs [path/to/scl-template-validator]
// The path may also come from SCL_TEMPLATE_VALIDATOR_DIR.
import { execFileSync } from 'node:child_process';
import process from 'node:process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const checkout = resolve(
  process.argv[2] ??
    process.env.SCL_TEMPLATE_VALIDATOR_DIR ??
    join(root, '..', '..', 'stee-re', 'scl-template-validator'),
);

const files = {
  nsd73: 'IEC_61850-7-3_2007B3.nsd',
  nsd74: 'IEC_61850-7-4_2007B3.nsd',
  nsd81: 'IEC_61850-8-1_2003A2.nsd',
};

const commit = execFileSync('git', ['-C', checkout, 'rev-parse', '--short', 'HEAD'])
  .toString()
  .trim();

let out =
  '// GENERATED FILE: bundled NSD files (IEC 61850-7-3 2007B3, 7-4 2007B3, 8-1 2003A2)\n' +
  `// Source: stee-re/scl-template-validator @ ${commit}. Regenerate with scripts/generate-nsd-assets.mjs, do not edit by hand.\n` +
  'export const nsdAssets = {\n';
for (const [key, file] of Object.entries(files)) {
  out += `  ${key}: ${JSON.stringify(readFileSync(join(checkout, 'nsd', file), 'utf8'))},\n`;
}
out += '} as const;\n';

writeFileSync(
  join(root, 'src/validation/template/generated/nsd-assets.ts'),
  out,
);
console.log(`Wrote nsd-assets.ts from ${checkout} @ ${commit}`);
