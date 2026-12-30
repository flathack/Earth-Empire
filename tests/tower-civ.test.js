import test from 'node:test'
import assert from 'node:assert/strict'
import {configure} from '../src/lobby.js'
import {createGame,hostile,step} from '../src/sim.js'
import {defend} from '../src/forts.js'
import {checkSave} from '../src/saves.js'
import {checksum,replay} from '../src/replay.js'
import {fortSpec,fortEffect} from '../web/forts.js'

const attack=2**18,range=2**19,both=attack+range
const choice=(profile,bits)=>({profile,preset:0,version:16,mask:[0,0,bits]})

function volley(game,from,to,z=0){
  const tower={owner:0,x:from,z,type:'tower'}
  const target={type:'soldier',owner:1,id:2,x:to,z,hp:150}
  game.entities=[target]
  defend(game,tower,hostile,()=>{})
  const loss=150-target.hp
  assert.equal(tower.shot?.target,loss?target.id:undefined)
  assert.equal(tower.cooldown,loss?10:undefined)
  return loss
}

for(const profile of ['EE','AoC']){
  test(profile+' tower bonuses apply independently to the firing owner at every rank',()=>{
    const game=createGame(2,{profile,startEpoch:3})
    const owner=game.players[0]
    owner.tech=[]
    const base=[12,17,18,34,44,54,84,84],boosted=[14,20,22,41,53,65,101,101]
    const reach=[9,9,10,10,11,12,13,14]
    for(let rank=0;rank<=(profile==='EE'?6:7);rank++){
      if(rank)owner.tech.push('fortification'+rank)
      const edge=reach[rank]*6/5
      owner.civilization=choice(profile,attack)
      assert.equal(volley(game,0,reach[rank]),boosted[rank])
      assert.equal(volley(game,0,reach[rank]+1e-6),0)
      owner.civilization=choice(profile,range)
      assert.equal(volley(game,0,edge),base[rank])
      owner.civilization=choice(profile,both)
      assert.equal(volley(game,0,edge),boosted[rank])
      assert.equal(volley(game,0,edge+1e-6),0)
    }
    game.players[1].civilization=owner.civilization
    delete owner.civilization
    owner.tech=[]
    assert.equal(volley(game,0,9),12)
    assert.equal(volley(game,0,9.1),0)
  })

  test(profile+' mountain combat applies after the tower attack upgrade',()=>{
    const game=createGame(2,{profile,startEpoch:3,mapType:'generated',terrainKind:3,mapSize:0,seed:42})
    game.players[0].civilization=choice(profile,both+128)
    assert.equal(volley(game,18,24,-11),17)
    assert.equal(volley(game,24,18,-11),14)
  })

  test(profile+' custom lobby tower hits beyond base range after save and replay',()=>{
    const game=createGame(2,{profile,startEpoch:3,civilizations:'custom'})
    const target=game.entities.find(e=>e.owner===1&&e.type==='villager')
    Object.assign(target,{x:10.75,z:6})
    const {hp,ticks}=fortSpec('tower')
    game.entities.push({type:'tower',owner:0,id:game.nextId++,x:0,z:6,hp,maxHp:hp,buildTotal:ticks,buildLeft:0})
    const data={game,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
    const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
    const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
    submit(0,{type:'civilization',choice:choice(profile,both)})
    submit(1,{type:'civilization',choice:{profile,preset:0,version:1,mask:1}})
    for(const i of [0,1])submit(i,{type:'ready',ready:true})
    submit(0,{type:'start'})
    const live=room.data.game
    const saved=JSON.parse(JSON.stringify(room.data))
    checkSave(saved)
    step(live)
    step(saved.game)
    assert.equal(live.entities.find(e=>e.type==='tower').shot?.target,target.id)
    assert.equal(live.entities.find(e=>e.id===target.id).hp,target.maxHp-14)
    assert.equal(checksum(saved.game),checksum(live))
    assert.equal(checksum(replay(room.data.replay,live.tick)),checksum(live))
  })
}

test('fortification previews use the selected civilization and local decimal separator',()=>{
  const player={civilization:choice('AoC',both)}
  assert.match(fortEffect(1,'de',player),/Schaden 20 · 10,8 m/)
  assert.match(fortEffect(1,'en',player),/Damage 20 · 10\.8 m/)
  assert.match(fortEffect(1,'en'),/Damage 17 · 9 m/)
})
