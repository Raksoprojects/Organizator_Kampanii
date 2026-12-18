import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createStore} from '../server/store.mjs'

function fixture(t) {
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const store=createStore(db)
  const rows=['A','B','C'].map((id,i)=>({id,kind:'wydarzenie',title:id,body:id,order:i===2?0:i+1}))
  store.importVault('a','Próba',rows)
  return {store,rows}
}
test('odświeżenie importu pomija lokalne poprawki i kosz',t=>{
  const {store,rows}=fixture(t)
  const rev=store.version()
  store.save('a',{...store.entry('a','A'),body:'Własna treść'})
  store.save('a',store.entry('a','B'),'delete')
  const changed=rows.map(e=>({...e,body:e.body+'2'}))
  assert.equal(store.importVault('a','Próba',changed,true),1)
  assert.equal(store.entry('a','A').body,'Własna treść')
  assert.equal(store.entry('a','B').deleted,true)
  assert.equal(store.entry('a','C').body,'C2')
  assert.ok(store.version()>rev)
  assert.equal(store.importVault('a','Próba',changed,true),0)
})
test('zmiana kolejności jest atomowa, a dopisanie sceny wymaga aktualnego widoku',t=>{
  const {store}=fixture(t)
  const base=store.version()
  const changed=store.reorder('a',{id:'A',target:'B',position:'after',base})
  assert.equal(changed.changes.length,2)
  assert.throws(()=>store.reorder('a',{id:'C',position:'append',base}),{status:409})
  store.reorder('a',{id:'C',position:'append',base:changed.version})
  assert.deepEqual(['A','B','C'].map(id=>store.entry('a',id).order),[2,1,3])
  assert.throws(()=>store.reorder('a',{id:'C',target:'B',position:'before',base:store.version()}),{status:400})
  assert.equal(store.entry('a','C').order,3)
})
