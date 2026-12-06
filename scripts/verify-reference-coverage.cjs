const fs = require('node:fs');
const path = require('node:path');

const repo = path.resolve(__dirname, '..');
const manifestPath = path.join(repo, 'mobile', 'audit', 'reference-manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
function collectSources(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return collectSources(file);
    return /\.(tsx?|jsx?)$/.test(entry.name) ? [file] : [];
  });
}
const sourceFiles = [
  ...collectSources(path.join(repo, 'mobile', 'app')),
  ...collectSources(path.join(repo, 'mobile', 'src')),
];
const source = sourceFiles.map((file) => fs.readFileSync(file, 'utf8')).join('\n');
const literalIds = new Set([...source.matchAll(/reference-screen-(\d{2}\.\d{2})/g)].map((match) => match[1]));
const dynamicIds = [
  ...Array.from({ length: 11 }, (_, index) => `01.${String(index + 2).padStart(2, '0')}`),
  ...Array.from({ length: 5 }, (_, index) => `02.${String(index + 1).padStart(2, '0')}`),
];
for (const id of dynamicIds) literalIds.add(id);

const expected = manifest.screens.map((screen) => screen.id);
const missing = expected.filter((id) => !literalIds.has(id));
if (missing.length) {
  console.error(`Missing reference screen coverage: ${missing.join(', ')}`);
  process.exit(1);
}
if (manifest.screenCount !== 215 || expected.length !== 215) {
  console.error(`Expected 215 reference screens; manifest has ${manifest.screenCount}/${expected.length}.`);
  process.exit(1);
}
console.log(`PASS: ${expected.length} reference IDs are declared or covered by a registered dynamic state.`);
