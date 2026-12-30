import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,withRoles,command,step} from '../src/sim.js'
import {runComputers} from '../src/computers.js'
import {playerView,updateVision} from '../src/visibility.js'
import {recordFrom,replay,checksum} from '../src/replay.js'
import {expedition} from '../src/expedition.js'
import {population} from '../web/population.js'

function scenario(profile,kind,free){
  const island=kind==='dock'?{terrainKind:5,mapType:'generated',mapSize:0,seed:42}:{}
  const game=withRoles(createGame(2,{profile,startEpoch:kind==='upgrade'?3:4,
    stock:'deathmatch',difficulty:'hard',worldLimit:100,...island}),['computer','human'])
  const own=type=>game.entities.find(e=>e.type===type&&e.owner===0)
  const add=(type,base,site)=>game.entities.push({...structuredClone(own(base)),id:game.nextId++,type,...site})
  Object.assign(game.players[0],{epoch:4,researched:true})
  if(kind==='dock'){
    const view=playerView(game,0,updateVision(game)[0],false)
    const {site}=expedition(view,own('town'),view.entities.filter(e=>e.owner===0))
    add('dock','barracks',site)
  }else if(kind!=='upgrade')add('barracks','barracks',{x:-24,z:14})
  if(kind==='citizen')game.players[0].iron=100 // Postpone the age purchase.
  if(kind==='stable')add('stable','barracks',{x:-18,z:18})
  if(kind==='hero'){
    for(let i=0;i<7;i++)add('soldier','soldier',{x:-20+i,z:20})
    for(let i=0;i<2;i++)add('villager','villager',{x:-20+i,z:21})
  }
  if(kind==='queued'){
    assert.equal(command(game,0,{type:'train',kind:'phalanx',ids:[own('barracks').id]}),null)
    assert.equal(population(game,0).reserved,1)
  }
  // Fishing boats occupy places without raising guard strength or worker count.
  for(let n=population(game,0).free-free;n>0;n--){
    game.entities.push({type:'boat',owner:0,id:game.nextId++,x:-20,z:0,hp:100,maxHp:100,order:null})
  }
  return game
}

function plan(game,free){
  const fog=updateVision(game)
  const data={game,fog,replay:recordFrom(game,fog)}
  assert.equal(population(game,0).free,free)
  runComputers(data,(state,seat,cmd)=>{
    assert.equal(command(state,seat,cmd),null,JSON.stringify(cmd))
    assert.ok(population(state,seat).free>=0)
    return null
  })
  assert.equal(population(game,0).free,0)
  step(game)
  assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
  return data.replay.orders.map(o=>o.cmd)
}

for(const profile of ['EE','AoC']){
  for(const [kind,expected] of Object.entries({
    barracks:[[],['phalanx'],['phalanx','phalanx']],
    citizen:[[],['villager'],['villager','phalanx']],
    stable:[[],['phalanx'],['horseman'],['horseman','phalanx']],
    hero:[[],['hannibal'],['hannibal','phalanx']],
    dock:[[],['transport'],['transport','villager'],['transport','villager','phalanx']],
    queued:[[],['phalanx']]
  })){
    test(profile+' shares population across AI purchases with '+kind,()=>{
      for(const [free,units] of expected.entries()){
        const commands=plan(scenario(profile,kind,free),free)
        assert.deepEqual(commands.filter(c=>c.type==='train').map(c=>c.kind),units,free+' free places')
      }
    })
  }
  test(profile+' allows an AI upgrade at capacity without reserving another place',()=>{
    const commands=plan(scenario(profile,'upgrade',0),0)
    assert.deepEqual(commands.filter(c=>c.type==='upgrade').map(c=>c.kind),['phalanx'])
    assert.ok(!commands.some(c=>c.type==='train'))
  })
}
