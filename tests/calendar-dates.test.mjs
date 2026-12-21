import test from 'node:test'
import assert from 'node:assert/strict'
import {dateKey,festivals,festivalIndex,placementIndex} from '../public/dates.js'

const dates=[
  ['Hexentag',1,'00-01','Hexennacht','Dzień Wiedźm'],
  ['Mitterfrühl',3,'02-34','Mitterfruhl','Równonoc Wiosenna'],
  ['Sonnstill',6,'05-34','Sonnenstill','Przesilenie Letnie'],
  ['Geheimnistag',7,'06-34','Geheimnisnacht','Noc Tajemnic'],
  ['Mittherbst',9,'08-34','Mitterbst','Równonoc Jesienna'],
  ['Mondstille',12,'11-34','Monstille','Przesilenie Zimowe']
]

test('nazwy świąt i ich warianty wskazują ten sam dzień między miesiącami',()=>{
  assert.deepEqual(festivals,dates.map(([name,before])=>({name,before})))
  for(const [i,[name,,day,alias,polish]] of dates.entries()){
    for(const label of [name,alias,polish]){
      const key=dateKey({date:label+' 2523'})
      assert.equal(key,'02523-'+day+' 00:00',label)
      assert.equal(festivalIndex(key),i,label)
    }
  }
})

test('godzina po KI pozostaje też przy zwykłym dniu oraz zakresie',()=>{
  for(const date of ['3 Nachexen 2512 KI 19:45','3 Nachexen 2512 KI, 19:45','3–5 Nachexen 2512 KI, 19:45']){
    assert.equal(dateKey({date}),'02512-01-03 19:45')
  }
})

test('święta zachowują godzinę podaną przed lub po KI',()=>{
  for(const suffix of [' 19:45',' KI 19:45',' KI, 19:45',', 19:45 KI',' 19:45 IK.']){
    const key=dateKey({date:'NOC WIEDZM 2523'+suffix})
    assert.equal(key,'02523-00-01 19:45',suffix)
    assert.equal(festivalIndex(key),0)
  }
  assert.equal(dateKey({date:'ok. Mitterfrühl 998 KI · przy ognisku'}),'00998-02-34 00:00')
  assert.equal(dateKey({date:'Sonnstill 2523 24:00'}),'')
})

test('daty opisowe obejmują lata od 1 do 9999 KI',()=>{
  for(const year of [1,42,999,9999]){
    const prefix=String(year).padStart(5,'0')
    assert.equal(dateKey({date:'Hexentag '+year+' KI'}),prefix+'-00-01 00:00')
    assert.equal(dateKey({date:'1 Nachexen '+year+' KI'}),prefix+'-01-01 00:00')
    assert.equal(dateKey({date:'Mondstille '+year+' KI, 22:30'}),prefix+'-11-34 22:30')
    assert.equal(dateKey({date:'Po bitwie, 33 Vorhexen '+year+' KI'}),prefix+'-12-33 00:00')
  }
  for(const date of ['Hexentag 0 KI','1 Nachexen 0 KI','Hexentag 10000 KI','1 Nachexen 10000 KI'])
    assert.equal(dateKey({date}),'',date)
})

test('zwykłe daty, lata i opisy nie są świętami, a dzień 34 pozostaje zarezerwowany',()=>{
  for(const date of ['1 Nachexen 2523','33 Jahrdrung 2523','2523 KI','1000 przed KI','Po uczcie'])
    assert.equal(festivalIndex(dateKey({date})),-1,date)
  for(const date of ['34 Jahrdrung 2523','2523-02-34','34.02.2523','2523-00-01','1 Hexentag 2523'])
    assert.equal(dateKey({date}),'',date)
})

test('placementIndex umieszcza każde święto po poprzednim miesiącu i przed następnym',()=>{
  for(const {name,before} of festivals){
    const last=before===1?'2522-12-33':'2523-'+(before-1)+'-33'
    const rows=[{date:last+' 23:59'},{date:'2523-'+before+'-01'}]
    assert.equal(placementIndex(rows,{date:name+' 2523 KI'}),1,name)
    rows.splice(1,0,{date:name+' 2523 08:00'},{date:name+' 2523 16:00'})
    assert.equal(placementIndex(rows,{date:name+' 2523 KI, 12:00'}),2,name)
  }
})
