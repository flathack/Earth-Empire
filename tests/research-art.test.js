import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {atlas} from '../tools/research-art.mjs'
import {researchArt} from '../web/research-art.js'
import {technologies,enabled} from '../web/research.js'
import {productionBlock,productionButtons} from '../web/production-hud.js'
import {createGame,command} from '../src/sim.js'

test('checked-in research tiles follow catalogue order and cover both editions',async()=>{
  const svg=await readFile(new URL('../web/research-art.svg',import.meta.url),'utf8')
  assert.equal(svg,atlas())
  const entries=[...svg.matchAll(/<svg id="tech-(\w+)"[^>]*>(.*?)<\/svg>/gs)]
  assert.deepEqual(entries.map(m=>m[1]),technologies.map(t=>t.id))
  assert.equal(new Set(entries.map(m=>m[2])).size,98)
  for(const profile of ['EE','AoC']){
    const game=createGame(2,{profile})
    const ids=technologies.filter(t=>enabled(game,t)).map(t=>t.id)
    assert.equal(new Set(ids.map(researchArt)).size,profile==='EE'?94:98)
    for(const id of ids)assert.ok(researchArt(id))
  }
})

test('HUD and authority agree on shortages, exact funds, duplicate orders and queue limit',()=>{
  const game=createGame(2,{startEpoch:4})
  const p=game.players[0],town=game.entities.find(e=>e.owner===0&&e.type==='town')
  const tech=technologies.find(t=>t.id==='metal')
  const order={type:'research',kind:tech.id,ids:[town.id]}
  const preview=()=>productionBlock(p,tech.price,town.queue.length,town.queue.some(j=>j.kind===tech.id))
  p.food=149;p.wood=40
  assert.deepEqual(preview(),{reason:'resources',missing:['food','wood']})
  assert.equal(command(game,0,order),preview().reason)
  Object.assign(p,tech.price)
  assert.equal(preview(),null)
  assert.equal(command(game,0,order),null)
  assert.equal(preview().reason,'queued')
  assert.equal(command(game,0,order),preview().reason)
  p.food=500
  for(let i=0;i<7;i++)assert.equal(command(game,0,{type:'train',kind:'villager',ids:[town.id]}),null)
  assert.equal(preview().reason,'queue')
  assert.equal(command(game,0,order),preview().reason)
})

test('a delivery updates the existing control and clears the previous lock reason',()=>{
  const button={firstElementChild:{dataset:{}},dataset:{},style:{setProperty(){}},setAttribute(key,v){this[key]=v}}
  const deck=productionButtons(r=>r,{food:'Food',wood:'Wood'})
  const p={food:100,wood:50,stone:0,gold:0,iron:0}
  deck.add(button,technologies.find(t=>t.id==='metal'),false,'8 s',p,0)
  assert.equal(button.disabled,true)
  assert.equal(button['aria-description'],'resources · 50 Food + 50 Wood · 8 s')
  p.food=150;p.wood=100
  deck.update(p,0)
  assert.equal(button.disabled,false)
  assert.equal(button.title,'8 s')
})
