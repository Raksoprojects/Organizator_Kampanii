import test from 'node:test'
import assert from 'node:assert/strict'
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { readVault } from '../server/import.mjs'

function fixture(t, files) {
  const tmp = resolve('.tmp')
  mkdirSync(tmp, { recursive: true })
  const base = mkdtempSync(join(tmp, 'vault-'))
  t.after(() => {
    assert.ok(base.startsWith(tmp + sep + 'vault-'))
    rmSync(base, { recursive: true, force: true })
  })
  const source = join(base, 'vault')
  const assets = join(base, 'assets')
  for (const [file, body] of Object.entries(files)) {
    const name = join(source, file)
    mkdirSync(dirname(name), { recursive: true })
    writeFileSync(name, body)
  }
  return { source, assets, read: () => readVault(source, assets) }
}

test('import zachowuje treść i metadane, rozpoznaje alias z dwukropkiem i pola Markdown', t => {
  const header = [
    'typ: wątek',
    'aliases: [Łódź, Rozdział II: Przeprawa, "A, B"]',
    'tags:',
    '  - targ',
    '  - rzeka',
    'status: **aktywny**',
    'nastepny_krok: [[Nad rzeką]]',
    'inne_pole: 0',
    '',
  ].join('\r\n')
  const body = '# Przeprawa\r\n\r\n[[Port]]\r\n---\r\nDalej…\r\n'
  const original = '\uFEFF---\r\n' + header + '---\r\n' + body
  const file = '01 Kampania/Wątki/Przeprawa.md'
  const { read, source } = fixture(t, { [file]: original })
  const { entries: [note], report } = read()
  assert.equal(note.title, 'Przeprawa')
  assert.equal(note.kind, 'wątek')
  assert.equal(note.rawMeta, header)
  assert.equal(note.meta.inne_pole, 0)
  assert.equal(note.body, body)
  assert.equal(note.status, '**aktywny**')
  assert.equal(note.next, '[[Nad rzeką]]')
  assert.deepEqual(note.tags, ['targ', 'rzeka'])
  assert.deepEqual(note.aliases, ['Łódź', 'Rozdział II: Przeprawa', 'A, B'])
  assert.equal(report.warnings.length, 0)
  assert.equal(readFileSync(join(source, file), 'utf8'), original)
})

test('uszkodzone pole YAML nie powoduje utraty pozostałych pól ani treści', t => {
  const { read } = fixture(t, {
    '04 BN/A.md': '---\ntyp: bn\ntags: [a, , b]\naliases: [B, C]\nstatus: żyje\n---\nOpis',
    'Bez nagłówka.md': '# Treść\n---\ntyp: bn\n---\nWięcej',
  })
  const { entries, report } = read()
  const note = entries.find(e => e.title === 'A')
  assert.equal(note.kind, 'bn')
  assert.equal(note.body, 'Opis')
  assert.match(note.rawMeta, /tags: \[a, , b\]/)
  assert.equal(note.status, 'żyje')
  assert.deepEqual(note.aliases, ['B', 'C'])
  assert.deepEqual(note.tags, ['a', 'b'])
  assert.equal(report.warnings[0].path, note.path)
  assert.match(entries.find(e => e.title === 'Bez nagłówka').body, /^# Treść/)
})

test('kolejność wynika z numerów sesji i jednoznacznych odsyłaczy tabeli', t => {
  const event = '---\ntyp: wydarzenie\ndata_swiata: wieczorem\n---\n'
  const { read } = fixture(t, {
    '01 Kampania/Oś czasu.md': [
      '[[Wąwóz]] poza tabelą',
      '| [[Rzeka\\|Wieczór]] | [[Góra]] | [[Wąwóz#Opis]] |',
      '| [[Rzeka]] | [[B/Góra.md|Widok]] |',
    ].join('\n'),
    'A/Góra.md': event,
    'B/Góra.md': event,
    'Rzeka.md': event,
    'Wąwóz.md': event,
    'Sesja.md': '---\ntyp: sesja\nnr: 12\n---\n',
    '_Szablony/Sesja.md': '---\ntyp: sesja\n---\n',
  })
  const { entries, report } = read()
  const byPath = Object.fromEntries(entries.map(e => [e.path, e]))
  assert.equal(report.orderedEvents, 3)
  assert.equal(byPath['Rzeka.md'].order, 1)
  assert.equal(byPath['Rzeka.md'].date, 'wieczorem')
  assert.equal(byPath['Wąwóz.md'].order, 2)
  assert.equal(byPath['B/Góra.md'].order, 3)
  assert.equal(byPath['A/Góra.md'].order, 0)
  assert.equal(byPath['Sesja.md'].order, 12)
  assert.equal(byPath['_Szablony/Sesja.md'].kind, 'szablon')
  assert.equal(new Set(entries.map(e => e.id)).size, entries.length)
})

test('załączniki są deduplikowane, skrypty, katalogi ukryte i dowiązania są pomijane', t => {
  const bytes = Buffer.from([0, 1, 200, 255])
  const { read, source, assets } = fixture(t, {
    '.obsidian/plugin.md': 'ukryty',
    'Sources/.dane.txt': 'ukryty',
    'Sources/skrypt.js': 'kod',
    'Sources/Katalog.json': '[]',
    'Sources/atlas.PDF': bytes,
    '_Załączniki/kopia.pdf': bytes,
    '20 Źródła/Spis.md': 'Tekst',
    'ustawienia.json': '{}',
  })
  symlinkSync(source, join(source, 'pętla'), process.platform === 'win32' ? 'junction' : 'dir')
  const { entries, report } = read()
  assert.equal(report.markdown, 1)
  assert.equal(report.assets, 3)
  assert.equal(report.files, 4)
  assert.equal(readdirSync(assets).length, 2)
  const atlas = entries.find(e => e.title === 'atlas.PDF')
  assert.equal(atlas.kind, 'źródło')
  assert.match(atlas.asset, /^[0-9a-f]{64}\.pdf$/)
  assert.deepEqual(readFileSync(join(assets, atlas.asset)), bytes)
  assert.deepEqual(read().entries, entries)
  writeFileSync(join(assets, atlas.asset), 'uszkodzona kopia')
  assert.throws(read)
  assert.equal(readFileSync(join(assets, atlas.asset), 'utf8'), 'uszkodzona kopia')
})

test('zapis do wnętrza skarbca jest odrzucany przed utworzeniem katalogu', t => {
  const { source } = fixture(t, { 'A.md': 'Tekst' })
  const dest = join(source, 'załączniki')
  assert.throws(() => readVault(source, dest), /skarbca/)
  assert.equal(existsSync(dest), false)
})
