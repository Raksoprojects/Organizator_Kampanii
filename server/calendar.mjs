import { fail } from './store.mjs'

function check(valid,message='Sprawdź dane kalendarza.'){
  if(!valid)fail(400,message)
}
function text(value,limit){
  check(typeof value==='string'&&value.length<=limit&&!value.includes('\0'))
  return value
}
function key(value){
  check(text(value,512).trim())
  return value
}
function validDay(day){
  return Number.isInteger(day)&&day>=400&&day<=3_999_999
}
function reminderList(items){
  check(Array.isArray(items)&&items.length<=300,'Kalendarz może zawierać do 300 przypomnień.')
  const ids=new Set()
  return items.map(item=>{
    const id=key(item?.id)
    check(!ids.has(id),'Powtórzony identyfikator przypomnienia.')
    ids.add(id)
    const title=text(item.title,140).trim()
    check(title,'Podaj tytuł przypomnienia.')
    const {day,repeat,interval}=item
    check(validDay(day)&&['once','yearly','interval'].includes(repeat))
    const reminder={id,title,text:text(item.text,2000),day,repeat}
    if(repeat==='interval'){
      check(Number.isInteger(interval)&&interval>=1&&interval<=4000,'Podaj odstęp od 1 do 4000 dni.')
      reminder.interval=interval
    }else check(interval===undefined)
    return reminder
  })
}

export function createCalendar(db,store){
  db.exec(`CREATE TABLE IF NOT EXISTS calendar(
    scope TEXT PRIMARY KEY NOT NULL, rev INTEGER NOT NULL, contents TEXT NOT NULL
  )`)
  const get=db.prepare('SELECT rev,contents FROM calendar WHERE scope=?')
  const revision=db.prepare('SELECT rev FROM calendar WHERE scope=?')
  const put=db.prepare(`INSERT INTO calendar(scope,rev,contents) VALUES(?,?,?)
    ON CONFLICT(scope) DO UPDATE SET rev=excluded.rev,contents=excluded.contents`)
  function read(scope){
    store.campaign(key(scope))
    const row=get.get(scope)
    return row?{rev:row.rev,...JSON.parse(row.contents)}:{rev:0,today:null,reminders:[]}
  }
  function write(scope,data){
    check(Number.isSafeInteger(data?.rev)&&data.rev>=0)
    const {rev,today,shift=0}=data
    db.exec('BEGIN IMMEDIATE')
    try{
      store.campaign(key(scope))
      if((revision.get(scope)?.rev??0)!==rev)fail(409,'Kalendarz zmienił się na innym urządzeniu. Wczytaj nowszą wersję.')
      check(today===null||validDay(today),'Sprawdź bieżącą datę w kalendarzu.')
      check(Number.isInteger(shift)&&shift>=0&&shift<=7,'Sprawdź przesunięcie tygodnia.')
      const state={today,reminders:reminderList(data.reminders)}
      if(shift)state.shift=shift
      put.run(scope,rev+1,JSON.stringify(state))
      db.exec('COMMIT')
      return {rev:rev+1,...state}
    }catch(error){db.exec('ROLLBACK');throw error}
  }
  return {read,write}
}
