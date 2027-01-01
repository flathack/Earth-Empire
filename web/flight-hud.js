import {elapsedSeconds,remainingSeconds} from './hud-time.js'
import {fighter} from './aviation.js'
import {kernel} from './kernel.js'

const phases={
  Hangar:['Hangar','Hangar'],Queued:['Startfreigabe ausstehend','Queued for takeoff'],
  Patrol:['Patrouille','Patrolling'],Return:['Rückflug','Returning'],Waiting:['Warteschleife','Holding']
}

// IDs are wing-wide. Always resolve the actual home from the current private
// snapshot, including after a diversion. Never use a row index as an order ID.
export function flightPanel(game,base,rate=1){
  const wing=game.aviation>=2&&game.flight
  if(!wing||base?.type!=='airfield'||base.buildLeft)return null
  const model=fighter(wing.level),next=fighter(wing.level+1)
  const planes=wing.planes.filter(p=>p.home===base.id&&p.hp>0)
  const job=wing.jobs.find(j=>j.base===base.id)
  const finish=job?game.tick+job.remaining:null
  const upgrading=wing.jobs.some(j=>j.upgrade)
  const capacity=kernel.airfield_stat(6)
  const key=[wing.level,finish,job?.upgrade,upgrading,...planes.map(p=>p.id)].join(':')
  return {rate,finish,base:base.id,level:wing.level,model,next,planes,job,upgrading,capacity,key,endurance:wing.endurance}
}

export function canDispatch(panel,id){
  const p=panel?.planes.find(p=>p.id===id)
  return p?.phase==='Patrol'||p?.phase==='Hangar'&&p.hp===panel.model.hp&&p.fuel===panel.endurance
}

export function flightSummary(panel,lang,progress){
  const {job,model,next,planes,capacity}=panel
  const de=lang==='de'
  let status=' · '+(de?'Jäger ':'Fighters ')+planes.length+'/'+capacity
  if(job){
    const label=job.upgrade?(de?'Aufrüstung':'Upgrade'):(de?'Produktion':'Production')
    progress.hidden=false
    progress.max=job.upgrade?next.upgradeTicks:model.ticks
    progress.value=progress.max-job.remaining
    progress.setAttribute('aria-label',label)
    status+=' · '+label+' '+remainingSeconds(job.remaining,panel.rate)+' s'
  }
  return status
}

