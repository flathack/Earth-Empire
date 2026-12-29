import {portrait,portraitId} from './portraits.js'

// Group portraits are command targets. Aboard a boat the same portraits
// are informational only, since passengers are absent from world selection.
export function memberList(units,player){
  const first=units[0]
  if(!first||first.owner!==player)return []
  if(units.length===1)return first.transport?first.passengers??[]:[]
  return units.every(unit=>unit.owner===player)?units:[]
}

export function memberPanel(panel,page,lang,select){
  const de=lang==='de'
  const pageSize=4
  let offset=0,members=[],cargo=false,signature='',label
  const prev=document.createElement('button'),next=document.createElement('button')
  for(const [button,step] of [[prev,-1],[next,1]]){
    button.textContent=step<0?'‹':'›'
    button.title=step<0?(de?'Vorherige Einheiten':'Previous units'):(de?'Weitere Einheiten':'Next units')
    button.setAttribute('aria-label',button.title)
    button.onclick=()=>{
      offset+=step*pageSize
      draw()
      panel.querySelector('.member').focus({preventScroll:true})
    }
  }
  function draw(){
    signature=key()
    page.hidden=members.length<=pageSize
    if(!page.hidden)page.textContent=(offset/pageSize+1)+' / '+Math.ceil(members.length/pageSize)
    const items=[]
    for(let i=offset;i<Math.min(offset+pageSize,members.length);i++){
      const unit=members[i]
      const entry=document.createElement(cargo?'span':'button')
      entry.className='member'
      entry.dataset.id=unit.id
      entry.dataset.kind=portraitId(unit)
      entry.style.setProperty('--portrait',portrait(entry.dataset.kind))
      entry.style.setProperty('--health',Math.min(100,100*unit.hp/unit.maxHp)+'%')
      entry.title=label(unit)+' · '+unit.hp+' / '+unit.maxHp+' · '+(i+1)+'/'+members.length
      entry.setAttribute('aria-label',entry.title)
      if(cargo){
        entry.setAttribute('role','img')
        entry.tabIndex=0
      }else entry.onclick=()=>select(unit.id)
      items.push(entry)
    }
    prev.disabled=offset===0
    next.disabled=offset+pageSize>=members.length
    panel.replaceChildren(...(members.length>pageSize?[prev,...items,next]:items))
  }
  function key(){
    return [cargo,members.length,offset,...members.slice(offset,offset+pageSize)
      .map(e=>[e.id,portraitId(e),e.hp,e.maxHp].join(':'))].join('/')
  }
  return (units,player,name)=>{
    const current=memberList(units,player)
    const aboard=current.length>0&&units.length===1
    if(aboard!==cargo||current.length!==members.length||current.some((u,i)=>u.id!==members[i].id))offset=0
    cargo=aboard
    members=current
    label=name
    if(key()===signature)return
    panel.hidden=!members.length
    panel.setAttribute('aria-label',cargo?(de?'Passagiere':'Passengers'):(de?'Auswahl':'Selection'))
    draw()
  }
}
