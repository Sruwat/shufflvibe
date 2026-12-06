const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..');
const screensDir = path.join(
  repoRoot,
  'shuffl-docs',
  'shuffl-spec-main',
  'Full Flow Understanding',
  'Screens',
);
const outputDir = path.join(repoRoot, 'mobile', 'audit');
const outputFile = path.join(outputDir, 'reference-manifest.json');
const declaredWiredReferenceIds = new Set([
  '01.01',
  '01.02',
  '01.03',
  '01.04',
  '01.05',
  '01.06',
  '01.07',
  '01.08',
  '01.09',
  '01.10',
  '01.11',
  '01.12',
  '01.13',
  '02.01',
  '02.02',
  '02.03',
  '02.04',
  '02.05',
  '03.01',
  '03.02',
  '04.01',
  '04.02',
  '04.03',
  '04.04',
  '04.05',
  '04.06',
  '05.01',
  '05.03',
  '06.01',
  '06.04',
  '07.01',
  '07.03',
  '07.04',
  '07.05',
  '08.01',
  '08.02',
  '08.03',
  '09.01',
  '09.02',
  '09.03',
  '09.04',
  '09.05',
  '09.06',
  '09.07',
  '09.08',
  '09.09',
  '09.10',
  '09.11',
  '09.12',
  '09.13',
  '09.14',
  '09.15',
  '09.16',
  '09.17',
  '10.01',
  '10.02',
  '10.03',
  '10.04',
  '10.05',
  '10.06',
  '10.07',
  '10.08',
  '10.09',
  '11.01',
  '11.02',
  '11.03',
  '11.04',
  '12.01',
  '12.02',
  '12.03',
  '12.04',
  '12.05',
  '12.06',
  '12.07',
  '12.08',
  '13.01',
  '13.02',
  '13.03',
  '13.04',
  '13.05',
  '13.06',
  '13.07',
  '14.01',
  '14.02',
  '14.03',
  '14.04',
  '14.05',
  '14.06',
  '14.07',
  '14.08',
  '14.09',
  '14.10',
  '14.11',
  '14.12',
  '15.01',
  '15.02',
  '15.03',
  '15.04',
  '15.05',
  '15.06',
  '15.07',
  '15.08',
  '16.01',
  '16.02',
  '16.03',
  '16.04',
  '16.05',
  '16.06',
  '16.07',
  '16.08',
  '16.09',
  '16.10',
  '16.11',
  '16.12',
  '16.13',
  '16.14',
  '16.15',
  '16.16',
  '17.02',
  '17.03',
  '17.04',
  '17.05',
  '17.06',
  '17.07',
  '17.08',
  '18.01',
  '18.02',
  '18.03',
  '18.04',
  '18.05',
  '19.01',
  '19.02',
  '19.03',
  '19.04',
  '19.05',
  '20.01',
  '20.02',
  '20.03',
  '20.04',
  '20.05',
  '21.01',
  '21.02',
  '21.03',
  '21.04',
  '21.05',
  '22.01',
  '22.02',
  '22.03',
  '23.01',
  '23.02',
  '23.03',
  '23.04',
  '24.01',
  '24.02',
  '24.03',
  '24.04',
  '24.05',
  '24.06',
  '24.07',
  '24.08',
  '24.09',
  '24.10',
  '25.01',
  '25.02',
  '25.03',
  '25.05',
  '26.01',
  '26.02',
  '26.03',
  '26.04',
  '26.05',
  '26.06',
  '26.07',
  '27.01',
  '27.02',
  '27.03',
  '27.04',
  '27.06',
  '27.07',
  '27.08',
  '27.09',
  '27.10',
  '27.11',
  '27.12',
  '27.13',
  '27.14',
  '28.02',
  '28.03',
  '28.04',
  '28.05',
  '28.06',
  '28.07',
  '28.08',
  '29.01',
  '29.02',
  '29.03',
  '29.04',
  '29.05',
  '29.06',
  '29.07',
  '30.01',
  '30.02',
  '30.03',
  '30.04',
  '30.05',
  '30.06',
  '31.01',
  '31.03',
  '03.03',
  '03.04',
  '10.10',
  '10.11',
  '10.12',
  '10.13',
  '10.14',
]);

function implementationFiles(root) {
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(root, entry.name);
    if (entry.isDirectory()) return implementationFiles(fullPath);
    return /\.(tsx?|jsx?)$/i.test(entry.name) ? [fullPath] : [];
  });
}

const implementationText = implementationFiles(path.join(repoRoot, 'mobile', 'app'))
  .concat(implementationFiles(path.join(repoRoot, 'mobile', 'src')))
  .map((filePath) => fs.readFileSync(filePath, 'utf8'))
  .join('\n');
const wiredReferenceIds = new Set([
  ...[...implementationText.matchAll(/reference-screen-(\d{2}\.\d{2})/g)].map((match) => match[1]),
  ...[...implementationText.matchAll(/\bid:\s*["'](\d{2}\.\d{2})["']/g)].map((match) => match[1]),
]);

function titleCase(value) {
  return value
    .replace(/\s+/g, ' ')
    .trim();
}

function parseScreen(fileName) {
  const match = fileName.match(/^Screen\s+(\d{2})\.(\d{2})\s+-\s+(.+)\.jpg$/i);
  if (!match) return null;

  const [, flow, state, rawTitle] = match;
  const id = `${flow}.${state}`;
  const title = titleCase(rawTitle);

  return {
    id,
    flow: Number(flow),
    state: Number(state),
    key: `screen_${flow}_${state}`,
    title,
    fileName,
    relativePath: path.relative(repoRoot, path.join(screensDir, fileName)),
    implementation: wiredReferenceIds.has(id) ? 'wired' : 'unmapped',
    verified: false,
    notes: '',
  };
}

if (!fs.existsSync(screensDir)) {
  throw new Error(`Reference directory not found: ${screensDir}`);
}

const screens = fs
  .readdirSync(screensDir)
  .filter((fileName) => fileName.toLowerCase().endsWith('.jpg'))
  .map(parseScreen)
  .filter(Boolean)
  .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));

const previous = fs.existsSync(outputFile)
  ? JSON.parse(fs.readFileSync(outputFile, 'utf8'))
  : null;
const previousById = new Map((previous?.screens ?? []).map((screen) => [screen.id, screen]));

for (const screen of screens) {
  const old = previousById.get(screen.id);
  if (!old) continue;
  screen.implementation = wiredReferenceIds.has(screen.id) ? 'wired' : 'unmapped';
  screen.verified = old.verified ?? screen.verified;
  screen.notes = old.notes ?? screen.notes;
}

const manifest = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  source: path.relative(repoRoot, screensDir),
  screenCount: screens.length,
  flows: [...new Set(screens.map((screen) => screen.flow))].map((flow) => ({
    flow,
    screenCount: screens.filter((screen) => screen.flow === flow).length,
    screens: screens.filter((screen) => screen.flow === flow).map((screen) => screen.id),
  })),
  screens,
};

fs.mkdirSync(outputDir, { recursive: true });
fs.writeFileSync(outputFile, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Generated ${screens.length} reference entries at ${path.relative(repoRoot, outputFile)}`);
