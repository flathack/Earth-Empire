import test from 'node:test'
import assert from 'node:assert/strict'
import {person,detail,pose} from '../web/people.js'
import {releaseRig} from '../web/rig.js'
import {presets,presetChoice,validChoice} from '../web/civilizations.js'

test('all 45 named peoples keep their Rust bonus masks and localized names',()=>{
  for(const [profile,list] of Object.entries(presets)){
    assert.equal(list.length,profile==='EE'?21:24)
    for(const lang of [0,1]){
      const names=list.map(pair=>pair[lang].split(' · ')[1])
      assert.ok(names.every(Boolean))
      assert.equal(new Set(names).size,list.length)
    }
    for(let i=1;i<=list.length;i++)
      assert.ok(validChoice({profile,civilizations:'preset'},presetChoice(profile,i)))
  }
})

test('wardrobes survive tool and detail changes and reuse twelve individual patterns',()=>{
  const make=(id,nation)=>person(false,0x337daa,id,'spear','villager',3,nation)
  const people=Array.from({length:12},(_,id)=>make(id,1))
  const a=people[0],b=make(12,1),c=make(0,2),d=make(0,9)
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

test('six adult proportions persist across clothing, tools and detail levels without changing the map position',()=>{
  const sizes=new Set(),shoulders=new Set()
  for(let id=0;id<6;id++){
    const root=person(false,0x337daa,id)
    root.position.set(13,2,-11)
    const size=root.scale.y
    assert.ok(size>=.94&&size<=1.06)
    sizes.add(size)
    shoulders.add(root.children[2].children[1].position.x)
    const clothed=person(false,0x337daa,id,'spear','villager',4,6)
    assert.equal(clothed.scale.y,size)
    for(const range of [8,38,78,8]){
      detail(root,range)
      pose(root,{id,resource:'wood',order:{type:'gather'}},500,false,()=>2)
      assert.deepEqual(root.scale.toArray(),[size,size,size])
      assert.deepEqual(root.position.toArray(),[13,2,-11])
    }
    releaseRig(root)
    releaseRig(clothed)
  }
  assert.equal(sizes.size,6)
  assert.equal(shoulders.size,6)
})

test('historical cuts enter and leave the geometry cache at period boundaries',()=>{
  for(const [nation,before,during,after] of [[1,2,3,5],[6,3,4,5],[2,6,7,8]]){
    const people=[before,during,after].map(epoch=>person(false,0x337daa,4,'spear','villager',epoch,nation))
    for(const distance of [4,35,80]){
      for(const p of people)detail(p,distance)
      const [a,b,c]=people.map(p=>p.getObjectByName('figure').geometry)
      assert.equal(a===b,nation===2)
      assert.equal(b===c,nation===6)
      assert.ok(b.attributes.position.array.every(Number.isFinite))
    }
    people.forEach(releaseRig)
  }
})

test('woven garments follow the selected EE and AoC presets in every detail level',async()=>{
  const {kernel}=await import('../web/kernel.js')
  const rows=[
    ['Egyptians',3,4],['Greeks',4,5],['Inca',6,7],
    ['Romans',4,5],['Norse',5,6],['Mongols',6,6],
    ['Japanese',7,8],['Koreans',7,8],['Chinese',7,8],
    ['Maya',5,7],
    ['Aztecs',6,7],
    ['Zapotecs',5,7],
    ['Akan',8,8],
    ['Ethiopians',7,8],
    ['Kushites',4,5],
    ['Persians',4,4],
    ['Scythians',4,4],
    ['Sumerians',3,4],
    ['Minoans',4,4],
    ['Phoenicians',4,4],
    ['Babylonians',4,4],
    ['Celts',4,4],
    ['Finns',6,6],
    ['Old Prussians',6,6],
    ['Swedes',6,6],
    ['Franks',5,5],
    ['Slavs',6,6],
    ['Britons',4,4],
    ['Saxons',5,5],
    ['Hittites',4,4],
    ['Khmer',6,6],
    ['Nabataeans',4,4],
    ['Etruscans',4,4],
    ['Carthaginians',4,4],
    ['Armenians',6,6],
    ['Georgians',6,6],
    ['Tibetans',8,8],
    ['Haudenosaunee',8,8],
    ['Muisca',7,7],
    ['Polynesians',7,7],
    ['Swahili',8,8],
    ['Malians',6,6],
    ['Bengalis',8,8],
    ['Portuguese',7,7],['Spanish',7,8]
  ]
  const all=[...presets.EE,...presets.AoC]
  assert.equal(rows.length,all.length)
  for(const [i,[nation,first,last]] of rows.entries()){
    const h=1+all.findIndex(([,name])=>name.endsWith(' · '+nation))
    assert.ok(h>0)
    for(let age=1;age<=15;age++)
      assert.equal(kernel.figure_textile(h,age),age>=first&&age<=last?1+i:0,nation)
    for(const id of [0,1,2,3,4,5]){
      const root=person(false,0x337daa,id,'spear','villager',first,h)
      const sizes=[]
      for(const range of [4,35,80,4]){
        detail(root,range)
        pose(root,{id,resource:'wood',order:{type:'gather'}},500,false)
        const geom=root.getObjectByName('figure').geometry
        const {position,normal,color}=geom.attributes
        for(const a of [position,normal,color])assert.ok(a.array.every(Number.isFinite),nation)
        sizes.push(position.count)
      }
      assert.ok(sizes[0]>sizes[1]&&sizes[1]>sizes[2]&&sizes[0]===sizes[3],nation)
      releaseRig(root)
    }
  }
})
