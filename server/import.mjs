import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parse } from 'yaml';

const digest = value => createHash('sha256').update(value).digest('hex');
const types = new Set([
  'wątek', 'sesja', 'wydarzenie', 'bn', 'bg', 'lokacja', 'frakcja', 'przedmiot',
  'stworzenie', 'sekret', 'notatka', 'indeks', 'źródło', 'szablon', 'mapa',
]);
const assets = new Set([
  '.txt', '.pdf', '.doc', '.docx', '.odt', '.ods', '.xlsx', '.xls', '.csv', '.rtf',
  '.png', '.jpeg', '.jpg', '.webp', '.avif', '.gif', '.bmp', '.tiff', '.canvas',
  '.mp3', '.wav', '.ogg', '.m4a', '.mp4', '.webm', '.mov', '.epub',
]);
const yamlOptions = { logLevel: 'error', maxAliasCount: 0, stringKeys: true };

function category(folder, meta) {
  if (folder === '_Szablony') return 'szablon';
  if (folder === 'Sources' || folder === '20 Źródła') return 'źródło';
  if (folder === '11 Mapy') return 'mapa';
  const kind = String(meta.typ ?? '').toLowerCase();
  if (types.has(kind)) return kind;
  if (kind === 'panel') return 'indeks';
  if (kind === 'zrodlo') return 'źródło';
  return 'notatka';
}

function asList(value) {
  // YAML interprets [Chapter IV: Subtitle] as a list containing a mapping.
  return [value].flat().flatMap(item => {
    if (item == null) return [];
    if (typeof item === 'object') return Object.entries(item).map(([k, v]) => k + ': ' + (v ?? ''));
    return String(item);
  }).map(s => s.trim()).filter(Boolean);
}

function parseMeta(raw, warn) {
  // An unquoted Markdown emphasis marker would be parsed as a YAML alias.
  const yaml = raw.replace(/^(\S+:[ \t]+)(\*\*.*|\[\[.*\]\])$/gm,
    (_, field, value) => field + JSON.stringify(value));
  let meta;
  try {
    meta = parse(yaml, yamlOptions);
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)) throw new Error();
  } catch {
    // Keep valid top-level fields even if another field is malformed.
    warn('Część pól YAML wymaga weryfikacji. Zachowano oryginalny nagłówek.');
    meta = {};
    for (const field of yaml.split(/(?=^[\p{L}\d_-]+:)/mu)) {
      const match = /^([\p{L}\d_-]+):([\s\S]*)$/u.exec(field);
      if (!match || match[1] === '__proto__') continue;
      const [, key, value] = match;
      try {
        meta[key] = parse(field, yamlOptions)[key];
      } catch {
        meta[key] = key === 'tags' && /^\[.*\]$/.test(value.trim())
          ? asList(value.trim().slice(1, -1).split(',')) : value.trim();
      }
    }
  }
  if (meta.aliases != null) meta.aliases = asList(meta.aliases);
  return meta;
}

function markdown(content, warn) {
  const match = /^---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m.exec(content);
  if (!match || match.index !== 0) return { body: content, meta: {}, rawMeta: '' };
  const rawMeta = match[1];
  return { body: content.slice(match[0].length), rawMeta, meta: parseMeta(rawMeta, warn) };
}

function saveAsset(bytes, ext, dir) {
  const hash = digest(bytes);
  const name = hash + ext;
  const file = join(dir, name);
  try {
    writeFileSync(file, bytes, { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST' || !lstatSync(file).isFile() || digest(readFileSync(file)) !== hash) {
      throw error;
    }
  }
  return name;
}

function orderScenes(entries) {
  const timeline = entries.find(entry => entry.path === '01 Kampania/Oś czasu.md');
  if (!timeline) return 0;
  const index = new Map();
  const normalize = s => s.trim().normalize('NFC').toLowerCase().replace(/\.md$/, '');
  for (const entry of entries.filter(e => e.kind === 'wydarzenie')) {
    for (const name of [entry.path, entry.title]) {
      const key = normalize(name);
      if (!index.has(key)) index.set(key, entry);
      else if (index.get(key) !== entry) index.set(key, null);
    }
  }

  let order = 0;
  for (const row of timeline.body.split(/\r?\n/)) {
    if (!row.trim().startsWith('|')) continue;
    for (const link of row.matchAll(/\[\[([^\]|#]+)(?:[^\]]*)\]\]/g)) {
      const event = index.get(normalize(link[1].replace(/\\$/, '')));
      if (event && !event.order) event.order = ++order;
    }
  }
  return order;
}

function inside(parent, child) {
  const path = relative(parent, child);
  return !isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep);
}

export function readVault(root, assetDir) {
  const source = realpathSync(root);
  const resolvedDir = resolve(assetDir);
  let ancestor = resolvedDir;
  while (!existsSync(ancestor) && dirname(ancestor) !== ancestor) ancestor = dirname(ancestor);
  if (inside(source, resolvedDir) || inside(source, realpathSync(ancestor))) {
    throw new Error('Zapis do katalogu skarbca jest zabroniony.');
  }
  mkdirSync(assetDir, { recursive: true });
  const destination = realpathSync(assetDir);
  if (inside(source, destination)) throw new Error('Zapis do katalogu skarbca jest zabroniony.');
  const entries = [];
  const report = { files: 0, markdown: 0, assets: 0, skipped: 0, warnings: [], orderedEvents: 0 };

  function walk(dir, base) {
    for (const file of readdirSync(dir, { withFileTypes: true })) {
      if (file.name.startsWith('.') || file.isSymbolicLink()) { report.skipped++; continue; }
      const path = base + file.name;
      const absolute = join(dir, file.name);
      if (file.isDirectory()) { walk(absolute, path + '/'); continue; }
      const folder = path.split('/')[0];
      const ext = extname(file.name).toLowerCase();
      // The vault includes JSON exports of characters in the source library.
      const jsonSource = ext === '.json' && (folder === 'Sources' || folder === '20 Źródła');
      if (!file.isFile() || (ext !== '.md' && !assets.has(ext) && !jsonSource)) {
        report.skipped++;
        continue;
      }
      const bytes = readFileSync(absolute);
      let note = { body: '', rawMeta: '', meta: {} };
      let asset = '';
      if (ext === '.md') {
        note = markdown(bytes.toString('utf8').replace(/^\uFEFF/, ''),
          message => report.warnings.push({ path, message }));
        report.markdown++;
      } else {
        asset = saveAsset(bytes, ext, destination);
        report.assets++;
      }
      const { meta } = note;
      const kind = category(folder, meta);
      const number = Number(meta.nr);
      entries.push({
        ...note, id: digest(path), path, kind, asset,
        title: ext === '.md' ? file.name.slice(0, -3) : file.name,
        aliases: asList(meta.aliases), tags: asList(meta.tags ?? meta.tagi),
        status: String(meta.status ?? ''), next: String(meta.nastepny_krok ?? ''),
        date: String(meta.data_swiata ?? ''),
        order: kind === 'sesja' && Number.isFinite(number) ? number : 0,
      });
    }
  }

  walk(source, '');
  report.files = entries.length;
  report.orderedEvents = orderScenes(entries);
  return { entries, report };
}
