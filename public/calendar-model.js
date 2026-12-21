import {confirmed,isOpen} from './dates.js'
import {parseDates,toDay} from './calendar-ki.js'

export const groups={
  fact:['Historia','history'],plan:['Propozycje','git-branch'],session:['Sesje','book-open'],reminder:['Przypomnienia','bell']
}

export function calendarIndex(entries){
  let recent,recentFact
  const days=new Map(),unplaced=[]
  for(const entry of entries){
    if(entry.deleted||!['wydarzenie','sesja'].includes(entry.kind))continue
    const happened=confirmed(entry)
    if(!happened&&!isOpen(entry))continue
    const group=entry.kind==='sesja'?'session':happened?'fact':'plan'
    const range=parseDates(entry)
    const item={entry,group,happened,...range}
    if(!range){
      unplaced.push(item)
      continue
    }
    for(let n=range.start;n<=range.end;n++){
      if(!days.has(n))days.set(n,[])
      days.get(n).push(item)
    }
    if(!happened||range.estimated)continue
    if(group==='session'&&(!recent||(entry.order||0)>(recent.entry.order||0)))recent=item
    if(group==='fact'&&(!recentFact||range.end>recentFact.end))recentFact=item
  }
  for(const rows of days.values())rows.sort((a,b)=>
    Number(b.happened)-Number(a.happened)||(a.entry.order||0)-(b.entry.order||0))
  const anchor=recent||recentFact
  return {days,unplaced,anchor,initial:anchor?.end??toDay(2512,1,1)}
}
