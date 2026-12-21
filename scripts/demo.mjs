// Osobna, ulotna baza. Ten proces nie otwiera plików kampanii użytkownika.
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {execFile} from 'node:child_process'
import {application} from '../server/app.mjs'
import {createStore} from '../server/store.mjs'
import {createAuth} from '../server/auth.mjs'
import {createBoards} from '../server/boards.mjs'
import {createCalendar} from '../server/calendar.mjs'
import {createRelations} from '../server/relations.mjs'
import {exampleEntries} from './example.mjs'
import {exampleBoard} from './example-board.mjs'
import {exampleCalendar} from './example-calendar.mjs'
import {exampleRelations} from './example-relations.mjs'

const db=new DatabaseSync(':memory:')
const store=createStore(db)
const auth=createAuth(db)
const password=randomUUID()
const gm=auth.setup('Mistrz Gry',password)
const active=auth.login(gm.login,password)
store.importVault('graufeld','Dzwony nad Graufeld',exampleEntries())
const rels=createRelations(db,store)
for(const edge of exampleRelations()){
  rels.write('graufeld',{rev:rels.read('graufeld').rev,op:'save',edge})
}
createBoards(db,store).write('graufeld',{rev:0,op:'save',state:exampleBoard()})
createCalendar(db,store).write('graufeld',exampleCalendar())
const handle=application(db,'.tmp/demo')
const server=createServer((req,res)=>{
  // Dane demo są dostępne tylko na pętli zwrotnej. Żadnych zmian sesji właściwej aplikacji.
  if(req.headers.host!=='127.0.0.1:4312' || req.headers['sec-fetch-site']==='cross-site'&&req.method!=='GET'){
    res.writeHead(403).end()
    return
  }
  if(req.method!=='GET'&&!['/api/image','/api/campaign','/api/entry','/api/reorder','/api/transfer','/api/boards','/api/calendar','/api/relations','/api/screen','/api/preview','/api/publish','/api/player','/api/remove','/api/reset','/api/revoke'].includes(req.url)){
    res.writeHead(403).end()
    return
  }
  req.headers.cookie='kroniki='+active.token
  handle(req,res)
})
server.listen(4312,'127.0.0.1',()=>{
  console.log('Podgląd • http://127.0.0.1:4312')
  if(process.platform==='win32'&&process.argv.includes('--open')){
    execFile('rundll32.exe',['url.dll,FileProtocolHandler','http://127.0.0.1:4312'],{windowsHide:true})
  }
})
