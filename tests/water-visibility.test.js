import test from 'node:test'
import assert from 'node:assert/strict'
import {Frustum,Matrix4,OrthographicCamera,PerspectiveCamera,PlaneGeometry,Vector3} from 'three'
import {coastalPlane,waterVisibility} from '../web/river.js'
import {terrainSegments} from '../web/terrain-rules.js'

// Use the same nonuniform outer 16 cells on each side as the rendered ground.
function terrain(width){
  const cells=terrainSegments(width),n=cells+32
  const mesh=new PlaneGeometry(1,1,n,n).rotateX(-Math.PI/2)
  const p=mesh.attributes.position
  const axis=i=>{
    const d=i-n/2,outside=Math.abs(d)-cells/2
    return outside<=0?d*width/cells:Math.sign(d)*(width/2+outside**2*Math.max(1,width/128))
  }
  for(let z=0;z<=n;z++)for(let x=0;x<=n;x++)p.setXYZ(z*(n+1)+x,axis(x),1,axis(z))
  return {mesh,p,n,index:mesh.index.array,build:()=>waterVisibility(p,n,width)}
}

// A small footprint isolates a triangle interior without seeing any of its vertices.
function overhead(x,z,r=.02){
  const eye=new OrthographicCamera(-r,r,r,-r,.1,30)
  eye.position.set(x,12,z)
  eye.up.set(0,0,-1)
  eye.lookAt(x,0,z)
  eye.updateMatrixWorld()
  return new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse))
}

test('dry inland allows skipping the mirror, but each map edge keeps it active',()=>{
  for(const width of [128,768,1024]){
    const visible=terrain(width).build()
    assert.equal(visible(overhead(0,0,6)),false)
    for(const [x,z] of [[1,0],[0,1],[-1,0],[0,-1]]){
      const edge=width/2
      // The centre is inland. The last metre of the image crosses the border.
      assert.equal(visible(overhead(x*(edge-3),z*(edge-3),4)),true)
      assert.equal(visible(overhead(x*(edge+2),z*(edge+2))),true)
    }
  }
})

test('one vertex at sea level keeps the mirror active even with dry neighbours',()=>{
  const {p,n,build}=terrain(768)
  const i=(n/2-67)*(n+1)+n/2+103
  p.setY(i,0)
  const visible=build()
  assert.equal(visible(overhead(p.getX(i),p.getZ(i))),true)
  assert.equal(visible(overhead(0,0,6)),false)
})

test('every incident triangle of an isolated low vertex can expose water across tile seams',()=>{
  for(const width of [128,1024]){
    const {p,n,index,build}=terrain(width)
    const low=n/2*(n+2)
    p.setY(low,-3)
    const visible=build()
    let count=0
    for(let i=0;i<index.length;i+=3){
      if(index[i]!==low&&index[i+1]!==low&&index[i+2]!==low)continue
      const center=new Vector3()
      for(let j=0;j<3;j++)center.add(new Vector3().fromBufferAttribute(p,index[i+j]))
      center.divideScalar(3)
      assert.ok(center.y<0)
      const view=overhead(center.x,center.z)
      assert.ok(!view.containsPoint(new Vector3(0,0,0)))
      assert.equal(visible(view),true,`width ${width}, triangle ${i/3}`)
      count++
    }
    assert.equal(count,6)
  }
})

test('panning an oblique camera past water does not reuse a stale visibility result',()=>{
  const {p,n,build}=terrain(1024)
  p.setY(n/2*(n+2),-1)
  const visible=build()
  const eye=new PerspectiveCamera(42,16/9,.1,90)
  const view=new Frustum()
  for(const x of [180,8,-180,-8]){
    eye.position.set(x,18,26)
    eye.lookAt(x,0,0)
    eye.updateMatrixWorld()
    view.setFromProjectionMatrix(new Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse))
    assert.equal(view.containsPoint(new Vector3()),Math.abs(x)===8)
    assert.equal(visible(view),Math.abs(x)===8)
  }
})

test('coastal depth follows both triangles of every ground cell including the apron',()=>{
  for(const width of [100,448,768,1024]){
    const {mesh,p}=terrain(width)
    for(let i=0;i<p.count;i++)p.setY(i,Math.sin(p.getX(i))+.03*p.getZ(i))
    const water=coastalPlane(mesh)
    assert.deepEqual(water.index.array,mesh.index.array)
    const {position,bedDepth}=water.attributes
    for(let i=0;i<p.count;i++){
      assert.equal(position.getX(i),p.getX(i))
      assert.equal(position.getZ(i),p.getZ(i))
      assert.equal(position.getY(i),0)
      assert.equal(bedDepth.getX(i),-p.getY(i))
    }
  }
})
