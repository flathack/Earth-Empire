import test from 'node:test'
import assert from 'node:assert/strict'
import {person,detail,pose} from '../web/people.js'
import {releaseRig} from '../web/rig.js'
import {presets,presetChoice,validChoice} from '../web/civilizations.js'

test('all 44 named peoples keep their Rust bonus masks and localized names',()=>{
  for(const [profile,list] of Object.entries(presets)){
    assert.equal(list.length,profile==='EE'?21:23)
    for(const lang of [0,1]){
      const names=list.map(pair=>pair[lang].split(' · ')[1])
      assert.ok(names.every(Boolean))
      assert.equal(new Set(names).size,list.length)
    }
    for(let i=1;i<=list.length;i++)
      assert.ok(validChoice({profile,civilizations:'preset'},presetChoice(profile,i)))
  }
})

test('wardrobes survive tool and detail changes and reuse six individual patterns',()=>{
  const make=(id,nation)=>person(false,0x337daa,id,'spear','villager',3,nation)
  const people=Array.from({length:6},(_,id)=>make(id,1))
  const a=people[0],b=make(6,1),c=make(0,2),d=make(0,9)
  const geo=p=>p.getObjectByName('figure').geometry
  for(const distance of [4,35,80,4]){
    for(const p of [...people,b,c,d]){
      detail(p,distance)
      pose(p,{id:1,resource:'wood',order:{type:'gather'}},500,false)
    }
    assert.equal(geo(a),geo(b))
    assert.notDeepEqual(geo(a).attributes.color.array,geo(c).attributes.color.array)
    assert.notDeepEqual(geo(a).attributes.position.array,geo(d).attributes.position.array)
    for(const p of people.slice(1))assert.notDeepEqual(geo(p).attributes.color.array,geo(a).attributes.color.array)
  }
  for(const p of [...people,b,c,d])releaseRig(p)
})
