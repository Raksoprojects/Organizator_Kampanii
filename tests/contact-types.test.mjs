import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { modes, otherRole, relationTypes, validEnd } from '../public/relation-types.js'
import { createRelations } from '../server/relations.mjs'
import { createStore, kinds } from '../server/store.mjs'

const contacts=['contact','mentor','patron','care','duty','work','debt','rescue','aid','clash','harm','grudge','vision']

function fixture(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const store=createStore(db)
  const campaign=store.changeCampaign({name:'Port'}).id
  const card=(kind,title)=>store.save('world',{kind,title}).id
  const bn=card('bn','Anna'),bg=card('bg','Borys'),guild=card('frakcja','Cech')
  const {read,write}=createRelations(db,store)
  const save=(kind,from,to,scope=campaign)=>write(scope,{rev:read(scope).rev,op:'save',edge:{kind,from,to}})
  return {bn,bg,guild,card,save,read:()=>read(campaign)}
}

test('kontakty dopuszczają po obu stronach wyłącznie postacie i frakcje, pokrewieństwo tylko postacie',()=>{
  assert.equal(modes.contacts.kind,'contact')
  assert.equal(relationTypes.kin.mode,'family')
  for(const kind of contacts)assert.equal(relationTypes[kind].mode,'contacts',kind)
  for(const kind of [...contacts,'kin']){
    for(const side of ['from','to']){
      for(const entry of kinds){
        const allowed=entry==='bn'||entry==='bg'||(kind!=='kin'&&entry==='frakcja')
        assert.equal(validEnd(kind,side,{kind:entry}),allowed,[kind,side,entry].join(' '))
      }
    }
  }
})

test('API zapisuje równoległe kontakty postaci z frakcją i odczytuje ich kierunek',t=>{
  const {bn,bg,guild,card,save,read}=fixture(t)
  const council=card('frakcja','Rada')
  const expected=[]
  for(const kind of contacts){
    for(const [from,to] of [[bn,guild],[guild,bg],[bn,bg],[guild,council]]){
      save(kind,from,to)
      expected.push({kind,from,to})
    }
  }
  assert.deepEqual(read().edges.map(({kind,from,to})=>({kind,from,to})),expected)
})

test('dług i nauka pokazują rolę drugiej strony, a relacja odwrotna ma osobny zapis',t=>{
  const {bn,bg,guild,save,read}=fixture(t)
  for(const [kind,from,to,source,target] of [
    ['debt',bg,guild,'Dłużnik','Wierzyciel'],
    ['mentor',bn,bg,'Mistrz','Uczeń']
  ]){
    save(kind,from,to)
    assert.throws(()=>save(kind,from,to),{status:400})
    save(kind,to,from)
    const [forward,reverse]=read().edges.filter(edge=>edge.kind===kind)
    assert.equal(otherRole(forward,from),target)
    assert.equal(otherRole(forward,to),source)
    assert.equal(otherRole(reverse,from),source)
    assert.equal(otherRole(reverse,to),target)
  }
})

test('kontakt, konflikt i pokrewieństwo są symetryczne także po odziedziczeniu ze świata',t=>{
  const {bn,bg,guild,save,read}=fixture(t)
  for(const [kind,from,to] of [['contact',bn,guild],['clash',guild,bg],['kin',bn,bg]]){
    save(kind,from,to,'world')
    const before=read()
    const edge=before.edges.find(item=>item.kind===kind)
    for(const id of [from,to])assert.equal(otherRole(edge,id),relationTypes[kind].title)
    assert.throws(()=>save(kind,to,from),{status:400})
    assert.deepEqual(read(),before)
  }
})

test('API odrzuca niewłaściwe karty i nieznane rodzaje więzi bez zmiany wersji',t=>{
  const {bn,bg,guild,card,save,read}=fixture(t)
  const note=card('notatka','Umowa')
  const before=save('debt',bg,guild)
  for(const kind of contacts){
    assert.throws(()=>save(kind,note,bn),{status:400},kind)
    assert.throws(()=>save(kind,bg,note),{status:400},kind)
  }
  for(const [from,to] of [[bn,guild],[guild,bg]])assert.throws(()=>save('kin',from,to),{status:400})
  for(const kind of ['contacts','constructor','__proto__']){
    assert.equal(validEnd(kind,'from',{kind:'bn'}),false)
    assert.throws(()=>save(kind,bn,bg),{status:400})
  }
  assert.deepEqual(read(),before)
})
