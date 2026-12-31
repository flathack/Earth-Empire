import test from 'node:test'
import {flightView} from '../src/flights.js'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {audioSettings,availableSlot,slots,sounds} from '../web/sound-events.js'
import {instruments} from '../web/instruments.js'
import {siege} from '../web/siege.js'
import {cavalry} from '../web/stable.js'
import {fixture} from './helpers/army.js'
import {command,createGame,step} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'

const eye={x:0,z:0,yaw:0,distance:20}
const unit={id:1,owner:0,x:8,z:0,hp:100,type:'soldier'}
const foe={...unit,id:2,owner:1}
const before={tick:10,entities:[unit,foe]}
const shot={...unit,shot:{tick:11,target:2}}
const next=(...entities)=>({tick:11,entities})

test('camera stereo, zoom, range, hidden targets and timeline breaks',()=>{
  const state=next(shot,foe)
  const [a]=sounds(before,state,0,eye)
  const [b]=sounds(before,state,0,{...eye,yaw:Math.PI})
  assert.equal(a.kind,'strike')
  assert.ok(a.pan>0&&b.pan<0)
  assert.ok(sounds(before,state,0,{...eye,distance:100})[0].gain<a.gain)
  assert.deepEqual(sounds(before,state,0,{...eye,x:120}),[])
  for(const frame of [next(shot),next(shot,{...foe,remembered:true}),next({...shot,remembered:true},foe),
    next(shot,{...foe,planned:true}),next({...shot,shot:{tick:10,target:2}},foe)])
    assert.deepEqual(sounds(before,frame,0,eye),[])
  for(const prior of [null,state,{...before,tick:9},{...before,tick:12}])
    assert.deepEqual(sounds(prior,state,0,eye),[])
})

test('work, launch, boat, vehicles, mounts and completion use only current observations',()=>{
  const cases=[
    [{type:'villager',load:1},{load:2},'work'],
    [{type:'boat',id:7},{x:9},'oar'],
    [{type:'boat',transport:true,id:7},{x:9},'transport'],
    [{type:'boat',warRaft:true,id:7},{x:9},'warship'],
    [{type:'boat',warRaft:true,frigateLevel:4,id:7},{shot:{tick:11,target:2}},'strike'],
    [{type:'boat',warRaft:true,frigateLevel:5,id:7},{shot:{tick:11,target:2}},'cannon'],
    [{type:'soldier',unit:'ram',id:7},{x:9},'siege'],
    [{type:'soldier',unit:'ram',id:7},{shot:{tick:11,target:2}},'ram'],
    [{type:'soldier',unit:'heavy-ram',id:7},{shot:{tick:11,target:2}},'ram'],
    [{type:'soldier',unit:'at-57',id:7},{shot:{tick:11,target:2}},'cannon'],
    [{type:'soldier',unit:'at-120',id:7},{shot:{tick:11,target:2}},'cannon'],
    [{type:'soldier',unit:'horseman',id:7},{x:9},'hooves'],
    [{type:'soldier',unit:'chariot-archer',id:7},{x:9},'hooves'],
    [{type:'soldier',unit:'cavalry-archer',id:7},{x:9},'hooves'],
    [{type:'soldier',unit:'war-elephant',id:7},{x:9},'elephant'],
    [{type:'soldier',unit:'elephant-archer',id:7},{x:9},'elephant'],
    [{type:'house',buildLeft:1},{buildLeft:0},'complete'],
    [{type:'house',buildLeft:10},{buildLeft:9},'work'],
    [{},{shot:{tick:11,target:2,flight:5}},'cannon'],
    [{},{hp:99},'alarm'],
  ]
  for(const [prev,delta,kind] of cases){
    const e={...unit,...prev}
    const result=sounds({tick:10,entities:[e,foe]},next({...e,...delta},foe),0,eye)
    assert.equal(result[0]?.kind,kind,JSON.stringify({prev,delta,result}))
  }
  // Every siege engine and mount class resolves cleanly without leaking hidden contacts.
  for(const u of siege){
    const e={...unit,id:7,unit:u.id}
    assert.equal(sounds({tick:10,entities:[e]},next({...e,x:9}),0,eye)[0]?.kind,'siege',u.id)
    assert.deepEqual(sounds({tick:10,entities:[e]},next({...e,x:9,remembered:true}),0,eye),[])
  }
  for(const u of cavalry){
    const e={...unit,id:7,unit:u.id}
    const expected=u.id==='war-elephant'?'elephant':'hooves'
    assert.equal(sounds({tick:10,entities:[e]},next({...e,x:9}),0,eye)[0]?.kind,expected,u.id)
  }
  // Foot soldiers and stationary structures stay silent while moving or unchanged.
  for(const foot of ['clubman','bowman','marine']){
    const e={...unit,id:7,unit:foot}
    assert.deepEqual(sounds({tick:10,entities:[e]},next({...e,x:9}),0,eye),[])
  }
  // Mixed vehicle/mount traffic still enforces priority order and the 3-event per-tick cap.
  const mixedBefore=[
    {...unit,id:7,unit:'ram',x:8},
    {...unit,id:16,unit:'horseman',x:7},
    {...unit,id:25,unit:'war-elephant',x:6},
    {...unit,id:34,type:'boat',warRaft:true,x:5},
    {...unit,id:43,type:'house',buildLeft:1,x:4},
    foe,
  ]
  const mixedAfter=[
    {...mixedBefore[0],x:9,shot:{tick:11,target:2}},
    {...mixedBefore[1],x:8,hp:80},
    {...mixedBefore[2],x:7},
    {...mixedBefore[3],x:6},
    {...mixedBefore[4],buildLeft:0},
    foe,
  ]
  assert.deepEqual(
    sounds({tick:10,entities:mixedBefore},{tick:11,entities:mixedAfter},0,eye).map(e=>e.kind),
    ['alarm','ram','complete']
  )
  assert.deepEqual(sounds(before,next(unit,{...foe,hp:80}),0,eye),[])
})

