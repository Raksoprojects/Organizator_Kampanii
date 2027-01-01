import {dialog,esc,icon} from './common.js'
import {branchIds,breadcrumbs} from './collection-model.js'

const symbols=[
  ['folder','Folder'],['book-open','Księga'],['map','Mapa'],['users','Postacie'],
  ['scroll','Zwój'],['flag','Chorągiew'],['castle','Twierdza'],['gem','Klejnot'],
  ['key-round','Klucz'],['swords','Miecze'],['compass','Kompas'],['feather','Pióro']
]

function newId(){
  return crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte=>byte.toString(16).padStart(2,'0')).join('')
}

export function folderDialog({folders,folder,parent='',entries=[],save}){
  const id=folder?.id??newId()
  const branch=folder?branchIds(folders,id):new Set()
  const paths=folders.map(f=>breadcrumbs(folders,f.id))
  const height=Math.max(1,...paths.filter(path=>branch.has(path.at(-1).id)).map(path=>
    path.length-path.findIndex(f=>f.id===id)))
  const options=paths.filter(path=>!branch.has(path.at(-1).id))
    .map(path=>`<option value="${esc(path.at(-1).id)}" ${path.length+height>12?'disabled':''}>${
      esc(path.map(f=>f.title).join(' › '))}</option>`).join('')
  const d=dialog(folder?'Edytuj kategorię':'Nowa kategoria',`<form class="stack collection-form">
    <label>Nazwa kategorii
      <input name="title" value="${esc(folder?.title)}" placeholder="Np. Podróż do Altdorfu" maxlength="100" required autofocus>
    </label>
    <label>Kategoria nadrzędna
      <select name="parent"><option value="">Poziom główny</option>${options}</select>
    </label>
    <fieldset><legend>Ikona</legend>
      <div class="collection-icons">${symbols.map(([key,label])=>`
        <label title="${label}"><input type="radio" name="icon" value="${key}" aria-label="${label}"
          ${key===(folder?.icon??'folder')?'checked':''}>
          <span>${icon(key)}</span></label>`).join('')}
      </div>
    </fieldset>
    <label>Opis (opcjonalny)
      <textarea name="description" rows="3" maxlength="1200">${esc(folder?.description)}</textarea>
    </label>
    <p class="error" role="alert"></p>
    <div class="row end">
      <button type="button" data-cancel>Anuluj</button>
      <button class="primary" type="submit">${folder?'Zapisz':'Utwórz kategorię'}</button>
    </div>
  </form>`)
  const form=d.querySelector('form'),fields=form.elements
  const error=form.querySelector('[role=alert]'),close=d.querySelector('[data-close]')
  fields.parent.value=folder?.parent??parent
  const depthWarning='Spis może mieć do 12 poziomów. Wybierz kategorię wyżej w drzewie.'
  if(fields.parent.selectedOptions[0]?.disabled)error.textContent=depthWarning
  fields.parent.onchange=()=>{error.textContent=''}
  form.querySelector('[data-cancel]').onclick=()=>d.close()
  d.oncancel=e=>{if(form.inert)e.preventDefault()}
  form.onsubmit=async e=>{
    e.preventDefault()
    if(form.inert)return
    const title=fields.title.value.trim()
    if(!title){
      error.textContent='Podaj nazwę kategorii.'
      fields.title.focus()
      return
    }
    if(fields.parent.selectedOptions[0]?.disabled){
      error.textContent=depthWarning
      fields.parent.focus()
      return
    }
    form.inert=close.disabled=true
    error.textContent=''
    try{
      await save({id,title,parent:fields.parent.value,icon:fields.icon.value,
        description:fields.description.value.trim(),entries:[...(folder?.entries??entries)]})
      d.close()
    }catch(err){
      form.inert=close.disabled=false
      error.textContent=err.message||'Nie udało się zapisać kategorii.'
    }
  }
  return d
}
