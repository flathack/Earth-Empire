import {mapDrafts} from './map-drafts.js'
import {planetRadii} from './planet-sessions.js'
import {kernel,floatView} from './kernel.js'
import {say,localized} from './locale.js'
import {paintRelief} from './globe-relief.js'

// Centred on the first camp of the Rust server at the selected radius.
function preview(canvas,seed,radius){
  const ptr=kernel.globe_match_camps(0,radius,seed,2)
  if(!ptr)return false
  const [a,b,c,u,v,w]=floatView(ptr,6).slice()
  paintRelief(canvas,seed,radius,{right:[v*c-w*b,w*a-u*c,u*b-v*a],up:[u,v,w],out:[a,b,c]})
  return true
}

export function globeLobby(lobby,submit){
  const form=lobby.querySelector('form')
  const {mapShape,room,count,worldLimit,wonderTarget,wonderSeconds,moraleMode,stock,speed,profile,startEpoch:age,endEpoch}=form.elements
  // Keep the actual inputs (and their values) when switching geometry.
  const shared=[profile,age,endEpoch,stock,worldLimit,wonderTarget,wonderSeconds,moraleMode,speed].map(input=>{
    const row=input.closest('label'),anchor=document.createComment(input.name)
    row.before(anchor)
    return {row,anchor}
  })
  const label=mapShape.closest('label')
  const globe=mapShape.querySelector('[value=globe]')
  const flat=form.querySelector('fieldset')
  const hostText=submit.textContent
  const panel=form.querySelector('#planet-settings')
  const size=panel.querySelector('#planet-radius')
  const format=new Intl.NumberFormat(document.documentElement.lang)
  for(const r of planetRadii){
    const area=Math.round(4*Math.PI*r*r/1e6)
    size.add(new Option(format.format(r)+' m · '+format.format(area)+' km²',r))
  }
  const number=panel.querySelector('input'),canvas=panel.querySelector('canvas')
  const note=panel.querySelector('output')
  const random=()=>crypto.getRandomValues(new Uint32Array(1))[0]
  const rules=form.querySelector('#planet-rules')
  const original=rules.querySelector('p').textContent
  let timer,last
  function redraw(){
    clearTimeout(timer)
    const value=number.valueAsNumber
    const key=value+'/'+size.value
    if(!number.validity.valid||last===key)return
    const ok=preview(canvas,value,+size.value)
    number.setCustomValidity(ok?'':say('Startwert ohne Baufläche','No building sites at this seed'))
    canvas.hidden=!ok
    last=ok?key:null
  }
  function changed(){
    number.setCustomValidity('')
    clearTimeout(timer)
    timer=setTimeout(redraw,180)
  }
  number.oninput=changed
  size.onchange=()=>{number.setCustomValidity('');redraw()}
  panel.querySelector('button').onclick=()=>{number.value=random();changed();redraw();drafts.save()}
  function describe(){
    const base=endEpoch.value!=='15',multi=lobby.dataset.mode==='multi'
    const fixed=age.value===endEpoch.value
    const last=endEpoch.selectedOptions[0].textContent
    rules.querySelector('h3').textContent=(multi?say('Zwei Spieler','Two players'):say('Gegen KI','Against AI'))+
      (base?say(' · Heimatplanet',' · Home planet'):say(' · Drei Welten',' · Three worlds'))
    rules.querySelector('p').textContent=base?
      say('Raumfahrt und Startrampen sind deaktiviert.','Space flight and launchpads are unavailable.'):original
    rules.querySelectorAll('p')[1].hidden=base
    rules.querySelector('p:last-child').textContent=multi?
      say('Teile den einmaligen Link innerhalb von fünf Minuten. Die Partie beginnt beim Beitritt des zweiten Spielers.',
        'Share the one-use link within five minutes. The match starts when the second player joins.'):
      base?say('Die KI verteidigt ihre Siedlung. Für beide Seiten gilt dieselbe Endepoche.',
        'The AI defends its settlement. Both sides share the same final epoch.'):
      say('Die KI bildet Verteidiger aus. Bei Start in I–XIV sammelt sie Rohstoffe, baut Kasernen, Bogenschießplatz, Stall, Hospital, Belagerungswerkstatt, Universität und Tempel und erforscht neue Epochen. In XV besiedelt sie zuerst den Mond und dann den zweiten Planeten.',
        'The AI trains defenders. When starting in I–XIV, it gathers resources, builds barracks, an archery range, a stable, a hospital, a siege workshop, a university and a temple, and advances through the ages. In XV it settles the Moon first, then the second planet.')
    note.textContent=base?(fixed?say('Feste Epoche · ','Fixed epoch · '):say('Aufstieg bis ','Advance to '))+last:age.value==='15'?say('Direktstart mit Raumfahrt','Start with space flight'):
      say('Aufstieg bis Epoche XV','Advance through age XV')
  }
  endEpoch.addEventListener('change',describe)
  age.addEventListener('change',describe)
  profile.addEventListener('change',describe)
  const drafts=mapDrafts(form,number,size)
  function update(){
    const active=mapShape.value==='globe',solo=lobby.dataset.mode==='solo'
    lobby.toggleAttribute('data-globe',active)
    form.querySelector('#planet-rules').hidden=!active
    panel.hidden=panel.disabled=!active
    for(const {row,anchor} of shared){
      if(active)note.before(row)
      else anchor.after(row)
    }
    flat.hidden=flat.disabled=room.disabled=count.disabled=active
    submit.textContent=!active?hostText:solo?say('Gegen Computer starten','Play against computer'):
      say('Einladungslink erstellen','Create invitation link')
    if(active){
      if(!number.value)number.value=random()
      number.setCustomValidity('')
      redraw()
    }else clearTimeout(timer)
  }
  mapShape.addEventListener('change',update)
  form.addEventListener('submit',event=>{
    if(panel.disabled)return
    event.preventDefault()
    redraw()
    if(number.reportValidity()){
      location.assign(localized('/planet.html?seed='+number.valueAsNumber+'&radius='+size.value+'&profile='+profile.value+'&startEpoch='+age.value+'&endEpoch='+endEpoch.value+'&moraleMode='+moraleMode.value+'&stock='+stock.value+(worldLimit.value?'&worldLimit='+worldLimit.value:'')+(wonderTarget.value?'&wonderTarget='+wonderTarget.value+'&wonderSeconds='+wonderSeconds.value:'')+'&speed='+(lobby.dataset.mode==='solo'?speed.value:'1')+(lobby.dataset.mode==='solo'?'#solo':'#host')))
    }
  })
  return (mode,setup)=>{
    flat.before(label)
    label.classList.add('shape-picker')
    globe.textContent=say('Kugelplanet','Globe')
    globe.disabled=false
    drafts.restore(mode,setup)
    describe()
    label.hidden=mapShape.disabled=false
    update()
  }
}