test('abilities, visible disasters, conversions and private player milestones respect visibility',()=>{
  // Visible conversion on an existing contact emits convert; newly appearing foreign units do not.
  assert.equal(sounds({tick:10,entities:[unit,foe]},next(unit,{...foe,owner:0}),0,eye)[0]?.kind,'convert')
  assert.deepEqual(sounds({tick:10,entities:[unit]},next(unit,{...foe,owner:0}),0,eye),[])
  // Battle cry emits when a visible unit newly becomes shaken, not while staying shaken or decaying.
  assert.equal(sounds({tick:10,entities:[unit,foe]},next(unit,{...foe,shaken:15}),0,eye)[0]?.kind,'cry')
  assert.deepEqual(sounds({tick:10,entities:[unit,{...foe,shaken:15}]},next(unit,{...foe,shaken:14}),0,eye),[])
  // Visible disasters emit immediately on spawn and every 12 ticks thereafter, respecting stereo/range.
  for(const kind of ['storm','quake','hurricane','volcano']){
    const fresh=sounds({tick:10,entities:[unit],disasters:[]},{tick:11,entities:[unit],disasters:[{x:8,z:0,kind}]},0,eye)
    assert.equal(fresh[0]?.kind,'disaster',kind)
    assert.ok(fresh[0].pan>0)
    const ongoingSilent=sounds({tick:10,entities:[unit],disasters:[{x:8,z:0,kind}]},{tick:11,entities:[unit],disasters:[{x:8,z:0,kind}]},0,eye)
    assert.deepEqual(ongoingSilent,[])
    const ongoingCadence=sounds({tick:11,entities:[unit],disasters:[{x:8,z:0,kind}]},{tick:12,entities:[unit],disasters:[{x:8,z:0,kind}]},0,eye)
    assert.equal(ongoingCadence[0]?.kind,'disaster',kind+' cadence')
    const outOfRange=sounds({tick:10,entities:[unit],disasters:[]},{tick:11,entities:[unit],disasters:[{x:120,z:0,kind}]},0,eye)
    assert.deepEqual(outOfRange,[])
  }
  // Private milestones emit centered audio only for own player progress.
  const basePlayer={epoch:3,tech:[],upgrades:[]}
  const epochUp=sounds(
    {tick:10,entities:[unit],players:[basePlayer,null]},
    {tick:11,entities:[unit],players:[{...basePlayer,epoch:4,tech:['t1']},null]},
    0,eye
  )
  assert.equal(epochUp[0]?.kind,'epoch')
  assert.equal(epochUp[0]?.pan,0)
  const techUp=sounds(
    {tick:10,entities:[unit],players:[basePlayer,null]},
    {tick:11,entities:[unit],players:[{...basePlayer,tech:['t1']},null]},
    0,eye
  )
  assert.equal(techUp[0]?.kind,'research')
  assert.equal(techUp[0]?.pan,0)
  const upgradeUp=sounds(
    {tick:10,entities:[unit],players:[basePlayer,null]},
    {tick:11,entities:[unit],players:[{...basePlayer,upgrades:['bowman']},null]},
    0,eye
  )
  assert.equal(upgradeUp[0]?.kind,'research')
  // Foreign or non-consecutive player state never leaks milestones.
  assert.deepEqual(sounds(
    {tick:10,entities:[unit],players:[basePlayer,{epoch:3,tech:[],upgrades:[]}]},
    {tick:11,entities:[unit],players:[basePlayer,{epoch:4,tech:['t1'],upgrades:['bowman']}]},
    0,eye
  ),[])
})

