// Telefon może zmienić inne więzi podczas edycji. Ponawiamy jedynie zapis,
// którego źródło pozostało takie samo, jak przy otwieraniu formularza.
function revisionOf(state,id){
  return JSON.stringify([state.edges.find(e=>e.id===id),state.hidden.find(e=>e.id===id)])
}

export function relationSession(ctx,render,blocked){
  const url='/api/relations?scope='+encodeURIComponent(ctx.scope)
  let state,pending=false,serial=0,stopped=false
  const alive=()=>!stopped&&ctx.active()
  async function check(){
    if(pending||!alive()||blocked())return
    const seq=++serial
    const next=await ctx.api(url)
    if(seq!==serial||!alive()||(state&&blocked())||next.rev===state?.rev)return
    state=next
    render(state)
  }
  async function save(change){
    if(!alive()||pending||!state)throw Error('Poczekaj na zakończenie zapisu.')
    pending=true
    serial++
    const send=rev=>ctx.api('/api/relations',{scope:ctx.scope,...change,rev})
    let next
    try{
      try{next=await send(state.rev)}catch(error){
        if(error.status!==409||!alive())throw error
        const remote=await ctx.api(url)
        const id=change.id??change.edge?.id
        if(!alive()||id&&revisionOf(state,id)!==revisionOf(remote,id)){
          throw Error('Ta relacja zmieniła się na innym urządzeniu. '+(change.edge?'Skopiuj swoje notatki i zamknij':'Zamknij')+' okno, by zobaczyć aktualny zapis.')
        }
        next=await send(remote.rev)
      }
      if(alive()){
        state=next
        render(state,change)
      }
    }finally{pending=false}
  }
  return {save,check,busy:()=>pending||blocked(),stop(){stopped=true;serial++}}
}
