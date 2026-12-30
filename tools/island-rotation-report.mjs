// Pair by map, edition and AI strength. Never compare only aggregate percentages:
// a different number of games reaching the time limit changes the denominator.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {median,summarizeTriples,campOf} from './island-bias-lib.mjs'

const read=path=>readFileSync(path,'utf8').trim().split('\n').map(line=>JSON.parse(line))
const key=row=>[row.seed,row.profile,row.difficulty].join('/')
const controls=read(process.argv[2]??'docs/bench/island-bias-218.jsonl')
const rotated=read(process.argv[3]??'docs/bench/island-rotation-218.jsonl')
const byKey=new Map(rotated.map(row=>[key(row),row]))
assert.equal(new Set(controls.map(key)).size,108)
assert.equal(controls.length,108)
assert.equal(rotated.length,108)
assert.equal(byKey.size,108)
const modes=['normal','swapped','reverse']
const pairs=controls.map(before=>{
  const after=byKey.get(key(before))
  assert.ok(after,key(before))
  assert.equal(after.group,before.group)
  assert.equal(after.geometry.seed,before.seed)
  const [a,b]=before.geometry.camps
  const [c,d]=after.geometry.camps
  assert.deepEqual(a,c)
  assert.deepEqual(b.town,d.town)
  assert.deepEqual(b.expedition,d.expedition)
  assert.deepEqual(b.distances,d.distances)
  assert.equal(d.barracks1.x,-c.barracks1.x || 0)
  assert.equal(d.barracks1.z,-c.barracks1.z || 0)
  assert.equal(d.orientation.sector,a.orientation.sector)
  assert.notEqual(d.orientation.sector,b.orientation.sector)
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
  const summary={name}
  for(const side of ['before','after']){
    const s=summarizeTriples(list.map(p=>p[side]))
    const games=list.flatMap(p=>modes.map(mode=>p[side][mode]))
    summary[side]={draws:games.filter(g=>g.winner===-1).length,
      limited:games.filter(g=>g.winner===null).length,camp2:s.normalCamp1,decided:s.decidedNormal,medianTicks:median(s.durations),
      medianFood:s.winnerCargoFood.length?median(s.winnerCargoFood):null,
      loserFood:median(s.loserCargoFood),loserMinerals:median(s.loserMinerals),
      medianMinerals:median(s.winnerMinerals),rejections:s.rejectedTotal,replays:s.replayChecked,
      decidedAll:s.decidedNormal+s.decidedSwapped+s.decidedReverse,
      paired:s.swappedReverseDecided,matched:s.swappedMatchesReverseCamp}
  }
  for(const mode of modes)summary[mode]=compare(list,mode)
  console.log(JSON.stringify(summary))
}
for(const [name,list] of Object.entries(Object.groupBy(pairs,({before})=>
  before.geometry.camps.map(c=>c.orientation.sector).join(' / ')))){
  console.log(JSON.stringify({name,pairs:list.length,normal:compare(list,'normal')}))
}
