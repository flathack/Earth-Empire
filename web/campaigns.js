import {stories} from './stories.js'
import {campaign,launch,resume} from './campaign.js'
import {mapView} from './scenario-map.js'
import {landscapes} from './map-labels.js'
const $=id=>document.getElementById(id)
const map=mapView($('chart'))
const rows=stories.map(book=>({book,state:campaign(book.id)}))
function button(container,title,note,select){
  const b=document.createElement('button'),small=document.createElement('small')
  b.textContent=title
  small.textContent=note
  b.append(small)
  b.onclick=select
  $(container).append(b)
  return b
}
function active(container,n){
  Array.from($(container).children,(b,i)=>b.setAttribute('aria-pressed',String(i===n)))
}
function bookAt(n){
  const {book,state}=rows[n],id=book.id
  history.replaceState(null,'','?story='+id)
  active('books',n)
  $('story').textContent=book.title
  $('era').textContent=book.era
  $('prologue').textContent=book.summary
  $('chapters').replaceChildren()
  function show(i){
    const s=state.pack.chapters[i]
    active('chapters',i)
    map.redraw(s)
    const seconds=s.rules.at(-1).at/10
    $('detail').textContent=landscapes.de[s.terrain]+' · '+Math.floor(seconds/60)+'∶'+String(seconds%60).padStart(2,'0')+' min'
    $('title').textContent=s.title
    $('intro').textContent=s.objective
    $('tasks').replaceChildren()
    for(const r of s.rules){
      if(r.then!=='goal')continue
      const li=document.createElement('li')
      li.textContent=r.text
      $('tasks').append(li)
    }
    $('play').onclick=()=>launch(state.pack,i,id)
    $('resume').hidden=!state.room||i!==state.index
    $('resume').onclick=()=>resume(state,id)
  }
  for(const [i,s] of state.pack.chapters.entries()){
    const mark=i>=state.open?'Gesperrt':i<state.completed?'Erledigt':'Offen'
    button('chapters',(i+1)+' · '+s.title,mark,()=>show(i)).disabled=i>=state.open
  }
  show(state.open-1)
}
for(const [i,{book,state}] of rows.entries()){
  button('books',book.title,(state.completed??0)+' / '+book.rows.length,()=>bookAt(i))
}
const id=new URLSearchParams(location.search).get('story')
bookAt(Math.max(0,stories.findIndex(s=>s.id===id)))
