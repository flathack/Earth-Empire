// Display only. The authoritative state arrives with the selected soldiers.
const behaviours={
  retaliate:['Gegenwehr','Retaliate','Bei einem Angriff zurückschlagen.','Fight back when attacked.'],
  scout:['Spähen','Scout','Nur auf Befehl angreifen. Bei Beschuss zurückweichen.','Attack only on orders. Retreat when attacked.'],
  stand:['Stellung halten','Stand ground','Gegner in Waffenreichweite angreifen, ohne sie zu verfolgen.','Attack enemies in range without pursuing them.'],
  guard:['Wache halten','Guard','Gegner abfangen und zum Wachposten zurückkehren.','Intercept nearby enemies and return to the post.'],
  aggressive:['Aggressiv','Aggressive','Sichtbare Gegner angreifen und bis zum Sichtverlust verfolgen.','Attack and pursue enemies while they remain in sight.']
}

export function automaticLabel(kind,lang){
  if(kind==='scout')return lang==='de'?'Rückzug':'Retreat'
  return behaviours[kind][lang==='de'?0:1]
}

export function selectedBehaviour(units){
  if(!units.length||!units.every(e=>e.type==='soldier'))return null
  const first=units[0].behaviour??'retaliate'
  return units.every(e=>(e.behaviour??'retaliate')===first)?first:'mixed'
}

// The badge follows the confirmed order. The native picker keeps keyboard
// navigation and the existing formation shortcut on desktop and touch.
const badges=['retaliate','scout','stand','guard','aggressive','mixed',
  'short','long','loose','staggered','deep','shallow','circle','outward']
export function tacticalPicker(select,kind){
  const label=document.createElement('label')
  label.className='tactical-picker'
  label.style.setProperty('--badge-x',100*badges.indexOf(kind)/(badges.length-1)+'%')
  label.append(select)
  return label
}

export function behaviourPicker(value,lang,send,key){
  const select=document.createElement('select')
  select.id='behaviour'
  const i=lang==='de'?0:1
  const label=i?'Unit behaviour':'Einheitenverhalten'
  select.setAttribute('aria-label',label)
  if(value==='mixed'){
    select.add(new Option(i?'Mixed behaviour':'Gemischtes Verhalten','',true,true))
    select.options[0].disabled=true
  }
  for(const [kind,text] of Object.entries(behaviours)){
    const option=new Option(text[i],kind,false,kind===value)
    option.title=text[i+2]
    select.add(option)
  }
  const hint=behaviours[value]?.[i+2]??(i?'Set behaviour for all selected soldiers.':'Verhalten für alle gewählten Soldaten festlegen.')
  select.title=label+' · '+key+' · '+hint
  select.setAttribute('aria-description',hint)
  select.onchange=()=>{
    send('behaviour',{kind:select.value})
    select.blur()
  }
  return tacticalPicker(select,value)
}
