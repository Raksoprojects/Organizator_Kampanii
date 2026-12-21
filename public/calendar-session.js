// Ponów po konflikcie tylko wtedy, gdy druga zmiana dotyczyła innego pola
// albo innego przypomnienia. Zachowuj edytowany szkic na wypadek odmowy.
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const conflict=()=>{throw Error('Ten element zmienił się na innym urządzeniu. Zachowaj swój tekst i otwórz nowszą wersję.')}
export function calendarSession(ctx,onUpdate){
  const {scope,api}=ctx
  const get=()=>api('/api/calendar?scope='+encodeURIComponent(scope))
  let state,pending=false,stopped=false,serial=0
  function publish(next){
    if(stopped||!ctx.active())return
    state=next
    onUpdate(next)
  }
  async function check(){
    if(pending||stopped)return
    const token=++serial
    const next=await get()
    if(token===serial&&next.rev!==state?.rev&&(!state||!document.querySelector('dialog[open]')))publish(next)
  }
  async function commit(merge){
    if(stopped||!ctx.active())throw Error('Widok kalendarza jest już zamknięty.')
    if(pending)throw Error('Trwa zapis kalendarza.')
    pending=true
    serial++
    try{
      let current=state
      for(let attempt=0;attempt<2;attempt++){
        const changes=merge(current)
        if(!changes){publish(current);return}
        try{
          const next=await api('/api/calendar',{...current,scope,...changes})
          publish(next)
          return
        }catch(error){
          if(error.status!==409||attempt)throw error
          current=await get()
          if(stopped||!ctx.active())throw Error('Widok kalendarza jest już zamknięty.')
          publish(current)
        }
      }
    }finally{pending=false}
  }
  function change(key,before,after){
    return commit(current=>{
      const value=current[key]??(key==='shift'?0:null)
      if(value===after)return null
      if(value!==before)conflict()
      return {[key]:after}
    })
  }
  function reminder(before,after){
    const id=before?.id??after.id
    return commit(({reminders})=>{
      const old=reminders.find(r=>r.id===id)
      if(same(old,after??undefined))return null
      if(!same(old,before??undefined))conflict()
      if(!old)return {reminders:[...reminders,after]}
      return {reminders:after?reminders.map(r=>r===old?after:r):reminders.filter(r=>r!==old)}
    })
  }
  return {change,reminder,check,busy:()=>pending,stop(){stopped=true;serial++}}
}
