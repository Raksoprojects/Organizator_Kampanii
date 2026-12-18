import { readVault } from '../server/import.mjs'
import { openDB,createStore } from '../server/store.mjs'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
if (!process.argv[2]) throw Error('Wskaż katalog skarbca Obsidiana jako argument.')
const root=resolve(process.argv[2])
const db=openDB('data')
try {
  const store=createStore(db)
  const {entries,report}=readVault(root,'data/files')
  const count=store.importVault('tysiac-tronow','Tysiąc Tronów',entries,process.argv.includes('--refresh'))
  writeFileSync('data/import.json',JSON.stringify(report,null,2))
  console.log('Dodano lub odświeżono',count,'z',entries.length,'wpisów.',report.markdown,'notatek,',report.assets,'załączników. Ostrzeżenia:',report.warnings.length)
} finally { db.close() }

