import {language,say} from './locale.js'
import {ui,translated,setupPage} from './story-ui.js'
import {chapterText} from './story-text.js'
import {checkCampaign,example,rule,template} from './scenarios.js'
import {campaign,launch,saveCampaign,resume} from './campaign.js'
import {landscapes,mapSizes} from './map-labels.js'
import {epochs} from './epochs.js'
import {mapView} from './scenario-map.js'
import {globeEditor} from './globe-editor.js'
import {checkGlobe} from './globe-scenario.js'

const $=id=>document.getElementById(id)
const map=mapView($('terrain'))
const kinds={area:'Gebiet',soldier:'Soldat',villager:'Bürger',tree:'Baum',berries:'Beeren',gold:'Gold',iron:'Eisen',stone:'Stein'}
const conditions={time:'Zeit erreicht',enter:'Eigene Einheiten im Gebiet',clear:'Gebiet ohne Gegner',
  food:'Nahrung',wood:'Holz',houses:'Fertige Wohnhäuser',citizens:'Bürger'}
const effects={message:'Nachricht',camera:'Kamerafahrt',reinforce:'Verstärkung',raid:'Gegnerischer Soldat',
  wood:'Holz gutschreiben',food:'Nahrung gutschreiben',victory:'Sieg',defeat:'Niederlage'}
