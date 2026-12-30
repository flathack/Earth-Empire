import test from 'node:test'
import assert from 'node:assert/strict'
import {command,costs,createGame,withRoles} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {expedition} from '../src/expedition.js'
import {botCommands} from '../src/bot.js'

for(const profile of ['EE','AoC'])test(profile+' island AI pays and reserves the actual ferry price',()=>{
  const game=withRoles(createGame(2,{profile,startEpoch:5,terrainKind:5,mapType:'generated',
    difficulty:'hard',mapSize:0,seed:42,civilizations:'custom'}),['human','computer'])
  const view=structuredClone(playerView(game,1,updateVision(game)[1]))
  const own=view.entities.filter(e=>e.owner===1)
  const {site,port}=expedition(view,own.find(e=>e.type==='town'),own)
  const dock={type:'dock',id:900,owner:1,...site,queue:[],hp:2000,maxHp:2000}
  view.entities.push(dock)
  const p=view.players[1]
  const train=()=>botCommands(view,1).find(c=>c.kind==='transport')
  const expected={type:'train',ids:[dock.id],kind:'transport'}
  const discount={profile,preset:0,version:15,mask:[0,0,2**15]}
  p.wood=200
  assert.equal(train(),undefined)
  p.civilization=discount
  p.wood=199
  assert.equal(train(),undefined)
  p.wood=200
  assert.deepEqual(train(),expected)
  assert.equal(command(view,1,train()),null)
  assert.deepEqual([p.wood,dock.queue[0].paid.wood,dock.queue[0].total],[0,200,100])
  dock.queue=[]
  const soldier=own.find(e=>e.type==='soldier')
  const passengers=[902,903,904,905].map(id=>({...soldier,id}))
  view.entities.push({type:'boat',id:901,owner:1,...port,transport:true,passengers,hp:120,maxHp:120})
  p.wood=costs.dock.wood+3*200-1
  assert.equal(train(),undefined)
  p.wood++
  assert.deepEqual(train(),expected)
  p.civilization={profile,preset:0,version:15,mask:[0,0,2**14]}
  assert.equal(train(),undefined)
})
