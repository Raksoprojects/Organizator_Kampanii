// Osobna, ulotna baza. Ten proces nie otwiera plików kampanii użytkownika.
import {createServer} from 'node:http'
import {pathToFileURL} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {execFile} from 'node:child_process'
import {application} from '../server/app.mjs'
import {createStore} from '../server/store.mjs'
import {createAuth} from '../server/auth.mjs'
import {createBoards} from '../server/boards.mjs'
import {createCalendar} from '../server/calendar.mjs'
import {createRelations} from '../server/relations.mjs'
import {createMemoryDecisions} from '../server/decisions.mjs'
import {exampleEntries} from './example.mjs'
import {exampleBoard} from './example-board.mjs'
import {exampleCalendar} from './example-calendar.mjs'
import {exampleRelations} from './example-relations.mjs'
import {examplePlaces} from './example-places.mjs'
import {exampleCollections} from './example-collections.mjs'
import {createCollections} from '../server/collections.mjs'

export function createDemoServer(folder='.tmp/demo'){
  const db=new DatabaseSync(':memory:')
  const store=createStore(db)
  const auth=createAuth(db)
  const password=randomUUID()
  const gm=auth.setup('Mistrz Gry',password)
  const active=auth.login(gm.login,password)
  store.importVault('graufeld','Dzwony nad Graufeld',exampleEntries(folder))
  createCollections(db,store).write('graufeld',{rev:0,folders:exampleCollections()})
  const rels=createRelations(db,store)
  for(const edge of exampleRelations()){
    rels.write('graufeld',{rev:rels.read('graufeld').rev,op:'save',edge})
  }
  createBoards(db,store).write('graufeld',{rev:0,op:'save',state:exampleBoard()})
  createCalendar(db,store).write('graufeld',exampleCalendar())
  const decisions=createMemoryDecisions(store)
  decisions.write('graufeld',{rev:decisions.read('graufeld').rev,text:`# Ustalenia MG

## Pytania

### P01 · Klucz do wieży

Elsa czeka pod kratą o zmierzchu. Komu zaufa na tyle, żeby oddać klucz? Co musi usłyszeć w zamian?

**Odpowiedź MG**

### P02 · Wachta na rzece

Czy strażnicy zatrzymają prom po ostatnim uderzeniu dzwonu?

**Odpowiedź MG**

Tak. Wyjątkiem jest łódź z pieczęcią Bractwa, którą rozpozna Lotte.

## Ustalenia

### Rodzina Krellów

Jost jest bratem Elsy. Jego miejsce na promie pozostaje wolne. W księdze załogi ojciec dalej wpisuje go na każdą wachtę.
`})
  const travel={
    demo:true,
    routes:[
      {from:'Graufeld',to:'Kamienny Bród',type:'road',miles:48,via:'Trakt solny przez las, dalej wzdłuż brzegu.'},
      {from:'Graufeld',to:'Kamienny Bród',type:'river',miles:56,via:'Z nurtem rzeki obok przeprawy.'}
    ],
    speeds:[
      {type:'road',name:'Pieszo',mi:[[17,19],[13,16],[8,11]],km:[[27,31],[21,26],[13,18]]},
      {type:'road',name:'W siodle',mi:[[31,35],[21,26],[15,19]],km:[[50,56],[34,42],[24,31]]},
      {type:'river',name:'Barka',mi:[[33,40],[19,27],[11,14]],km:[[53,64],[31,43],[18,23]]}
    ]
  }
  const handle=application(db,folder,[],{decisions,travel,places:examplePlaces()})
  const server=createServer((req,res)=>{
    // Dane demo są dostępne tylko na pętli zwrotnej. Żadnych zmian sesji właściwej aplikacji.
    if(req.headers.host!=='127.0.0.1:'+req.socket.localPort || req.headers['sec-fetch-site']==='cross-site'&&req.method!=='GET'){
      res.writeHead(403).end()
      return
    }
    if(req.method!=='GET'&&!['/api/image','/api/campaign','/api/entry','/api/reorder','/api/transfer','/api/boards','/api/collections','/api/calendar','/api/relations','/api/decisions','/api/screen','/api/preview','/api/publish','/api/player','/api/remove','/api/reset','/api/revoke'].includes(req.url)){
      res.writeHead(403).end()
      return
    }
    req.headers.cookie='kroniki='+active.token
    handle(req,res)
  })
  server.once('close',()=>db.close())
  return server
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  createDemoServer().listen(4312,'127.0.0.1',()=>{
    console.log('Podgląd • http://127.0.0.1:4312')
    if(process.platform==='win32'&&process.argv.includes('--open')){
      execFile('rundll32.exe',['url.dll,FileProtocolHandler','http://127.0.0.1:4312'],{windowsHide:true})
    }
  })
}
