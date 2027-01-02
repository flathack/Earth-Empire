import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {kernel} from '../web/kernel.js'
import {chartJob,coastChart,rippleMap,seaUniforms,shoreDistance,COAST_SPAN} from '../web/globe-sea.js'
import {shoreLife} from '../web/shore-life.js'

const radius=2048,seed=42,height=(x,y,z)=>kernel.globe_height(0,radius,seed,x,y,z)
// The first beach on a parallel circle.
function coastAt(lat){
  const y=Math.sin(lat),r=Math.cos(lat),point=a=>new T.Vector3(r*Math.cos(a),y,r*Math.sin(a))
  for(let a=0;a<6.28;a+=2/radius)if(height(...point(a))<0&&height(...point(a+2/radius))>=0)return point(a+1/radius)
}
const centre=coastAt(.3)

test('the coast chart matches the surface of the simulation',()=>{
  const job=chartJob(centre,radius,seed,height)
  assert.equal(job.work(),true)
  let shores=0
  for(let i=0;i<300;i++){
    const a=i*2.4,d=(COAST_SPAN*.45)*Math.sqrt(i/300)/radius
    const p=centre.clone().addScaledVector(job.east,d*Math.cos(a)).addScaledVector(job.north,d*Math.sin(a)).normalize()
    const [level,shore,kind,weed]=job.read(p),real=height(...p)
    assert(Math.abs(level-real)<.6,`${level} instead of ${real}`)
    assert(Math.abs(shore)<=90)
    if(Math.abs(real)>.6)assert.equal(Math.sign(shore),Math.sign(real),`${shore} at ${real} (${level})`)
    if(real<14&&real>-60&&Math.abs(level)<13){assert(kind>-.3&&kind<1.3);assert(weed>=0&&weed<=1)}
    if(Math.abs(shore)<20)shores++
  }
  assert(shores>5)
  assert.equal(job.read(centre.clone().negate()),null)
})

test('the distance to the shore stays bounded on flat ground',()=>{
  assert.equal(shoreDistance(2,.2),10)
  assert.equal(shoreDistance(-50,0),-90)
  assert.equal(shoreDistance(0,0),0)
})

test('a chart is sampled in portions and never on the Moon',()=>{
  const uniforms=seaUniforms(),chart=coastChart(uniforms)
  let frames=0
  while(!uniforms.coastSpan.value){chart.update(centre,0,radius,seed,height);assert(++frames<2000)}
  assert.equal(uniforms.coastSpan.value,COAST_SPAN)
  assert(uniforms.coastUp.value.distanceTo(centre)<1e-6)
  const first=chart.version
  chart.update(centre,0,radius,seed,height)
  assert.equal(chart.version,first)
  chart.update(centre,1,384,seed,height)
  assert.equal(uniforms.coastSpan.value,0)
  assert.equal(chart.read(centre),null)
})

test('waves tile without a seam',()=>{
  const {data,width}=rippleMap(128).image,at=(x,y)=>data[4*((y%width)*width+x%width)+2]
  let inner=0,edge=0
  for(let i=0;i<width;i++){
    inner=Math.max(inner,Math.abs(at(40,i)-at(41,i)),Math.abs(at(i,40)-at(i,41)))
    edge=Math.max(edge,Math.abs(at(width-1,i)-at(0,i)),Math.abs(at(i,width-1)-at(i,0)))
  }
  assert(edge<=inner*1.8,`${edge} against ${inner}`)
})

test('plants and animals keep to their own side of the shore',()=>{
  const job=chartJob(centre,radius,seed,height)
  job.work()
  const point=(x,z)=>centre.clone().addScaledVector(job.east,x/radius).addScaledVector(job.north,z/radius).normalize()
  const kit={tuft:new T.BoxGeometry(),rockGeo:new T.BoxGeometry(),stalks:new T.MeshLambertMaterial(),rockMat:new T.MeshStandardMaterial()}
  function build(climate,frozen=false){
    const clock={value:12}
    return shoreLife(new T.Group(),{place:(x,z)=>new T.Matrix4().makeTranslation(x,0,z),read:(x,z)=>job.read(point(x,z)),
      climate:()=>climate,frozen:()=>frozen,seed,clock,kit})
  }
  const life=build(0)
  for(const [x,z] of [[0,0],[120,0],[-120,0],[0,120],[0,-120]]){
    life.update(x,z)
    const matrix=new T.Matrix4(),at=new T.Vector3()
    for(const mesh of life.meshes)for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      at.setFromMatrixPosition(matrix)
      assert(matrix.elements.every(Number.isFinite),mesh.name)
      const [level,shore]=job.read(point(at.x,at.z))
      if(mesh.name==='kelp')assert(level<0)
      if(mesh.name==='driftwood')assert(shore>3)
    }
    const copy=build(0)
    copy.update(x,z)
    assert.deepEqual(copy.report(),life.report())
  }
  const ice=build(1,true)
  ice.update(0,0)
  for(const name of ['shoals','leaping-fish','gulls','whales','feeding-rings'])assert.equal(ice.report()[name],0)
})
