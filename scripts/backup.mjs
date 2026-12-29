import { backup } from 'node:sqlite'
import { openDB } from '../server/store.mjs'
import { backupDecisions } from '../server/decisions.mjs'
import { cpSync,mkdirSync,existsSync } from 'node:fs'
if(!existsSync('data/kroniki.sqlite')) throw Error('Brak bazy do skopiowania.')
const folder='data/backups/'+new Date().toISOString().replaceAll(':','-')
mkdirSync(folder,{recursive:true})
const db=openDB('data')
try {
  await backup(db,folder+'/kroniki.sqlite')
  cpSync('data/files',folder+'/files',{recursive:true})
  if(process.argv.includes('--hd')&&existsSync('data/tiles')){
    cpSync('data/tiles',folder+'/tiles',{recursive:true})
    console.log('Dołączono kafle map HD.')
  }
  if(existsSync('data/travel.json'))cpSync('data/travel.json',folder+'/travel.json')
  if(existsSync('data/places.json'))cpSync('data/places.json',folder+'/places.json')
  backupDecisions('data',folder)
  console.log('Zapisano kopię w',folder)
} finally { db.close() }

