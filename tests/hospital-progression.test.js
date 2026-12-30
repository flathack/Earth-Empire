import test from 'node:test'
import assert from 'node:assert/strict'
import {command,step} from '../src/sim.js'
import {recordFrom} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'
import {checkSave} from '../src/saves.js'
import {checkSite} from '../web/construction.js'
import {population} from '../web/population.js'
import {medicalResearch} from '../web/medicine.js'
import {presetMatch,send,tick,verify} from './preset-match.mjs'

// Controlled start. Fund the full age sequence and supply the 22 required
// barracks up front. Dogs have no training order yet.
function start(profile){
  const data=presetMatch(profile,3,3)
  const {game}=data
  Object.assign(game.players[0],{food:30000,gold:20000,iron:20000})
  const base=game.entities.find(e=>e.owner===0&&e.type==='barracks')
  for(let i=0;i<21;i++){
    const site={...base,queue:[],id:game.nextId++,x:-44+6*(i%7),z:30+6*Math.floor(i/7)}
    assert.equal(checkSite(game.entities,0,'barracks',site,game.settings).error,undefined)
    game.entities.push(site)
  }
  game.entities.push({type:'dog',id:game.nextId++,owner:0,x:-30,z:15,hp:12,maxHp:40})
  data.fog=updateVision(game)
  data.replay=recordFrom(game,data.fog)
  checkSave(data)
  return data
}

for(const profile of ['EE','AoC'])test(profile+' all hospital lines combine through eleven age changes with preset 3',()=>{
  const data=start(profile)
  const {game}=data
  const town=game.entities.find(e=>e.owner===0&&e.type==='town')
  const citizen=game.entities.find(e=>e.owner===0&&e.type==='villager')
  const dog=game.entities.find(e=>e.type==='dog')
  send(data,{type:'build',ids:[citizen.id],kind:'hospital',x:-10.125,z:8.25})
  tick(game,300)
  const hospital=game.entities.find(e=>e.type==='hospital')
  let completed=0
  for(let epoch=3;epoch<=14;epoch++){
    assert.equal(game.players[0].epoch,epoch)
    for(const tech of medicalResearch.filter(t=>t.epoch===epoch)){
      send(data,{type:'research',ids:[hospital.id],kind:tech.id})
      tick(game,tech.ticks-1)
      assert.ok(!game.players[0].tech.includes(tech.id))
      const hp=dog.hp,max=dog.maxHp
      step(game)
      assert.ok(game.players[0].tech.includes(tech.id))
      completed++
      if(tech.citizenCombat){
        assert.equal(dog.maxHp,40+10*tech.citizenCombat)
        assert.equal(dog.hp,Math.ceil(hp*dog.maxHp/max))
        assert.equal(citizen.maxHp,Math.round((65+10*tech.citizenCombat)*1.3))
        const probe=structuredClone(game)
        const target=probe.entities.find(e=>e.type==='villager'&&e.owner===1)
        // Keep the last hits measurable even when they exceed normal health.
        Object.assign(target,{x:citizen.x+.6,z:citizen.z,hp:200,maxHp:200})
        assert.equal(command(probe,0,{type:'attack',ids:[citizen.id],target:target.id}),null)
        step(probe)
        assert.equal(200-target.hp,[0,30,39,48,60,69,81][tech.citizenCombat])
      }
      if(tech.population)assert.equal(population(game,0).capacity,230+5*tech.population)
      if(tech.healing){
        // Move only a copy to the exact edge so the main run remains replayable.
        const probe=structuredClone(game)
        const patient=probe.entities.find(e=>e.type==='dog')
        const radius=[2,3,5,7,9][tech.healing]
        Object.assign(patient,{x:hospital.x+radius,z:hospital.z,hp:1})
        const outside={...patient,id:probe.nextId++,x:patient.x+.001}
        probe.entities.push(outside)
        tick(probe,10)
        assert.equal(outside.hp,1)
        assert.equal(patient.hp,1+[2,3,4,5,7][tech.healing])
      }
      if(tech.citizenSpeed){
        const probe=structuredClone(game)
        const walker=probe.entities.find(e=>e.id===citizen.id)
        const {x,z}=walker
        assert.equal(command(probe,0,{type:'move',ids:[walker.id],x:x-5,z}),null)
        step(probe)
        assert.ok(Math.abs(Math.hypot(walker.x-x,walker.z-z)-.36*(1+.05*tech.citizenSpeed))<1e-8)
      }
    }
    if(epoch<14){
      send(data,{type:'advance',ids:[town.id]})
      tick(game,town.queue[0].total)
    }
  }
  assert.equal(completed,18)
  send(data,{type:'train',ids:[town.id],kind:'villager'})
  tick(game,town.queue[0].total)
  const recruit=game.entities.at(-1)
  assert.deepEqual([recruit.type,recruit.hp,recruit.maxHp],['villager',163,163])
  assert.equal(dog.maxHp,100)
  data.fog=updateVision(game,data.fog)
  const saved=verify(data)
  assert.equal(saved.game.entities.find(e=>e.id===dog.id).hp,dog.hp)
})