// Preserve focus and pointer capture as fuel, health and resources change.
export function flightButtons(panel,lang,names,action,send,aim,free){
  const de=lang==='de'
  const {base,level,model,next,capacity}=panel
  const train=action('fighter','',()=>send('train',{ids:[base],kind:'fighter'}),null,'fighter')
  train.id='fighter-train'
  const upgrade=next&&action('fighterUpgrade','',()=>send('upgrade',{ids:[base],kind:'fighter'}),null,'fighter')
  if(upgrade){
    upgrade.id='fighter-upgrade'
    upgrade.className='upgrade'
  }
  const rows=panel.planes.map(({id})=>{
    const dispatch=action('dispatch','',()=>aim(base,id))
    const recall=action('recall',(de?'Rückruf #':'Recall #')+(id+1),()=>{
      aim(null)
      send('recall',{ids:[base],plane:id})
    })
    dispatch.dataset.plane=recall.dataset.plane=id
    return {dispatch,recall}
  })
  function update(button,label,reason,hint,blocked=''){
    const text=button.firstElementChild
    if(text.textContent!==label)text.textContent=label
    button.disabled=!!reason
    if(blocked){
      if(button.dataset.blocked!==blocked)button.dataset.blocked=blocked
      if(text.dataset.reason!==reason)text.dataset.reason=reason
    }else if(button.dataset.blocked){
      delete button.dataset.blocked
      delete text.dataset.reason
    }
    const title=[reason,hint].filter(Boolean).join(' · ')
    if(button.title!==title)button.title=title
  }
  return (state,player)=>{
    function order(button,label,spec,price,ticks,blocked){
      // Match the whole units charged by src/flights.js, including after a tribute.
      const missing=['gold','iron'].filter(k=>Math.floor(player[k])<price)
      const block=state.job?['busy',de?'Flugplatz belegt':'Airfield busy']:
        blocked|| (player.epoch<spec.epoch?['epoch',(de?'Ab Epoche ':'Requires epoch ')+spec.epoch]:
          missing.length?['resources',(de?'Es fehlen ':'Missing ')+missing.map(k=>
            (price-Math.floor(player[k]))+' '+names[k]).join(' + ')]:null)
      const cost=price+' '+names.gold+' + '+price+' '+names.iron
      const hint='♥ '+spec.hp+' · '+(de?'Angriff ':'Attack ')+spec.attack+' · '+elapsedSeconds(ticks,state.rate).toLocaleString(lang)+' s'
      update(button,label+' · '+cost,block?.[1]??'',hint,block?.[0])
    }
    order(train,(de?'Jäger bauen · Stufe ':'Build fighter · Tier ')+(level+1),model,model.cost,model.ticks,
      free<1?['population',de?'Bevölkerungsgrenze':'Population limit']:rows.length>=capacity&&['capacity',de?'Hangar voll':'Hangar full'])
    if(next)order(upgrade,(de?'Staffel aufrüsten · Stufe ':'Upgrade wing · Tier ')+(level+2),next,next.upgrade,next.upgradeTicks,
      state.upgrading&&['upgrade',de?'Aufrüstung läuft':'Upgrade in progress'])
    state.planes.forEach((plane,i)=>{
      const {dispatch,recall}=rows[i]
      const {id,hp,fuel,phase}=plane
      const ready=canDispatch(state,id)
      const status=phases[phase][de?0:1]
      const command=ready?(phase==='Patrol'?(de?'Umleiten':'Retask'):(de?'Patrouille':'Patrol')):status
      const label='#'+(id+1)+' '+command+' · ♥ '+hp+'/'+model.hp+' · '+(de?'Treibstoff ':'Fuel ')+Math.floor(100*fuel/state.endurance)+' %'
      const hint=ready?(de?'Ziel auf der Karte anklicken':'Click a destination on the map'):
        phase==='Hangar'?(de?'Wartung und Betankung':'Repairing and refuelling'):''
      const servicing=!ready&&phase==='Hangar'
      update(dispatch,label,ready?'':servicing?hint:status,servicing?'':hint,servicing?'service':'')
      recall.hidden=phase!=='Queued'&&phase!=='Patrol'
    })
  }
}

// Use only the private wing. Visible aircraft can disappear in fog and their
// local IDs can coincide with our own. Do not infer losses from those contacts.
export function flightMessages(previous,flight,owner,lang){
  if(flight?.owner!==owner)return []
  const before=previous?.owner===owner?previous.planes:[]
  if(!before.length&&!flight.planes.length)return []
  const pending=new Map(before.map(p=>[p.id,p.home]))
  const missing=[],diverted=[],lost=[]
  for(const p of flight.planes){
    const home=pending.get(p.id)
    pending.delete(p.id)
    if(p.home===null&&home!==null)missing.push(p.id)
    if(p.home!==null&&home!==undefined&&home!==p.home)diverted.push(p.id)
  }
  for(const [id,home] of pending)if(home===null)lost.push(id)
  const messages=[]
  function append(ids,de,en){
    if(ids.length)messages.push((lang==='de'?de:en)+' · '+ids.map(id=>'#'+(id+1)).join(', '))
  }
  append(missing,'Kein erreichbarer freier Landeplatz','No free landing slot within reach')
  append(diverted,'Jäger zum Ausweichplatz umgeleitet','Fighters diverted to another airfield')
  append(lost,'Jäger ohne Landeplatz verloren','Fighters lost without a landing slot')
  return messages
}
