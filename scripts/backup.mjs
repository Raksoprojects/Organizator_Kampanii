import { backup } from 'node:sqlite'
import { openDB } from '../server/store.mjs'
import { cpSync,mkdirSync,existsSync } from 'node:fs'
if(!existsSync('data/kroniki.sqlite')) throw Error('Brak bazy do skopiowania.')
const folder='data/backups/'+new Date().toISOString().replaceAll(':','-')
mkdirSync(folder,{recursive:true})
const db=openDB('data')
try {
  await backup(db,folder+'/kroniki.sqlite')
  cpSync('data/files',folder+'/files',{recursive:true})
  console.log('Zapisano kopię w',folder)
} finally { db.close() }

