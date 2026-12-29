import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {barracksOptions,catalogue} from '../web/army.js'
import {playerView,updateVision} from '../src/visibility.js'
const tick=(g,n)=>{for(let i=0;i<n;i++)step(g)}
const find=(g,type,owner=0)=>g.entities.find(e=>e.type===type&&e.owner===owner)
const send=(game,site,type,kind)=>command(game,0,{ids:[site.id],type,kind})

for(const profile of ['EE','AoC'])test(profile+' trains every barracks unit in its own era with verified cost and duration',()=>{
  const {list}=catalogue(profile)
  for(const u of list){
    const game=createGame(2,{profile,startEpoch:u.from,stock:'deathmatch'})
    const p=game.players[0],site=find(game,'barracks'),before={...p}
    assert.equal(send(game,site,'train',u.id),null,u.id)
    for(const k of ['food','wood','stone','gold','iron'])
      assert.equal(p[k],before[k]-(u.price[k]??0),u.id+' '+k)
    const id=game.nextId
    tick(game,u.ticks-1)
    assert.equal(game.nextId,id)
    step(game)
    const soldier=game.entities.at(-1)
    assert.equal(soldier.unit,u.id)
    assert.equal(soldier.hp,u.hp)
    assert.equal(soldier.maxHp,u.hp)
    if(u.previous)assert.equal(send(game,site,'train',u.previous),'invalid')
  }
})

test('all upgrade links replace existing troops and change production in all barracks',()=>{
  for(const u of catalogue('AoC').list.filter(u=>u.previous)){
    const game=createGame(2,{profile:'AoC',startEpoch:u.from-1,stock:'deathmatch'})
    const p=game.players[0],site=find(game,'barracks'),other=find(game,'barracks',1)
    const old=catalogue('AoC').byId.get(u.previous)
    assert.equal(send(game,site,'train',old.id),null,old.id)
    tick(game,old.ticks)
    const veteran=game.entities.at(-1)
    veteran.hp=Math.ceil(veteran.maxHp*.5)
    const ratio=veteran.hp/veteran.maxHp
    const worker=find(game,'villager')
    assert.equal(command(game,0,{type:'build',kind:'barracks',x:-10,z:9,ids:[worker.id]}),null)
    tick(game,150)
    const second=game.entities.at(-1)
    assert.equal(send(game,find(game,'town'),'advance'),null)
    tick(game,400)
    assert.equal(p.epoch,u.from)
    assert.equal(send(game,site,'train',u.id),'invalid')
    assert.equal(send(game,site,'upgrade',u.id),null,u.id)
    assert.equal(send(game,second,'upgrade',u.id),'queued')
    tick(game,u.upgrade.ticks-1)
    assert.equal(veteran.unit,u.previous)
    assert.equal(send(game,second,'train',old.id),null)
    const copy=structuredClone(game)
    step(game);step(copy)
    assert.deepEqual(copy,game)
    assert.equal(veteran.unit,u.id)
    assert.equal(veteran.hp,Math.round(ratio*u.hp))
    assert.equal(second.queue[0].unit,u.id)
    assert.equal(other.queue.length,0)
    assert.equal(send(game,site,'train',old.id),'invalid')
    assert.equal(send(game,site,'train',u.id),null)
  }
})

test('invalid targets, capped eras, foreign profiles and duplicate purchases cannot consume resources',()=>{
  const g=createGame(2,{startEpoch:12})
  const p=g.players[0],b=find(g,'barracks')
  const before=structuredClone(g)
  for(const id of ['clubman','watchman','guardian','__proto__',null]){
    assert.equal(send(g,b,'train',id),'invalid')
    assert.equal(send(g,b,'upgrade',id),'epoch')
  }
  assert.deepEqual(g,before)
  assert.ok(!barracksOptions('EE',p).train.some(u=>u.id==='watchman'))
  assert.equal(send(g,b,'train','stinger'),null)
  tick(g,64)
  const aa=g.entities.at(-1)
  assert.equal(command(g,0,{type:'attack',ids:[aa.id],target:find(g,'town',1).id}),'targetClass')
  assert.equal(aa.order,null)
})

test('ranged troops strike from a distance, respect cooldown and only expose shots to observers',()=>{
  const g=createGame(2,{startEpoch:11})
  const marine=find(g,'soldier'),victim=find(g,'soldier',1)
  Object.assign(marine,{x:15,z:14})
  Object.assign(victim,{x:20,z:14})
  assert.equal(command(g,0,{type:'attack',ids:[marine.id],target:victim.id}),null)
  step(g)
  assert.equal(marine.x,15)
  assert.ok(victim.hp<victim.maxHp)
  const hp=victim.hp
  const fog=updateVision(g)
  const shown=playerView(g,1,fog[1]).entities.find(e=>e.id===marine.id)
  assert.equal(shown.unit,'marine')
  assert.equal(shown.shot.target,victim.id)
  assert.equal(shown.order,undefined)
  tick(g,marine.cooldown-1)
  assert.equal(victim.hp,hp)
  step(g)
  assert.ok(victim.hp<hp)
})
