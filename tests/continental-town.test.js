import assert from 'node:assert/strict'
import test from 'node:test'
import {Box3,Raycaster,Vector3} from 'three'
import {continentalTown} from '../web/continental-town.js'

const blue=0x4398cc,red=0xc54d32
const stages=['settlement','town','capital']
function near(actual,expected){assert.ok(Math.abs(actual-expected)<1e-5,actual+' vs '+expected)}
for(const type of stages)for(const epoch of type==='town'?[3,6,9,12,14,15]:[3,6,9,12]){
  test('continental '+type+' has a clear approach and usable offices in epoch '+epoch,()=>{
    const root=continentalTown(type,blue,epoch)
    root.updateMatrixWorld(true)
    const door=new Box3().setFromObject(root.getObjectByName(type+'-door'),true)
    near(door.min.x,-.9)
    near(door.max.x,.9)
    near(door.min.y,.14)
    near(door.max.y,2.34)
    near(door.max.z,type==='town'&&epoch>=12?2.617:2.55) // Includes modern pull handles.
    const ray=new Raycaster()
    function hit(x,y,z,dx,dy,dz){
      ray.set(new Vector3(x,y,z),new Vector3(dx,dy,dz))
      return ray.intersectObject(root)[0]
    }
    const floor=(x,z,y=2.335)=>hit(x,y,z,0,-1,0).point.y
    for(const x of [-.89,-.53,0,.53,.89]){
      for(const z of [-2,0,2,2.67,2.86,2.99])near(floor(x,z),.14)
      near(hit(x,.15,0,0,1,0).point.y,2.86)
    }
    for(const sign of [-1,1]){
      near(hit(0,1.12,0,sign,0,0).distance,3.75)
      near(hit(-2,1.12,0,0,0,sign).distance,2.25)
      near(floor(-2.48,sign),.975)
      near(floor(-1.6,sign),.14)
      if(type==='settlement')near(floor(2.48,sign),.975)
    }
    if(type!=='settlement'){
      near(floor(0,0,5),3.02)
      near(hit(0,3.03,0,0,1,0).point.y,5.74)
      for(const dx of [-.52,0,.52]){
        near(floor(2.08+dx,.73),.14)
        near(floor(3.17+dx,.73,5),3.02)
        for(const z of [-2.24,-1.26])near(floor(2.08+dx,z,5),1.58)
        for(let i=1;i<=7;i++){
          const low=.85-.28*i,high=-1.39+.28*i
          near(floor(2.08+dx,low,5),.14+.18*i)
          near(floor(3.17+dx,high,5),1.58+.18*i)
        }
      }
    }
    const tiles=root.getObjectByName(type+'-tile')
    assert.equal(root.children.length,epoch===3?5:4)
    if(epoch===3){
      const plaster=root.getObjectByName(type+'-clay').material
      assert.notEqual(tiles.material.normalMap,plaster.normalMap)
      assert.notEqual(tiles.material.map,plaster.map)
      assert.ok(new Box3().setFromObject(tiles,true).min.y>2.8)
    }else assert.equal(tiles,undefined)
    let triangles=0
    for(const mesh of root.children){
      assert.ok(mesh.castShadow&&mesh.receiveShadow)
      assert.ok(mesh.material.isMeshStandardMaterial&&mesh.material.map&&mesh.material.normalMap)
      const {position,normal,uv}=mesh.geometry.attributes
      triangles+=position.count/3
      assert.ok(normal.array.every(Number.isFinite)&&uv.array.every(Number.isFinite))
      for(let i=0;i<position.count;i++){
        assert.ok(Math.hypot(position.getX(i),position.getZ(i))<5.68)
        assert.ok(position.getY(i)>=-.021&&position.getY(i)<=12.7)
      }
    }
    assert.ok(triangles<9000)
  })
}

test('continental promotion and epoch changes preserve independent team materials and poses',()=>{
  const models=new Set()
  for(const type of stages)for(const [a,b] of [[1,5],[6,8],[9,11],[12,15]]){
    const first=continentalTown(type,blue,a),second=continentalTown(type,red,type==='town'&&a===12?13:b)
    const flag=first.getObjectByName(type+'-team'),other=second.getObjectByName(type+'-team')
    models.add(flag.geometry)
    assert.equal(flag.geometry,other.geometry)
    assert.equal(flag.material.color.getHex(),blue)
    assert.equal(other.material.color.getHex(),red)
    flag.position.y=-1
    assert.equal(continentalTown(type,blue,b).getObjectByName(type+'-team').position.y,0)
  }
  assert.equal(models.size,12)
  assert.throws(()=>continentalTown('house',blue),/Unsupported civic stage/)
})
