// Fails the build if dev-only code made it into the production bundle. The addon override would
// let a crafted link load arbitrary code into a logged-in session, and the mock API (MSW plus
// fixtures, with a login that accepts the username as password) must never answer real users.
// Both have to be compiled out, not just switched off at runtime. The static demo's UI (login
// hint with the demo password, tour) is marked by `oakestra-demo` in its attributes and keys.
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const dist = new URL('../dist/', import.meta.url).pathname;
const forbidden = [
  'addon-override',
  'oakestra.addon-overrides',
  'mockServiceWorker',
  'mock-signature',
  '[mock api]',
  'oakestra-demo',
];

function* files(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (/\.(js|mjs|html)$/.test(entry.name)) yield path;
  }
}

const offenders = [];
for (const file of files(dist)) {
  const content = readFileSync(file, 'utf8');
  for (const needle of forbidden) {
    if (content.includes(needle)) offenders.push(`${file}: contains "${needle}"`);
  }
}

if (offenders.length > 0) {
  console.error('Production bundle contains dev-only code:\n' + offenders.join('\n'));
  process.exit(1);
}

// A message of Zod's German translation. englishZodOnly() in vite.config.ts matches a file inside
// the package; when an update moves it, all languages are back in a chunk every page loads.
const translated = [...files(dist)].filter((file) =>
  readFileSync(file, 'utf8').includes('Ung\u00fcltige Eingabe'),
);
if (translated.length > 0) {
  console.error("Production bundle contains Zod's translations:\n" + translated.join('\n'));
  process.exit(1);
}

// What the browser downloads before the first page. Module Federation loads every shared module
// that the shell imports anywhere at startup, so a static import of a large library in one of
// them ends up on the login page even when only one page needs it.
const heavy = {
  Recharts: 'recharts-wrapper',
  'React Flow': 'react-flow__viewport',
  'MapLibre GL': 'maplibregl-canvas-container',
};
const chunks = new Map(
  [...files(dist)]
    .filter((file) => file.endsWith('.js'))
    .map((file) => [basename(file), readFileSync(file, 'utf8')]),
);
const chunkNamed = (part) => [...chunks].filter(([name]) => name.includes(part));

/** The shared modules loaded at startup and their chunks, read from the plugin's share map. */
function startupShares() {
  const map = chunkNamed('localSharedImportMap')
    .map(([, code]) => code)
    .join('\n');
  const chunkOf = new Map(
    [
      ...map.matchAll(/(?:"([^"]+)"|([\w$]+)):async\(\)=>[^;]*?import\([`"']\.\/([^`"']+)[`"']\)/g),
    ].map(([, quoted, plain, chunk]) => [quoted ?? plain, chunk]),
  );
  const loaded = [
    ...map.matchAll(/name:[`"']([^`"']+)[`"'],version:[^{}]*?materialize:(?:!0|true)/g),
  ].map(([, name]) => name);
  return new Map(loaded.map((name) => [name, chunkOf.get(name)]));
}

const html = readFileSync(join(dist, 'index.html'), 'utf8');
const shares = startupShares();
const start = [
  ...[...html.matchAll(/(?:src|href)="[^"]*\/([^"/]+\.js)"/g)].map(([, chunk]) => [
    'the page',
    chunk,
  ]),
  ...chunkNamed('bootstrap-').map(([chunk]) => ['the shell', chunk]),
  ...[...shares].map(([name, chunk]) => [name, chunk]),
];
// The share map is generated code. If a plugin update changes its shape, fail instead of checking
// nothing.
if (
  !shares.has('react') ||
  !shares.has('@oakestra/ui') ||
  start.some(([, chunk]) => !chunks.has(chunk))
) {
  console.error('assert-prod-bundle: cannot read the startup chunks, adapt startupShares()');
  process.exit(1);
}

/** Startup chunks by name, with what brought each of them in. */
const early = new Map();
const queue = [...start];
while (queue.length > 0) {
  const [owner, chunk] = queue.pop();
  const code = chunks.get(chunk);
  if (early.has(chunk) || code === undefined) continue;
  early.set(chunk, owner);
  for (const [, next] of code.matchAll(
    /(?:^|[;}\s])(?:import|export)\s*(?:[^'"`()=]*?from\s*)?["'`]\.\/([^"'`]+)["'`]/g,
  ))
    queue.push([owner, next]);
}
const tooEarly = [...early].flatMap(([chunk, owner]) =>
  Object.entries(heavy)
    .filter(([, marker]) => chunks.get(chunk).includes(marker))
    .map(([library]) => `${library} in ${chunk}, loaded for ${owner}`),
);
if (tooEarly.length > 0) {
  console.error('Loaded before the first page, must be a dynamic import:\n' + tooEarly.join('\n'));
  process.exit(1);
}
// A library that renames its class would switch its check off.
const unknown = Object.entries(heavy).filter(
  ([, marker]) => ![...chunks.values()].some((code) => code.includes(marker)),
);
if (unknown.length > 0) {
  console.error(
    'assert-prod-bundle: no chunk has the marker of ' + unknown.map(([name]) => name).join(', '),
  );
  process.exit(1);
}
console.log(`assert-prod-bundle: ${early.size} startup chunks without charts, graphs or maps`);
console.log('assert-prod-bundle: no dev-only code (addon override, mock API, demo) in dist/');
