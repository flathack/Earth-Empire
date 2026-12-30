import test from 'node:test'
import assert from 'node:assert/strict'
import {completeChoices} from '../src/civilizations.js'
import {bonuses,choiceVersion,points,toggleBonus} from '../web/civilizations.js'

// Frozen v20 prices, independent of the WASM pricing functions.
// Each row has its own pair surcharge, even when two rows cost the same.
const groups=[
  [6,[0,1,2,3,4,5,69],[11,13,9,11,11,9,9]], // economy
  [2,[6,7,8,9,11,87],[1,20,25,3,4,2]], // civilian
  [0,[10,70,71],[9,10,4]], // general
  [4,[12,13,14,15,16,17,18],[3,8,4,4,5,4,2]], // archer
  [4,[19,20,21,22,23,24,25],[3,8,4,4,5,4,2]], // mounted
  [5,[26,27,28,29,30,31,32],[4,9,5,5,6,5,3]], // infantry
  [3,[33,34,35,36,37,38],[2,7,3,3,3,2]], // sword
  [3,[39,40,41,42,43,44],[2,7,3,3,3,2]], // spear
  [2,[45,46,47,48,49,50,51],[1,3,2,2,2,2,1]], // siege
  [4,[52,53,54,55,56,57,58],[3,8,4,4,5,4,2]], // field guns
  [2,[59,60,61,62,63],[2,4,2,4,2]], // priest
  [2,[64,65,66,67,68],[1,3,2,4,2]], // prophet
  [3,[72,73,74,75,76,77],[2,7,3,3,4,3]], // frigate
  [3,[78,79,80,81],[2,7,3,3]], // ferry
  [3,[82,83,84,85,86],[3,4,11,4,11]], // buildings
  [3,[88,89,90,91,92,93],[2,7,3,3,3,2]], // sword cavalry
  [3,[94,95,96,97,98,99],[2,7,3,3,3,2]], // spear cavalry
]

function check(ids){
  let total=0
  for(const [fee,members,prices] of groups){
    const selected=members.filter(id=>ids.includes(id))
    total+=fee*selected.length*(selected.length-1)/2
    for(const id of selected)total+=prices[members.indexOf(id)]
  }
  const mask=ids.reduce(toggleBonus,0)
  assert.equal(points(mask),total,String(ids))
  for(const profile of ['EE','AoC']){
    const choice={profile,preset:0,version:choiceVersion(mask),mask}
    const settings={profile,civilizations:'custom'}
    assert.equal(completeChoices(settings,['human'],[choice]),total>0&&total<=100,String(ids))
  }
  assert.equal(ids.toReversed().reduce(toggleBonus,mask),0)
}

test('v20 prices every category subset and every cross-category pair in both profiles',()=>{
  const ids=groups.flatMap(([,members])=>members).sort((a,b)=>a-b)
  assert.deepEqual(ids,bonuses.map(b=>b.id))
  for(const [,members] of groups){
    for(let bits=0;bits<2**members.length;bits++)
      check(members.filter((_,i)=>bits&(1<<i)))
  }
  for(const a of ids){
    for(const b of ids)if(a<b)check([a,b])
  }
})

test('each bonus can enter a 100-point draft but cannot bypass the limit at 101',()=>{
  for(const {id} of bonuses){
    const own=groups.find(([,members])=>members.includes(id))
    const price=own[2][own[1].indexOf(id)]
    // Pick at most one bonus from each other group to avoid pair surcharges.
    const drafts=new Map([[price,[id]]])
    for(const group of groups){
      if(group===own)continue
      const [,members,prices]=group
      for(const [spent,ids] of [...drafts]){
        for(const [i,bonus] of members.entries()){
          const next=spent+prices[i]
          if(next<=101&&!drafts.has(next))drafts.set(next,[...ids,bonus])
        }
      }
      if(drafts.has(100)&&drafts.has(101))break
    }
    for(const limit of [100,101]){
      assert.ok(drafts.has(limit),id+' at '+limit)
      check(drafts.get(limit))
    }
  }
})
