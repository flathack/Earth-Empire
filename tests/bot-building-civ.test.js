import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,withRoles} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {botCommands} from '../src/bot.js'
import {forecast} from '../src/workforce.js'
import {expedition} from '../src/expedition.js'

function setup(profile,island=false){
  const settings=island?{startEpoch:5,terrainKind:5,mapType:'generated',difficulty:'hard',mapSize:0,seed:42}:{startEpoch:3}
  const game=withRoles(createGame(2,{profile,...settings,civilizations:'custom'}),['computer','human'])
  const p=game.players[0]
  p.civilization={profile,preset:0,version:18,mask:[0,0,2**22]}
  const own=type=>game.entities.filter(e=>e.owner===0&&e.type===type)
  const decide=wood=>{
    p.wood=wood
    return botCommands(playerView(game,0,updateVision(game)[0]),0)
  }
  function purchase(kind,budget,left=0){
    const order=wood=>decide(wood).find(c=>c.kind===kind)
    assert.equal(order(budget-1),undefined)
    const cmd=order(budget)
    assert.ok(cmd,kind)
    assert.equal(command(game,0,cmd),null)
    assert.equal(p.wood,left)
  }
  return {game,p,own,purchase}
}

for(const profile of ['EE','AoC']){
  test(profile+' AI budgets the discounted barracks and removes paid sites from its forecast',()=>{
    const {game,p,own,purchase}=setup(profile)
    const plan={view:game,player:0,town:own('town')[0],barracks:own('barracks'),troops:own('soldier'),
      workers:own('villager'),orders:[],limit:6,offers:[],next:{required:2,price:{}}}
    p.researched=true
    assert.equal(forecast(plan).growth.wood,191)
    purchase('barracks',191)
    plan.barracks=own('barracks')
    assert.equal(forecast(plan).growth.wood,0)
  })

  test(profile+' AI buys a mining settlement at 85 wood',()=>{
    const {game,own,purchase}=setup(profile)
    game.entities.push({...structuredClone(own('barracks')[0]),id:game.nextId++})
    own('villager')[0].order={type:'gather',target:game.entities.find(e=>e.type==='iron').id,returning:false}
    purchase('settlement',85)
  })

  test(profile+' AI reserves a separately rounded field before buying its granary',()=>{
    const {game,own,purchase}=setup(profile)
    for(const e of game.entities)if(e.type==='berries')e.hp=1
    purchase('granary',149,43)
    const site=own('granary')[0]
    Object.assign(site,{buildLeft:0,hp:site.maxHp})
    purchase('farm',43)
  })

  test(profile+' island AI pays the quoted dock and reserves replacements for discounted ferries',()=>{
    const {game,p,own,purchase}=setup(profile,true)
    const view=playerView(game,0,updateVision(game)[0])
    const {port}=expedition(view,own('town')[0],view.entities.filter(e=>e.owner===0))
    purchase('dock',149)
    const dock=own('dock')[0]
    Object.assign(dock,{buildLeft:0,hp:dock.maxHp})
    p.civilization.mask[2]+=2**15
    const passengers=Array.from({length:4},()=>({...own('soldier')[0],id:game.nextId++}))
    game.entities.push({type:'boat',id:game.nextId++,owner:0,...port,transport:true,passengers,hp:120,maxHp:120})
    purchase('transport',149+3*200,149+2*200)
  })
}