for(const profile of ['EE','AoC'])test(profile+' limits simultaneous volleys from the 2,048-soldier fixture',()=>{
  const {game,fog,lobby}=fixture(profile)
  game.teams=lobby
  const previous=structuredClone(playerView(game,7,fog[7]))
  for(const e of game.entities)if(e.type==='soldier')e.cooldown=0
  step(game)
  const frame=playerView(game,7,updateVision(game,fog)[7])
  assert.equal(frame.entities.filter(e=>e.shot).length,2048)
  const events=sounds(previous,frame,7,{...eye,z:-18,distance:52})
  assert.deepEqual(events.map(e=>e.kind),['alarm','strike'])
  const active=[]
  for(let i=0;i<2048;i++){
    const slot=availableSlot(active,1)
    if(slot>=0)active[slot]={rank:1}
  }
  assert.equal(active.length,slots)
  assert.equal(slots,6)
  assert.equal(availableSlot(active,1),-1)
  assert.equal(availableSlot(active,5),0)
})

test('the local score and effects are deterministic, audible and below full scale',()=>{
  const ctx={createBuffer:(_,length)=>{
    const data=new Float32Array(length)
    return {getChannelData:()=>data}
  }}
  const first=instruments(ctx),second=instruments(ctx)
  for(const [name,buffer] of Object.entries(first)){
    const pcm=buffer.getChannelData(0)
    assert.deepEqual(pcm,second[name].getChannelData(0))
    let peak=0
    for(const n of pcm)peak=Math.max(peak,Math.abs(n))
    assert.ok(peak>.02&&peak<1,name+' '+peak)
    assert.ok(Math.abs(pcm[0]-pcm.at(-1))<.025,name)
  }
  assert.deepEqual(audioSettings({music:101,effects:-1,ui:'5',voice:NaN,mute:'false'}),audioSettings())
})

test('original recordings match their provenance manifest and Ogg container',()=>{
  const manifest=JSON.parse(readFileSync(new URL('../web/audio/manifest.json',import.meta.url),'utf8'))
  assert.equal(manifest.version,1)
  assert.equal(manifest.voices.length,4)
  assert.equal(manifest.recordings.length,24)
  assert.match(manifest.generator.name,/Piper/)
  const check=entries=>{
    for(const entry of entries){
      const file=new URL('../web/audio/'+entry.file,import.meta.url)
      const data=readFileSync(file)
      assert.equal(data.length,entry.bytes)
      assert.equal(data.subarray(0,4).toString('latin1'),'OggS')
      assert.equal(createHash('sha256').update(data).digest('hex'),entry.sha256)
    }
    assert.equal(new Set(entries.map(entry=>entry.file)).size,entries.length)
  }
  for(const voice of manifest.voices){
    assert.ok(['de','en'].includes(voice.language))
    assert.ok(['alarm','complete'].includes(voice.event))
    assert.match(voice.modelLicense,/^(CC0|Public Domain)$/)
    assert.match(voice.modelSource,/huggingface\.co\/rhasspy\/piper-voices/)
  }
  assert.deepEqual(manifest.recordings.map(entry=>entry.kind).sort(),
    ['airburst','alarm','ambient','cannon','complete','convert','cry','disaster','elephant','epoch','flyby','hooves','music','oar','ram','research','siege','strike','submarine','torpedo','transport','ui','warship','work'])
  for(const recording of manifest.recordings)assert.match(recording.source,/instrument/i)
  check(manifest.voices)
  check(manifest.recordings)
})

