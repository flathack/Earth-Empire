import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {formations,maps,setup} from '../tools/duel-starts.mjs'
import {footprint} from '../web/construction.js'
import {landPoint} from '../web/terrain-rules.js'
import {playerView,updateVision} from '../src/visibility.js'
import {checksum} from '../src/replay.js'

const offset=(a,b)=>[a.x-b.x,a.z-b.z]
const report=readFileSync(new URL('../docs/bench/starts333.jsonl',import.meta.url),'utf8').trim().split('\n').map(line=>JSON.parse(line))
for(const map of Object.keys(maps))test(map+' guard experiments preserve the rest of the map and start fog',()=>{
  let original,pair
  for(const formation of formations){
    const {data,towns,guards}=setup(map,formation)
    const {game}=data
    assert.deepEqual(data.fog,updateVision(game))
    assert.equal(checksum(data.replay.initial.game),checksum(game))
    assert.ok(guards.every(g=>g.length===2))
    const fixed=game.entities.filter(e=>e.type!=='soldier')
    if(!original)original=fixed
    assert.deepEqual(fixed,original)
    for(const town of towns){
      const view=playerView(game,town.owner,data.fog[town.owner],false)
      assert.ok(view.entities.every(e=>e.owner===-1||e.owner===town.owner))
    }
    const rows=report.filter(r=>r.map===map&&r.formation===formation)
    assert.deepEqual(rows.map(r=>r.reverse),[false,true])
    for(const row of rows){
      assert.ok([1,3,-1].includes(row.winner)&&row.tick<=24000)
      assert.deepEqual(row.camps.map(c=>c.guards),guards.map(group=>group.map(e=>[+e.x.toFixed(3),+e.z.toFixed(3)])))
      for(const c of row.camps){
        assert.ok(c.seen>0&&c.seen<=c.attack&&c.hit>0&&c.hit<=row.tick)
        assert.ok(c.walked.every(x=>Number.isFinite(x)&&x>=0))
      }
    }
    if(formation==='original')continue
    pair??=guards[0].map(e=>offset(e,towns[0]))
    guards.forEach((group,i)=>group.forEach((e,j)=>{
      assert.ok(landPoint(game.settings,e.x,e.z,footprint(e)))
      for(const other of game.entities)if(other!==e)
        assert.ok(Math.hypot(...offset(e,other))>=footprint(e)+footprint(other))
      const sign=formation==='parallelB'||formation==='opposed'&&i===1?-1:1
      offset(e,towns[i]).forEach((value,k)=>assert.ok(Math.abs(value-sign*pair[j][k])<1e-10))
    }))
  }
})