const indexed=labels=>Object.fromEntries(labels.map((label,i)=>[i,label]))
let pack,index=0,tab=0,open=1,dirty=false,samples=[],resumable=false
const shown=i=>chapterText({pack,samples},i)
let presentation,shape='rectangle'
const globe=globeEditor(note)
function setShape(next){
  shape=next
  $('shape').value=next
  const round=next==='globe'
  $('map-panel').hidden=$('form-panel').hidden=round
  $('globe-map').hidden=$('globe-form').hidden=!round
  $('resume').hidden=round||!resumable
  $('play').disabled=!round&&index>=open
  const url=new URL(location.href)
  if(round)url.searchParams.set('shape','globe')
  else url.searchParams.delete('shape')
  history.replaceState(null,'',url)
}
function shownValue(record,key){
  const scene=pack.chapters[index]
  if(record===scene)return presentation[key]
  for(const field of ['players','areas','rules']){
    const i=scene[field].indexOf(record)
    if(i!==-1)return presentation[field][i][key]
  }
  return record[key]
}
function note(text,bad=false){
  $('status').textContent=ui(text)
  $('status').classList.toggle('bad',bad)
}
function guard(fn){
  try{return fn()}catch(error){note(error.message,true)}
}
function edit(){
  dirty=true
  open=1
  resumable=false
  $('resume').hidden=true
  note('Ungespeichert · Geänderte Kampagnen beginnen in Kapitel 1.')
  guard(()=>{map.redraw(shown(index));checkCampaign(pack)})
  navigation()
}
function options(select,entries,value){
  select.replaceChildren()
  for(const [id,title] of Object.entries(entries))select.add(new Option(title,id))
  if(value!==undefined)select.value=String(value)
}
function node(tag,parent,text){
  const n=document.createElement(tag)
  if(text!==undefined)n.textContent=ui(text)
  parent.append(n)
  return n
}
const row=parent=>{
  const n=node('div',parent)
  n.className='row'
  return n
}
function button(parent,text,action){
  const b=node('button',parent,text)
  b.onclick=action
  return b
}
function field(parent,title,record,key,choices,after){
  const label=node('label',parent,title),n=node(choices?'select':'input',label)
  n.name=key
  const numeric=typeof record[key]==='number'
  if(choices){
    const raw=['side','area','target','size','age'].includes(key)
    options(n,raw?choices:translated(choices),record[key])
  }
  else{
    if(numeric){n.type='number';n.step='any'}
    n.value=shownValue(record,key)
  }
  n.onchange=()=>{
    const old=record[key]
    if(numeric&&n.value===''){n.value=old;return}
    record[key]=numeric?Number(n.value):n.value
    after?.(old)
    edit()
    if(after)render()
  }
  return n
}
function navigation(){
  const s=pack.chapters[index]
  presentation=shown(index)
  options($('chapter'),indexed(pack.chapters.map((c,i)=>(i+1)+' · '+shown(i).title+(i>=open?say(' · gesperrt',' · locked'):''))),index)
  $('play').disabled=shape!=='globe'&&index>=open
  $('remove').disabled=pack.chapters.length<2
  $('new').disabled=pack.chapters.length>=12
  options($('side'),indexed(presentation.players.map(p=>p.name)),$('side').value||0)
  $('side-label').hidden=!['soldier','villager'].includes($('tool').value)
}
function load(state){
  pack=state.pack;open=state.open
  samples=state.samples?.slice()??pack.chapters.map(()=>null)
  index=state.index??0
  tab=0
  resumable=!!state.room
  $('resume').hidden=!resumable||shape==='globe'
  $('resume').onclick=()=>resume(state)
  render()
  readyNote()
}
function readyNote(){
  note(say((open===1?'Kapitel 1':'Kapitel 1 bis '+open)+' spielbar · Ein Sieg öffnet das nächste Kapitel.',
    (open===1?'Chapter 1':'Chapters 1 to '+open)+' available · Win to unlock the next chapter.'))
}
function render(){
  navigation()
  const s=pack.chapters[index],form=$('fields')
  form.replaceChildren()
  $('tabs').replaceChildren()
  for(const [i,name] of ['Start','Gebiete','Objekte','Regeln'].entries()){
    const b=button($('tabs'),name,()=>{tab=i;render()})
    b.setAttribute('aria-pressed',String(tab===i))
  }
  if(!tab){
    field(form,'Kapitelname',s,'title')
    field(form,'Ziel im Spiel',s,'objective')
    const age=row(form)
    field(age,'Profil',s,'profile',{EE:'EE',AoC:'AoC'},()=>{if(s.profile==='EE')s.age=Math.min(s.age,14)})
    field(age,'Startepoche',s,'age',Object.fromEntries(epochs.flatMap((e,i)=>e&&(s.profile==='AoC'||i<=14)?[[i,i+' · '+e[language]]]:[])))
    if(s.version===4)for(const control of age.querySelectorAll('select'))control.disabled=true
    const terrain=row(form)
    field(terrain,'Landschaft',s,'terrain',{'-1':'Flusswacht',...indexed(landscapes[language])},()=>{
      if(s.terrain===-1)s.size=s.seed=0
    })
    if(s.terrain!==-1){
      field(terrain,'Größe',s,'size',indexed(mapSizes[language]))
      field(terrain,'Startwert',s,'seed')
    }
    node('h2',form,'Spieler und Vorräte')
    for(const [i,p] of s.players.entries()){
      const line=row(form)
      field(line,i?'Computer':'Eigener Platz',p,'name')
      field(line,'Nahrung',p,'food')
      field(line,'Holz',p,'wood')
      if(s.version===4){
        p.gold??=0
        field(line,'Gold',p,'gold')
      }
    }
    node('p',form,'Für weitere Gebiete und Objekte oben ein Werkzeug wählen und auf die Karte klicken. Die Startlager folgen der Landschaft.')
  }else{
    const list=[null,s.areas,s.objects,s.rules][tab]
    if(tab===3){
      node('p',form,'10 Takte entsprechen einer Sekunde. Bedingungen gelten ab dem angegebenen Takt. Bei Wiederholung mindestens 10 Takte Abstand wählen.')
      button(form,'+ Regel',()=>{s.rules.push(rule({then:'message',text:ui('Nachricht')}));edit();render();form.lastChild.scrollIntoView()})
    }else node('p',form,'Zum Hinzufügen das Werkzeug über der Karte wählen und auf die gewünschte Position klicken.')
    for(const [i,item] of list.entries()){
      const card=node('article',form),line=row(card)
      node('b',line,ui(['','Gebiet','Objekt','Regel'][tab])+' '+(i+1))
      if(item.kind!=='consul')button(line,'Entfernen',()=>{list.splice(i,1);edit();render()})
      if(tab===3){ruleFields(card,s,item);continue}
      const top=row(card)
      if(tab===1){
        field(top,'Kennung',item,'id',null,old=>{
          for(const r of s.rules)for(const k of ['area','target'])if(old&&r[k]===old)r[k]=item.id
        })
        field(top,'Radius in m',item,'r')
      }else{
        const {area,...objects}=kinds
        if(item.kind==='consul')node('b',top,'Julius Caesar')
        else field(top,'Typ',item,'kind',objects,()=>{item.side=['villager','soldier'].includes(item.kind)?Math.max(item.side,0):-1})
        if(item.kind!=='consul'&&item.side!==-1)field(top,'Spieler',item,'side',indexed(presentation.players.map(p=>p.name)))
      }
      const coordinates=row(card)
      field(coordinates,'X',item,'x')
      field(coordinates,'Z',item,'z')
    }
  }
  guard(()=>map.redraw(presentation))
}
function ruleFields(card,s,r){
  const timing=row(card)
  field(timing,'Ab Takt',r,'at')
  field(timing,'Anzahl',r,'count')
  field(timing,'Abstand in Takten',r,'period')
  const condition=row(card)
  const areas=Object.fromEntries([['',ui('Gebiet wählen')],...s.areas.map((a,i)=>[a.id,presentation.areas[i].id])])
  const extra={goals:'Erreichte Teilziele',research:'Neue Forschungen',barracks:'Kasernen',temples:'Tempel',
    soldiers:'Soldaten',hospitals:'Hospitäler',granaries:'Kornspeicher',defeated:'Ausgeschaltete Gegner aus der Startliste'}
  field(condition,'Bedingung',r,'when',s.version===2||s.version===4?{...conditions,...extra}:conditions,()=>{r.area='';r.need=1})
  if(['enter','clear'].includes(r.when))field(condition,'Gebiet',r,'area',areas)
  if(!['time','clear'].includes(r.when))field(condition,'Mindestens',r,'need')
  const action=row(card)
  field(action,'Effekt',r,'then',s.version===2||s.version===4?{...effects,goal:'Teilziel'}:effects,()=>{r.target='';r.text=r.then==='goal'?ui('Teilziel'):r.then==='message'?ui('Nachricht'):''})
  if(r.then==='message'||r.then==='goal')field(card,'Text',r,'text')
  if(['camera','reinforce','raid'].includes(r.then))field(action,'Ziel',r,'target',areas)
  if(['wood','food'].includes(r.then))field(action,'Menge',r,'value')
}

