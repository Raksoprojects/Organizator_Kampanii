// Jeden zapis naraz. Zmiany wprowadzone podczas żądania trafiają do kolejnej wersji.
export function screenWriter({initialRev, read, send, status, delay=800}) {
  let rev=initialRev, counter=0, written=0, timer, pending, stopped=false
  const dirty=()=>counter!==written
  const changed=()=>{
    if(stopped)return
    counter++
    status('dirty')
    clearTimeout(timer)
    timer=setTimeout(()=>flush().catch(()=>{}),delay)
  }
  async function flush(){
    while(!stopped&&dirty()){
      clearTimeout(timer)
      // Po oczekiwaniu sprawdź stan ponownie. Kolejny zapis może obejmować
      // zmiany zrobione tuż po odpowiedzi na poprzednie żądanie.
      if(pending){await pending;continue}
      const at=counter
      try{
        status('saving')
        pending=send({rev,state:read()})
        const result=await pending
        rev=result.rev
        written=at
      }catch(err){
        if(!stopped)status('failed',err)
        throw err
      }finally{pending=null}
      if(!stopped&&!dirty())status('saved')
    }
  }
  return {changed,flush,dirty,revision:()=>rev,stop:()=>{stopped=true;clearTimeout(timer)}}
}
