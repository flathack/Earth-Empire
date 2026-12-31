// Treat each terrain as one observation. Count only absolute majorities
// across both rulesets and all three difficulties, even with timeouts.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {campOf} from './island-bias-lib.mjs'

const variants=['bias','rotation','pickup','wait-order','barracks-order','mine-order','site-order']
const original=[17,42,73,89,137,211]
const extra=[11,23,29,31,37,53,61,67,79,97,101,193]
for(const variant of variants){
  const file=new URL('../docs/bench/island-'+variant+'-218.jsonl',import.meta.url)
  const seeds=new Map()
  for(const line of readFileSync(file,'utf8').trim().split('\n')){
    const row=JSON.parse(line)
    const {seed,group,profile,difficulty,normal,swapped,reverse}=row
    assert.equal(seed,row.geometry.seed)
    assert.ok(original.includes(seed)||extra.includes(seed))
    assert.equal(group,original.includes(seed)?'original':'extra')
    if(!seeds.has(seed))seeds.set(seed,{group,cases:new Set(),wins:[0,0],paired:0,different:[]})
    const map=seeds.get(seed)
    assert.equal(map.group,group)
    assert.ok(['EE','AoC'].includes(profile)&&['easy','medium','hard'].includes(difficulty))
    const key=profile+'/'+difficulty
    assert.ok(!map.cases.has(key))
    map.cases.add(key)
    for(const mode of ['normal','swapped','reverse']){
      const game=row[mode]
      assert.equal(game.replayOk,true)
      assert.ok([0,1,null,-1].includes(game.winner))
      assert.equal(game.camp,campOf(game.winner,mode))
    }
    if(normal.camp!==null)map.wins[normal.camp]++
    // These controls keep the physical camps' turn order identical.
    if(swapped.camp!==null&&reverse.camp!==null){
      map.paired++
      if(swapped.camp!==reverse.camp)map.different.push({seed,profile,difficulty,swapped:swapped.camp,reverse:reverse.camp})
    }
  }
  for(const group of ['original','extra']){
    const maps=[...seeds.values()].filter(m=>m.group===group)
    assert.equal(maps.length,group==='original'?6:12)
    const result={variant,group,first:0,second:0,split:0,open:0,paired:0,different:[]}
    for(const map of maps){
      assert.equal(map.cases.size,6)
      const [a,b]=map.wins
      if(a>3)result.first++
      else if(b>3)result.second++
      else if(a===3&&b===3)result.split++
      else result.open++
      result.paired+=map.paired
      result.different.push(...map.different)
    }
    console.log(JSON.stringify(result))
  }
}