test('all six invocations are audible through real player views only where visible',()=>{
  for(const kind of ['storm','quake','hurricane','volcano','malaria','plague']){
    const game=createGame(2,{profile:'AoC',startEpoch:3})
    const prophet=game.entities.find(e=>e.type==='villager'&&e.owner===0)
    Object.assign(prophet,{type:'prophet',x:-25,z:7,power:100,cooldown:0})
    const house={id:game.nextId++,type:'house',x:-25,z:10,owner:0,hp:500,maxHp:500,queue:[]}
    game.entities.push(house)
    const target=kind==='storm'?house:kind==='plague'?prophet:null
    const cmd={ids:[prophet.id],type:'invoke',kind,...(target?{target:target.id}:{x:-25,z:kind==='hurricane'?0:7})}
    assert.equal(command(game,0,cmd),null,kind)
    while(prophet.order?.left>1)step(game)
    const listener={...eye,x:-25,z:7}
    const view=()=>updateVision(game).map((fog,i)=>structuredClone(playerView(game,i,fog)))
    const prior=view()
    step(game)
    const current=view()
    const heard=i=>sounds(prior[i],current[i],i,listener).some(s=>s.kind==='disaster')
    assert.ok(heard(0),kind)
    assert.equal(heard(1),false,kind+' hidden')
    step(game)
    assert.equal(sounds(current[0],view()[0],0,listener).some(s=>s.kind==='disaster'),false,kind+' repeated')
  }
})

test('visible flaming arrows retain the bow sound through flight',()=>{
  for(const id of ['bowman','composite-bow','longbow']){
    const archer={...shot,unit:id,shot:{...shot.shot,flaming:1,flight:3}}
    assert.equal(sounds(before,next(archer,foe),0,eye)[0].kind,'strike')
  }
})

test('fighter flybys require continuous contact with the same owner and plane ID',()=>{
  const plane={owner:1,id:8,x:5,z:0,hp:425}
  const frame=(tick,...aircraft)=>({tick,entities:[],aircraft})
  const current=frame(11,plane)
  const moved={...plane,x:4}
  for(const old of [frame(10),frame(10,plane),frame(10,{...moved,owner:0}),frame(10,{...moved,id:9}),frame(9,moved)]){
    assert.deepEqual(sounds(old,current,0,eye),[])
  }
  for(let level=0;level<6;level++){
    const [event]=sounds(frame(10,moved),frame(11,{...plane,level}),0,eye)
    assert.equal(event.kind,'flyby')
    assert.ok(event.pan>0)
  }
  assert.deepEqual(sounds(frame(11,moved),frame(12,plane),0,eye),[])
  assert.deepEqual(sounds(frame(10,moved),current,0,{...eye,x:200}),[])
})

for(const profile of ['EE','AoC'])test(profile+' flight audio uses filtered tracers and only warns the damaged owner',()=>{
  const game=createGame(3,{profile,startEpoch:10})
  const bases=[-5,5].map((x,owner)=>{
    const id=game.nextId++
    game.entities.push({type:'airfield',owner,id,x,z:25,hp:11000,maxHp:11000,queue:[],buildLeft:0})
    assert.equal(command(game,owner,{type:'train',kind:'fighter',ids:[id]}),null)
    return id
  })
  for(let i=0;i<100;i++)step(game)
  for(const [owner,id] of bases.entries())
    assert.equal(command(game,owner,{type:'dispatch',ids:[id],plane:0,x:0,z:25}),null)
  const frame=visible=>({tick:game.tick,entities:[],...flightView(game,2,false,visible)})
  const all=()=>true,left=p=>p.x<0
  const listener={...eye,z:25}
  for(let i=0;i<20;i++){
    const previous=frame(all),partial=frame(left)
    step(game)
    const current=frame(all)
    if(!current.aircraft.some(p=>p.shot))continue
    assert.equal(current.aircraft.filter(p=>p.shot).length,2)
    const heard=(a,b,player)=>sounds(a,b,player,listener).map(s=>s.kind)
    assert.equal(heard(previous,current,0)[0],'alarm')
    assert.equal(heard(previous,current,1)[0],'alarm')
    assert.equal(heard(previous,current,2)[0],'airburst')
    const hidden=frame(left)
    assert.equal(hidden.aircraft.length,1)
    assert.equal(hidden.aircraft[0].shot,undefined)
    assert.ok(!heard(partial,hidden,2).includes('airburst'))
    assert.deepEqual(heard(previous,frame(()=>false),2),[])
    return
  }
  assert.fail('no fighter shots')
})

test('resource samples keep the shared work priority and require a visible own delivery increment',()=>{
  const worker={...unit,type:'villager',load:1}
  for(const [resource,sample] of Object.entries({wood:'wood',gold:'mine',iron:'mine',stone:'mine',food:'food'})){
    const state=next({...worker,load:2,resource})
    const prior={tick:10,entities:[worker]}
    const [event]=sounds(prior,state,0,eye)
    assert.equal(event.kind,'work')
    assert.equal(event.sample,sample)
    assert.deepEqual(sounds(prior,state,1,eye),[])
    assert.deepEqual(sounds(prior,next({...worker,resource}),0,eye),[])
  }
})
