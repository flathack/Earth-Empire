import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {head,hand} from '../web/anatomy.js'

const skin=0xad7754,hair=0x30231c

function validate(geometry,budget){
  assert.ok(geometry.isBufferGeometry)
  assert.deepEqual(Object.keys(geometry.attributes).sort(),['color','normal','position'])
  const {position,normal,color}=geometry.attributes
  assert.ok(geometry.index.count/3<budget)
  assert.ok(geometry.index.array.every(i=>i<position.count))
  for(const attr of [position,normal,color]){
    assert.equal(attr.itemSize,3)
    assert.equal(attr.count,position.count)
    assert.ok(attr.array.every(Number.isFinite))
  }
  assert.ok(color.array.every(v=>v>=0&&v<=1))
  const v=new Vector3()
  for(let i=0;i<normal.count;i++)assert.ok(Math.abs(v.fromBufferAttribute(normal,i).length()-1)<1e-4)
  geometry.computeBoundingBox()
  return geometry.boundingBox
}

test('facial profiles face forward and keep jaw, eyes and skull inside the near rig',()=>{
  for(let i=0;i<12;i++){
    const bare=head(skin,hair,i,false),helmet=head(skin,hair,i,true)
    const box=validate(bare,14000)
    const cap=validate(helmet,14000)
    assert.ok(box.min.y>1.46 && box.min.y<1.50)
    assert.ok(box.max.y>1.73 && box.max.y<1.77)
    assert.ok(cap.max.y<box.max.y)
    assert.ok(box.max.x<.108 && box.min.x>-.108)
    const {position,color}=bare.attributes
    for(const side of [-1,1]){
      const eyes=[]
      for(let j=0;j<position.count;j++){
        const x=position.getX(j)*side
        if(x>.017 && x<.046 && Math.abs(position.getY(j)-1.59)<.005 && position.getZ(j)>.075)
          eyes.push(color.getX(j))
      }
      assert.ok(Math.max(...eyes)-Math.min(...eyes)>.28)
    }
    const nose=position.array.findIndex((v,j)=>j%3===2&&v===box.max.z)
    assert.ok(Math.abs(position.array[nose-2])<.009)
    assert.ok(position.array[nose-1]>1.548 && position.array[nose-1]<1.582)
  }
})

test('twelve distinct jaw profiles survive headgear and hair is tucked under the helmet',()=>{
  function halfWidth(geometry,low,high){
    const p=geometry.attributes.position
    let width=0
    for(let i=0;i<p.count;i++){
      const y=p.getY(i)
      if(y>low&&y<high)width=Math.max(width,Math.abs(p.getX(i)))
    }
    return width
  }
  const jaws=new Set()
  for(let id=0;id<12;id++){
    const bare=head(skin,hair,id),helmet=head(skin,hair,id,true)
    const jaw=halfWidth(bare,1.516,1.518)
    assert.equal(jaw,halfWidth(helmet,1.516,1.518))
    jaws.add(Math.round(10000*jaw))
    if(id===3){
      bare.computeBoundingBox()
      helmet.computeBoundingBox()
      assert.ok(bare.boundingBox.min.z<-.15)
      assert.ok(helmet.boundingBox.min.z>-.13)
    }
    if(id===4){
      assert.ok(halfWidth(bare,1.635,1.655)>.093)
      assert.ok(halfWidth(helmet,1.635,1.655)<.09)
    }
    if(id===3||id===4)assert.ok(helmet.index.count<bare.index.count)
  }
  assert.equal(jaws.size,12)
})

test('relaxed and gripping hands mirror around the wrist without moving the joint',()=>{
  for(const grip of [false,true]){
    const left=hand(skin,-1,grip),right=hand(skin,1,grip)
    const l=validate(left,3000),r=validate(right,3000)
    assert.ok(Math.abs(r.max.y+.252)<.0001)
    assert.equal(l.min.x,-r.max.x)
    assert.ok(grip ? r.min.y>-.38 : r.min.y<-.414)
    assert.ok(r.min.z<-.035&&r.max.z>.044)
    const p=left.attributes.position.array
    assert.ok(right.attributes.position.array.every((v,i)=>v===(i%3===0?-p[i]:p[i])))
    if(grip)assert.ok(r.min.y<-.329&&r.min.x<-.021&&r.max.x>.021)
  }
})

test('palm and five digits have only their proximal edge open, with consistent winding',()=>{
  for(const side of [-1,1])for(const grip of [false,true,'tool']){
    const geo=hand(skin,side,grip),edges=new Set()
    validate(geo,1600)
    const ix=geo.index.array
    for(let i=0;i<ix.length;i+=3)for(let k=0;k<3;k++){
      const a=ix[i+k],b=ix[i+(k+1)%3]
      assert.notEqual(a,b)
      if(!edges.delete(b+','+a)){
        assert.ok(!edges.has(a+','+b))
        edges.add(a+','+b)
      }
    }
    const p=geo.attributes.position
    assert.equal(edges.size,20+5*10)
    for(const edge of edges){
      const a=Number(edge.split(',')[0])
      assert.ok(p.getY(a)>-.349,'no open ends at the fingertips')
    }
  }
})
