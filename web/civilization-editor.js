import {reconHint,reconPreset} from './recon.js'
import {palisadesPreset,palisadesHint} from './palisades.js'
import {flamingPreset,flamingHint} from './flaming.js'
import {camouflageWait,camouflageHint} from './camouflage.js'
import {emissaryRadius,emissaryHint} from './emissaries.js'
import {insurancePreset,insuranceHint} from './insurance.js'
import {expansionist,expansionHint,explorationPreset,explorationHint} from './civic.js'
import {advancedMining,miningHint} from './mining.js'
import {kernel} from './kernel.js'
import {epochs} from './epochs.js'
import {metallurgyPreset} from './metallurgy.js'
import {metallurgyHint} from './production-hud.js'
import {hasBonus,toggleBonus,bonuses,budget,choiceVersion,points,presetChoice,presets,soloMode,validChoice} from './civilizations.js'

const $=id=>document.getElementById(id)
const english=document.documentElement.lang==='en'
const say=(de,en)=>english?en:de
const title=(p,i)=>presets[p][i-1][english?1:0]
const button=(text,action)=>{
  const el=document.createElement('button')
  el.type='button'
  el.textContent=text
  el.onclick=action
  return el
}

export function civilizationEditor(emit,previewCitizens){
  const dialog=$('civilization'),list=$('civ-list'),summary=$('civ-summary')
  const apply=$('civ-apply'),slots=$('civ-slots'),presetsMenu=$('civ-presets')
  const storage=$('civ-storage'),note=$('civ-note'),choices=$('civ-choices')
  let settings,seat,choice,accept,frame,portraitGroup
  const preview=$('civ-preview'),canvas=$('civ-figures'),age=$('civ-age')
  $('civ-age-label').textContent=say('Vorschauepoche','Preview age')
  const follow=$('civ-follow')
  let manualAge
  $('civ-follow-label').textContent=say('Gewänder vergleichen','Compare costumes')
  follow.onchange=()=>{
    if(follow.checked)manualAge=age.value
    else age.value=manualAge
    draw()
  }
  function draw(){
    cancelAnimationFrame(frame)
    if(preview.hidden)return
    $('civ-variants').textContent=say('Andere Bürger','Other citizens')+' · '+(portraitGroup+1)+'/4'
    const heritage=kernel.civ_wardrobe(choice.profile==='AoC',choice.preset)
    let firstCostume
    for(const option of age.options){
      const specific=kernel.figure_textile(heritage,Number(option.value))
      if(specific&&!firstCostume)firstCostume=option.value
      option.text=option.dataset.label+(specific?say(' · Gewand',' · Costume'):'')
    }
    if(follow.checked&&firstCostume)age.value=firstCostume
    frame=requestAnimationFrame(()=>{
      if(!dialog.open)return
      const epoch=Number(age.value)
      canvas.setAttribute('aria-label',title(settings.profile,choice.preset)+' · '+epochs[epoch][english?'en':'de'])
      previewCitizens(canvas,choice,seat,epoch,portraitGroup)
    })
  }
  for(const [id,step,label] of [
    ['civ-prev',-1,say('Vorheriges Volk','Previous civilization')],
    ['civ-next',1,say('Nächstes Volk','Next civilization')]
  ]){
    const arrow=$(id)
    arrow.setAttribute('aria-label',label)
    arrow.title=label
    arrow.onclick=()=>{
      const count=presetsMenu.length
      presetsMenu.selectedIndex=(presetsMenu.selectedIndex+step+count)%count
      presetsMenu.onchange()
      list.scrollTop=0
    }
  }
  age.onchange=()=>{follow.checked=false;draw()}
  $('civ-variants').onclick=()=>{portraitGroup=(portraitGroup+1)%4;draw()}
  dialog.addEventListener('close',()=>cancelAnimationFrame(frame))
  $('civ-points').max=budget
  const slotKey=()=>'earth:civ:1:'+settings.profile+':'+slots.value
  $('civ-close').onclick=()=>dialog.close()
  $('civ-close').textContent=say('Zurück','Back')
  $('civ-save').textContent=say('Speichern','Save')
  $('civ-load').textContent=say('Laden','Load')
  apply.textContent=say('Übernehmen','Apply')
  for(let i=1;i<=3;i++)slots.add(new Option(say('Entwurf ','Draft ')+i,i))
  slots.setAttribute('aria-label',say('Lokaler Entwurf','Local draft'))
  $('civ-save').onclick=()=>{
    if(!validChoice(settings,choice))return
    try{
      localStorage.setItem(slotKey(),JSON.stringify(choice))
      note.textContent=say('In diesem Browser gespeichert.','Saved in this browser.')
    }catch{note.textContent=say('Speichern fehlgeschlagen.','Could not save.')}
  }
  $('civ-load').onclick=()=>{
    try{
      const data=JSON.parse(localStorage.getItem(slotKey()))
      if(!validChoice(settings,data))throw Error()
      choice=data
      refresh()
      note.textContent=say('Entwurf geladen.','Draft loaded.')
    }catch{note.textContent=say('Kein gültiger Entwurf in diesem Platz.','No valid draft in this slot.')}
  }
  apply.onclick=()=>{
    if(!validChoice(settings,choice))return
    accept(choice)
    dialog.close()
  }
  function refresh(){
    const spent=points(choice.mask),custom=settings.civilizations==='custom'
    summary.textContent=spent+' / '+budget+say(' Punkte',' points')
    $('civ-points').value=spent
    apply.disabled=$('civ-save').disabled=!validChoice(settings,choice)
    note.textContent=custom?say('Gruppenaufschlag ab dem zweiten Bonus, außer bei „Allgemein“.','Each additional bonus in a group costs extra, except in General.'):
      flamingPreset(choice.profile,choice.preset)?flamingHint(english?'en':'de'):
      metallurgyPreset(choice.profile,choice.preset)?metallurgyHint(english?'en':'de'):
      camouflageWait(choice.profile,choice.preset)?camouflageHint(english?'en':'de'):
      emissaryRadius(choice.profile,choice.preset)?emissaryHint(english?'en':'de'):
      insurancePreset(choice.profile,choice.preset)?insuranceHint(english?'en':'de'):
      explorationPreset(choice.profile,choice.preset)?explorationHint(english?'en':'de'):
      expansionist(choice.profile,choice.preset,3)?expansionHint(english?'en':'de'):
      reconPreset(choice.profile,choice.preset)?reconHint(english?'en':'de'):
      palisadesPreset(choice.profile,choice.preset)?palisadesHint(english?'en':'de'):
      advancedMining(choice.profile,choice.preset)?miningHint(english?'en':'de'):
      say('Dieses Volk erhält die angezeigten Boni.','This civilization receives the bonuses shown.')
    list.classList.toggle('preset',!custom)
    if(!custom)presetsMenu.value=String(choice.preset)
    for(const row of list.querySelectorAll('button')){
      const id=Number(row.value),picked=hasBonus(choice.mask,id)
      row.setAttribute('aria-pressed',String(picked))
      const next=points(toggleBonus(choice.mask,id))
      row.disabled=!custom||!picked&&next>budget
      row.lastChild.textContent=custom?(picked?'−':'+')+Math.abs(next-spent):(picked?'✓':'')
      if(custom)row.title=picked?say('Zurückerhaltene Punkte','Refunded points'):say('Kosten in Punkten','Cost in points')
    }
  }
  function open(i,current,rules,onApply){
    settings=rules
    accept=onApply
    seat=i
    const custom=settings.civilizations==='custom'
    choice=current??presetChoice(settings.profile,custom?0:1)
    $('civ-title').textContent=(custom?say('Entwurf','Custom design'):say('Volk wählen','Choose civilization'))+say(' · Platz ',' · Seat ')+(i+1)+' · '+settings.profile
    storage.hidden=!custom
    $('civ-browse').hidden=custom
    presetsMenu.hidden=custom
    preview.hidden=custom
    follow.checked=false
    portraitGroup=0
    if(!custom){
      const start=settings.startEpoch||Number($('lobby').querySelector('[name=startEpoch]').value)||3
      age.replaceChildren()
      for(let n=1;n<=(settings.profile==='AoC'?15:14);n++){
        const label=epochs[n][english?'en':'de']+(n===start?' · Start':'')
        const option=new Option(label,n,false,n===start)
        option.dataset.label=label
        age.add(option)
      }
    }
    presetsMenu.setAttribute('aria-label',say('Volk','Civilization'))
    presetsMenu.replaceChildren()
    if(!custom)for(const [i] of presets[settings.profile].entries()){
      const id=i+1
      presetsMenu.add(new Option(title(settings.profile,id),id))
    }
    presetsMenu.onchange=()=>{
      choice=presetChoice(settings.profile,Number(presetsMenu.value))
      draw()
      refresh()
    }
    list.replaceChildren()
    // Display groups need not be consecutive in the persistent mask.
    for(const [ids,label] of [
      [[0,1,2,3,4,5,69],say('Wirtschaft','Economy')],
      [[6,7,8,9,11,87],say('Bürger und Fischerboote','Citizens and fishing boats')],
      [[12,13,14,15,16,17,18],say('Fußschützen','Foot archers')],
      [[19,20,21,22,23,24,25],say('Berittene Fernkämpfer','Ranged cavalry')],
      [[26,27,28,29,30,31,32],say('Fernkampfinfanterie','Ranged infantry')],
      [[10,70,71],say('Allgemein','General')],
      [[33,34,35,36,37,38],say('Schwertinfanterie','Sword infantry')],
      [[39,40,41,42,43,44],say('Speerinfanterie','Spear infantry')],
      [[88,89,90,91,92,93],say('Schwertreiter und Kriegselefanten','Sword cavalry and war elephants')],
      [[94,95,96,97,98,99],say('Speerreiter','Spear cavalry')],
      [[45,46,47,48,49,50,51],say('Belagerung und Flugabwehr','Siege and air defense')],
      [[52,53,54,55,56,57,58],say('Feldgeschütze und Panzerabwehr','Field guns and anti-tank weapons')],
      [[59,60,61,62,63],say('Priester','Priests')],
      [[64,65,66,67,68],say('Propheten','Prophets')],
      [[72,73,74,75,76,77],say('Fregatten und Kreuzer','Frigates and cruisers')],
      [[78,79,80,81],say('Transportboote','Transports')],
      [[82,83,84,85,86],say('Gebäude, Mauern und Türme','Buildings, walls and towers')]
    ]){
      const section=document.createElement('div')
      const heading=document.createElement('h3')
      heading.textContent=label
      section.append(heading)
      for(const id of ids){
        const b=bonuses[id]
        const row=button(b[english?'en':'de'],()=>{
          const mask=toggleBonus(choice.mask,b.id)
          choice={...choice,mask,version:choiceVersion(mask)}
          refresh()
        })
        row.value=b.id
        const effect=document.createElement('span')
        effect.textContent=(b.discount?'−':'+')+b.percent+' %'
        row.append(effect,document.createElement('small'))
        section.append(row)
      }
      list.append(section)
    }
    refresh()
    dialog.showModal()
    draw()
    list.scrollTop=0
    if(!custom)presetsMenu.focus()
  }
  function sync(lobby,player,settings){
    const managed=lobby.roles.map((role,i)=>role==='human'&&i===player||role==='computer'&&player===0)
    if(dialog.open&&(!managed[seat]||lobby.ready[player]))dialog.close()
    choices.replaceChildren()
    choices.hidden=!settings.civilizations||!managed.some(Boolean)
    if(choices.hidden)return false
    for(const [i,allowed] of managed.entries()){
      if(!allowed)continue
      const value=lobby.choices[i]
      const text=value?(value.preset?title(settings.profile,value.preset):points(value.mask)+' / '+budget):
        say('Volk wählen','Choose civilization')
      const edit=button((i===player?say('Meine Wahl','My choice'):say('Computer ','Computer ')+(i+1))+' · '+text,()=>open(i,value,settings,
        choice=>emit({type:'civilization',seat:i,choice})))
      edit.dataset.seat=i
      edit.disabled=lobby.ready[player]
      choices.append(edit)
    }
    return managed.some((allowed,i)=>allowed&&!lobby.chosen[i])
  }
  const mode=$('solo-civ-mode'),profile=$('lobby').querySelector('[name=profile]')
  const seats=$('solo-civ-choices'),start=$('solo')
  let picks
  function reset(first=null){
    picks=[first,null]
    seats.replaceChildren()
    start.disabled=!!mode.value
    const rules={profile:profile.value,civilizations:mode.value||'preset'}
    const count=presets[rules.profile].length
    mode.querySelector('[value=preset]').textContent=count+say(' Völker',' civilizations')
    if(!mode.value){
      const choose=button(say('Mein Volk wählen','Choose my civilization')+' · '+count,()=>{
        open(0,null,rules,value=>{
          mode.value='preset'
          reset(value)
          seats.querySelector('[data-seat="1"]').focus()
        })
      })
      choose.id='solo-pick'
      seats.append(choose)
      return
    }
    const roll=button(say('Anderes Volk für den Computer auslosen','Draw a different civilization for the computer'),()=>{
      const available=presets[rules.profile].map((_,i)=>i+1).filter(id=>!picks.some(p=>p?.preset===id))
      const id=available[Math.floor(Math.random()*available.length)]
      picks[1]=presetChoice(rules.profile,id)
      seats.querySelector('[data-seat="1"]').textContent='Computer · '+title(rules.profile,id)
      start.disabled=soloMode(rules.profile,picks)!==rules.civilizations
    })
    roll.id='solo-roll'
    roll.disabled=!first
    for(const [i,name] of [say('Ich','Me'), 'Computer'].entries()){
      const label=value=>name+' · '+(value?(value.preset?title(rules.profile,value.preset):points(value.mask)+' / '+budget):
        mode.value==='custom'?say('Entwerfen','Design'):say('Volk wählen','Choose civilization'))
      const edit=button(label(picks[i]),()=>{
        open(i,picks[i],rules,value=>{
          picks[i]=value
          roll.disabled=!picks[0]
          edit.textContent=label(value)
          start.disabled=soloMode(rules.profile,picks)!==rules.civilizations
        })
      })
      edit.dataset.seat=i
      seats.append(edit)
    }
    if(mode.value==='preset')seats.append(roll)
  }
  profile.addEventListener('change',()=>reset())
  mode.onchange=()=>reset()
  reset()
  return {sync,close:()=>dialog.close(),soloChoices:()=>mode.value?picks:undefined}
}
