// The server computes eligible pads and validates the whole group again at launch.
export function boardingPanel({panel,execute,t,kinds,materials,art}){
  const count=panel.querySelector('legend'),list=panel.querySelector('div')
  const cost=panel.querySelector('small'),help=panel.querySelector('output')
  const selected=new Map(),buttons=new Map()
  let leader,policy,stock,ready
  function reset(){
    if(leader==null&&panel.hidden)return
    selected.clear()
    buttons.clear()
    list.replaceChildren()
    leader=null
    panel.hidden=true
  }
  // The frame stream updates ten times per second. Keep focus and avoid
  // repeatedly announcing unchanged text to screen readers.
  function write(element,value){
    if(element.textContent!==value)element.textContent=value
  }
  function refresh(){
    const price=Object.keys(materials).filter(key=>policy.cost[key]>0).map(key=>[key,policy.cost[key]])
    const missing=price.filter(([key,n])=>stock[key]<n)
    const outside=[...selected.keys()].filter(id=>!ready.has(id))
    const reason=outside.length?t('Außer Reichweite · ','Out of range · ')+outside.join(', ')+
      ' · '+policy.range+' m':missing.length?t('Es fehlen ','Missing ')+
      missing.map(([key,n])=>(n-stock[key])+' '+materials[key]).join(' + '):''
    execute.disabled=!!reason
    write(count,t('Passagiere','Passengers')+' · '+selected.size+' / '+policy.capacity)
    write(cost,t('Pro Flug · ','Per flight · ')+price.map(([key,n])=>n+' '+materials[key]).join(' + '))
    for(const [id,button] of buttons){
      const chosen=selected.has(id)
      button.setAttribute('aria-pressed',String(chosen))
      button.disabled=id===leader||(!chosen&&selected.size>=policy.capacity)
      button.classList.toggle('outside',!ready.has(id))
    }
    const active=list.querySelector('button:hover,button:focus-visible')
    write(help,reason||active?.title||t('Mitreisende auswählen','Select companions'))
    help.classList.toggle('warning',!!reason)
  }
  function sync(unit,units,config,resources){
    if(leader!==unit.id){
      reset()
      leader=unit.id
      selected.set(leader,unit.kind)
    }
    policy=config
    stock=resources
    panel.hidden=false
    ready=new Map(units.filter(u=>u.pad!=null).map(u=>[u.id,u]))
    // Keep unavailable selections visible. Never silently send a smaller group.
    const options=new Map(selected)
    for(const [id,u] of ready)options.set(id,u.kind)
    for(const [id,button] of buttons)if(!options.has(id)){
      button.remove()
      buttons.delete(id)
    }
    for(const [id,kind] of options){
      let button=buttons.get(id)
      if(!button){
        button=document.createElement('button')
        button.type='button'
        button.dataset.passenger=id
        button.textContent=id
        button.style.setProperty('--art',art(kind))
        button.onclick=()=>{
          if(selected.has(id))selected.delete(id)
          else selected.set(id,kind)
          refresh()
        }
        buttons.set(id,button)
        list.append(button)
      }
      const pad=ready.get(id)?.pad
      const label=kinds[kind]+' '+id+(pad==null?'':' · '+kinds.Launchpad+' '+pad)
      if(label!==button.title)button.title=button.ariaLabel=label
    }
    refresh()
  }
  for(const event of ['pointerover','pointerleave','focusin','focusout'])list.addEventListener(event,()=>{
    if(!panel.hidden)refresh()
  })
  return {sync,reset,passengers:()=>panel.hidden||execute.disabled?[]:[...selected.keys()]}
}
