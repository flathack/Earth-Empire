import test from 'node:test'
import assert from 'node:assert/strict'
import {formations,layout} from '../web/formations.js'

function verify(slots,count,z){
  assert.equal(slots.length,count)
  for(let i=0;i<count;i++){
    const a=slots[i]
    assert.ok(Number.isFinite(a.facing))
    assert.ok(Math.abs(a.x)<=50&&Math.abs(a.z)<=50)
    if(Math.abs(z)<4)assert.ok(Math.abs(a.x)<5)
    else assert.ok(a.z*Math.sign(z)>=4)
    for(let j=0;j<i;j++){
      const b=slots[j]
      if((a.x-b.x)**2+(a.z-b.z)**2<1.65**2)assert.fail('crowded slots '+i+' and '+j)
    }
  }
}

test('every formation fits either bank, including oblique and incomplete ranks',()=>{
  assert.deepEqual(formations,['short','long','loose','staggered','deep','shallow','circle','outward'])
  for(const kind of formations){
    for(let count=2;count<=200;count++){
      const z=[4,-4,50,-50][count%4],x=count%3?50:-50
      verify(layout(count,x,z,kind,count*0.73),count,z)
    }
    for(const angle of [0,Math.PI/4,Math.PI/2,Math.PI,-Math.PI/3]){
      for(const z of [-4,4,-50,50])verify(layout(200,-50,z,kind,angle),200,z)
    }
  }
})

test('bridge destinations use at most six fixed lanes regardless of heading',()=>{
  for(const kind of formations)for(const count of [2,7,23,55,199,200]){
    const slots=layout(count,-4.99,-3.99,kind,1.3)
    verify(slots,count,-3.99)
    assert.ok(new Set(slots.map(s=>s.x)).size<=6)
    assert.ok(slots.every(s=>s.facing===1.3))
    assert.deepEqual(slots,layout(count,-4.99,-3.99,kind,1.3))
  }
})

test('local right turns towards −Z when heading points along +X',()=>{
  for(const kind of formations){
    const north=layout(19,0,25,kind,0)
    const east=layout(19,0,25,kind,Math.PI/2)
    for(const [i,s] of north.entries()){
      assert.ok(Math.abs(east[i].x-(s.z-25))<1e-10)
      assert.ok(Math.abs(east[i].z-(25-s.x))<1e-10)
      assert.ok(Math.abs(east[i].facing-s.facing-Math.PI/2)<1e-10)
    }
  }
})

test('line variants and wedges have distinct geometry',()=>{
  const shape=kind=>layout(16,0,25,kind)
  const width=kind=>Math.max(...shape(kind).map(p=>p.x))-Math.min(...shape(kind).map(p=>p.x))
  const depth=kind=>new Set(shape(kind).map(p=>p.z)).size
  assert.ok(width('long')>width('short'))
  assert.ok(width('loose')>width('short'))
  assert.ok(new Set(shape('staggered').map(s=>s.x)).size>new Set(shape('long').map(s=>s.x)).size)
  assert.ok(depth('deep')>depth('shallow'))
  for(const kind of ['deep','shallow']){
    const slots=shape(kind)
    assert.equal(slots[0].x,0)
    assert.ok(slots.slice(1).every(s=>s.z<slots[0].z))
  }
})

test('forward and outward circles share slots and differ in facing',()=>{
  for(const count of [2,13,44,45,200]){
    const heading=-1.2
    const forward=layout(count,3,-25,'circle',heading)
    const outward=layout(count,3,-25,'outward',heading)
    for(const [i,s] of outward.entries()){
      assert.deepEqual(forward[i],{x:s.x,z:s.z,facing:heading})
      const angle=Math.atan2(s.x-3,s.z+25)
      assert.ok(Math.cos(angle-s.facing)>1-1e-10)
    }
  }
})

test('empty and solo orders need no rank; reject counts beyond command limits',()=>{
  assert.deepEqual(layout(0,0,0),[])
  assert.deepEqual(layout(1,2,-4,'outward',0.2),[{x:2,z:-4,facing:0.2}])
  for(const n of [-1,0.5,201,Infinity])assert.throws(()=>layout(n,0,20),RangeError)
})
