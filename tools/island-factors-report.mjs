// Compare the combined and isolated search changes with the same 18-seed baseline.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {median,summarizeTriples,campOf} from './island-bias-lib.mjs'

const read=path=>readFileSync(path,'utf8').trim().split('\n').map(line=>JSON.parse(line))
const key=row=>[row.seed,row.profile,row.difficulty].join('/')

const variant=process.argv[2]??'site-order'
assert.ok(['site-order','pickup-side','barracks-order','mine-order','wait-order'].includes(variant),'Unknown variant: '+variant)
const controls=read(process.argv[3]??'docs/bench/island-bias-218.jsonl')
const trials=read(process.argv[4]??`docs/bench/island-${variant==='pickup-side'?'pickup':variant}-218.jsonl`)
const byKey=new Map(trials.map(row=>[key(row),row]))
assert.equal(new Set(controls.map(key)).size,108)
assert.equal(controls.length,108)
assert.equal(trials.length,108)
assert.equal(byKey.size,108)

const modes=['normal','swapped','reverse']
const pairs=controls.map(before=>{
  const after=byKey.get(key(before))
  assert.ok(after,key(before))
  assert.equal(after.group,before.group)
  assert.equal(after.geometry.seed,before.seed)
  // Compare the recorded start geometry before interpreting results.
  for(const i of [0,1]){
    const a=before.geometry.camps[i],b=after.geometry.camps[i]
    const {expedition:left,...start}=a
    const {expedition:right,...trial}=b
    assert.deepEqual(start,trial)
    if(variant==='pickup-side'){
      assert.notDeepEqual(left.dock,right.dock)
      assert.notDeepEqual(left.rally,right.rally)
    }else if(variant==='wait-order'){
      const {rally:oldWait,...oldRoute}=left
      const {rally:newWait,...newRoute}=right
      assert.deepEqual(oldRoute,newRoute)
      // A shore may have only one viable waiting position.
      assert.ok(oldWait&&newWait)
    }else assert.deepEqual(left,right)
  }
  for(const row of [before,after])for(const mode of modes){
    const game=row[mode]
    assert.ok([0,1,null,-1].includes(game.winner))
    assert.ok(Number.isInteger(game.tick)&&game.tick>0&&game.tick<=36000)
    assert.equal(game.replayOk,true)
    assert.equal(game.camp,campOf(game.winner,mode))
    assert.match(game.hash,/^[a-f0-9]{64}$/)
    if(game.winner===null)assert.equal(game.tick,36000)
  }
  return {before,after}
})

function compare(list,mode){
  const count={same:0,toCamp1:0,toCamp2:0,onlyBefore:0,onlyAfter:0,neither:0}
  const deltas=[]
  for(const {before,after} of list){
    const a=before[mode],b=after[mode]
    if(a.camp===null||b.camp===null){
      if(a.camp!==null)count.onlyBefore++
      else if(b.camp!==null)count.onlyAfter++
      else count.neither++
      continue
    }
    deltas.push(b.tick-a.tick)
    if(a.camp===b.camp)count.same++
    else if(b.camp===1)count.toCamp2++
    else count.toCamp1++
  }
  return {...count,medianTickChange:deltas.length?median(deltas):null}
}

for(const [name,list] of Object.entries({all:pairs,...Object.groupBy(pairs,p=>p.before.group)})){
  const summary={variant,name,
    changedRallies:list.reduce((n,{before,after})=>n+before.geometry.camps.filter((camp,i)=>{
      const a=camp.expedition.rally,b=after.geometry.camps[i].expedition.rally
      return a.x!==b.x||a.z!==b.z
    }).length,0),
    unchangedHashes:list.reduce((n,{before,after})=>n+modes.filter(m=>before[m].hash===after[m].hash).length,0)}
  for(const side of ['before','after']){
    const s=summarizeTriples(list.map(p=>p[side]))
    const games=list.flatMap(p=>modes.map(mode=>p[side][mode]))
    summary[side]={draws:games.filter(g=>g.winner===-1).length,
      limited:games.filter(g=>g.winner===null).length,camp2:s.normalCamp1,decided:s.decidedNormal,medianTicks:median(s.durations),
      medianFood:s.winnerCargoFood.length?median(s.winnerCargoFood):null,
      loserFood:median(s.loserCargoFood),loserMinerals:median(s.loserMinerals),
      medianMinerals:s.winnerMinerals.length?median(s.winnerMinerals):null,rejections:s.rejectedTotal,replays:s.replayChecked,
      decidedAll:s.decidedNormal+s.decidedSwapped+s.decidedReverse,
      paired:s.swappedReverseDecided,matched:s.swappedMatchesReverseCamp,
      sameTick:s.swappedMatchesReverseTick,bothLimited:s.swappedReverseBothLimited,mixed:s.swappedReverseMixed}
  }
  for(const mode of modes)summary[mode]=compare(list,mode)
  console.log(JSON.stringify(summary))
}
