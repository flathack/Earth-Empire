import test from 'node:test'
import assert from 'node:assert/strict'
import {scatter,tint} from '../web/planet-biome.js'
import {sample} from '../web/travel-samples.js'
import {kernel as k,floatView} from '../web/kernel.js'

test('overlapping windows and revisits keep identical scatter positions and variants',()=>{
  function points(cx,cz,step,seed){
    const values=[]
    scatter(cx,cz,step,34,seed,(x,z,a,b)=>{
      if(x>=-7&&x<=7&&Math.abs(z)<=9)values.push([x,z,a,b])
    })
    return values
  }
  for(const step of [.57,3.8,6.2]){
    const a=points(-15,2,step,42)
    assert.ok(a.length>0)
    assert.deepEqual(points(13,-6,step,42),a)
    assert.notDeepEqual(points(-15,2,step,43),a)
    assert.deepEqual(points(-15,2,step,42),a)
  }
})

test('coastal travel mesh and camp terrain agree on spherical height and tint',()=>{
  const id=1,radius=384,seed=21,n=128
  const pose=floatView(k.globe_camps(id,radius,seed,8),8*175).slice(7*175,7*175+6)
  const [a,b,c,x,y,z]=pose,up=[a,b,c],forward=[x,y,z],right=[y*c-z*b,z*a-x*c,x*b-y*a]
  const base=k.globe_height(id,radius,seed,...up)
  const {position,color,terrainZone}=sample({id,radius,seed,n,up,forward,right,shift:[0,0]})
  let dry=0,wet=0
  for(let i=0;i<position.length/3;i+=19){
    const [u,h,v]=position.subarray(i*3,i*3+3),d=Math.hypot(u,v)
    const normal=floatView(k.globe_step(id,radius,...pose,Math.atan2(u,v),d),3)
    const level=k.globe_height(id,radius,seed,...normal)
    const sea=radius*(Math.cos(d/radius)-1)-base
    assert.ok(Math.abs(terrainZone[i*2+1]-level)<1e-4)
    assert.ok(Math.abs(h-sea-level*Math.cos(d/radius))<1e-4)
    if(level>0)dry++
    else wet++
    const expected=tint(u,v,level,seed)
    assert.ok(expected.every((t,j)=>Math.abs(t-color[i*3+j])<1e-5))
  }
  assert.ok(dry&&wet)
})