function tools(){
  options($('tool'),translated(kinds),$('tool').value||'area')
}
setupPage(()=>{
  tools()
  render()
  if(shape==='globe'){globe.render();globe.open()}
  else if(dirty)edit()
  else readyNote()
})
tools()
$('shape').onchange=()=>{
  setShape($('shape').value)
  if(shape==='globe')globe.open()
  else if(dirty)note('Ungespeichert · Geänderte Kampagnen beginnen in Kapitel 1.')
  else readyNote()
}
$('tool').onchange=navigation
$('terrain').onpointermove=e=>{
  const {x,z}=map.point(e)
  $('coords').textContent=x.toFixed(2)+' / '+z.toFixed(2)+' m'
}
$('terrain').onclick=e=>{
  const s=pack.chapters[index],kind=$('tool').value,p=map.point(e)
  if(kind==='area'){
    let n=1
    while(s.areas.some(a=>a.id===say('Ort ','Site ')+n))n++
    s.areas.push({...p,id:say('Ort ','Site ')+n,r:3})
    tab=1
  }else{
    s.objects.push({...p,kind,side:['villager','soldier'].includes(kind)?Number($('side').value):-1})
    tab=2
  }
  edit();render()
}
$('chapter').onchange=()=>{index=Number($('chapter').value);tab=0;render()}
$('fresh').onclick=()=>{
  if(shape==='globe'){
    if(!globe.dirty||confirm(ui('Ungespeicherte Änderungen ersetzen?')))globe.fresh()
    return
  }
  if(dirty&&!confirm(ui('Ungespeicherte Änderungen ersetzen?')))return
  const scene=template()
  scene.title=say('Meine Karte','My map')
  scene.objective=say('Erreiche zehn Bürger.','Reach ten citizens.')
  scene.players[0].name=say('Spieler','Player')
  scene.players[1].name=say('Computer','Computer')
  scene.areas=[]
  scene.objects=[]
  scene.rules=[rule({when:'citizens',need:10})]
  load({pack:{version:1,chapters:[scene]},open:1})
  edit()
  note(say('Wähle die Landschaft und setze Objekte auf die Karte. Speichern oder Spielen ersetzt den lokalen Entwurf.',
    'Choose terrain and place objects on the map. Saving or playing replaces the local draft.'))
  $('fields').querySelector('[name=title]').select()
}
$('new').onclick=()=>{
  const fresh=template()
  pack.chapters.push({...chapterText({pack:{chapters:[fresh]},samples:[0]},0),title:say('Kapitel ','Chapter ')+(pack.chapters.length+1)})
  samples.push(null)
  index=pack.chapters.length-1;tab=0;edit();render()
}
$('remove').onclick=()=>{
  if(!confirm(ui('Kapitel aus diesem Entwurf entfernen?')))return
  samples.splice(index,1)
  pack.chapters.splice(index,1);index=Math.max(0,index-1);tab=0;edit();render()
}
$('save').onclick=()=>guard(()=>{
  if(shape==='globe'){
    globe.save()
    return note('Im Browser gespeichert.')
  }
  const saved=saveCampaign(pack,samples)
  dirty=false
  open=saved.open
  navigation()
  note('Im Browser gespeichert.')
})
$('play').onclick=()=>guard(()=>{if(shape==='globe')return globe.play();checkCampaign(pack);launch(pack,index,null,samples);dirty=false})
$('export').onclick=()=>guard(()=>{
  const data=shape==='globe'?globe.data():checkCampaign(pack)
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  a.download=shape==='globe'?'dawn-to-orbit-planet.json':'dawn-to-orbit.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
})
$('import').onclick=()=>$('file').click()
$('file').onchange=async()=>{
  const file=$('file').files[0]
  if(!file)return
  $('file').value=''
  try{
    if(file.size>300000)throw Error('Datei zu groß')
    const raw=JSON.parse(await file.text()),round=raw?.shape==='globe'
    const data=round?checkGlobe(raw):checkCampaign(raw)
    if((round?globe.dirty:dirty)&&!confirm(ui('Ungespeicherte Änderungen ersetzen?')))return
    setShape(round?'globe':'rectangle')
    if(round){
      globe.load(data,true)
      return note('Import geprüft · Zum Übernehmen speichern.')
    }
    load({pack:data,open:1})
    edit()
    note('Import geprüft · Zum Übernehmen speichern.')
  }catch(error){note(error instanceof SyntaxError?say('Ungültige JSON-Datei','Invalid JSON file'):error.message,true)}
}
window.addEventListener('beforeunload',event=>{
  if(dirty||globe.dirty){event.preventDefault();event.returnValue=true}
})
try{load(campaign())}catch{load({pack:example(),open:1,samples:[0,1]});note('Lokaler Entwurf ungültig. Beispiel geöffnet.',true)}
if(new URLSearchParams(location.search).get('shape')==='globe'){
  setShape('globe')
  globe.open()
}
