import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {Matrix4,PerspectiveCamera,Vector3,Vector4} from 'three'
import {cameraPitch} from '../web/camera.js'
import {reflectCamera} from '../web/river.js'

test('all terrain scans are local, unchanged and accounted for',()=>{
  const files=JSON.parse(readFileSync(new URL('../assets/terrain.json',import.meta.url)))
  const directory=new URL('../web/terrain/',import.meta.url)
  assert.equal(files.length,10)
  const names=files.map(f=>new URL(f.url).pathname.split('/').pop())
  assert.deepEqual(readdirSync(directory).sort(),names.toSorted())
  for(const [i,file] of files.entries()){
    assert.equal(new URL(file.url).origin,'https://dl.polyhaven.org')
    const data=readFileSync(new URL(names[i],directory))
    assert.equal(data.length,file.bytes)
    assert.equal(createHash('sha256').update(data).digest('hex'),file.sha256)
  }
})

test('camera raises at an obstruction while leaving distant and unobstructed views alone',()=>{
  const center={x:-5,z:10},s=Math.sin(-.38),c=Math.cos(-.38)
  const base=cameraPitch(center,11,s,c,[])
  const town={x:-10,z:16,type:'town'}
  const high=cameraPitch(center,11,s,c,[town])
  assert.ok(high>base+.4&&high<=1.24)
  assert.ok(cameraPitch(center,11,s,c,[{...town,type:'university'}])>base)
  for(const ignored of [{...town,planned:true},{...town,z:5},{...town,x:15},{...town,type:'soldier'}])
    assert.equal(cameraPitch(center,11,s,c,[ignored]),base)
  assert.equal(cameraPitch(center,38,s,c,[town]),cameraPitch(center,38,s,c,[]))
})

test('river camera mirrors visible geometry, clips submerged objects and keeps the original camera intact',()=>{
  const camera=new PerspectiveCamera(42,16/9,.1,360)
  const mirror=new PerspectiveCamera(),matrix=new Matrix4()
  for(const height of [3,9,26]){
    camera.position.set(6,height,11)
    camera.lookAt(0,-.32,0)
    const original=camera.projectionMatrix.clone()
    reflectCamera(camera,mirror,matrix)
    assert.equal(mirror.position.y,-.64-height)
    assert.ok(original.equals(camera.projectionMatrix))
    const pt=new Vector3(1,1,0).applyMatrix4(matrix)
    const equivalent=new Vector3(1,-1.64,0).project(camera)
    assert.ok(Math.abs(pt.x+equivalent.x)<1e-6&&Math.abs(pt.y-equivalent.y)<1e-6)
    for(const y of [-.35,-.32,-.29]){
      const v=new Vector4(0,y,0,1).applyMatrix4(mirror.matrixWorldInverse).applyMatrix4(mirror.projectionMatrix)
      if(y===-.32)assert.ok(Math.abs(v.z+v.w)<1e-6)
      else assert.equal(v.z>=-v.w,y>-.32)
    }
  }
})

import {Scene,Box3} from 'three'
import {skiff} from '../web/skiff.js'
import {wildlife} from '../web/wildlife.js'

test('moored boat rests across the waterline and leaves room for the swimming ducks',()=>{
  const scene=new Scene()
  const bob=skiff(scene),swim=wildlife(scene)
  const boat=scene.getObjectByName('fishing-skiff')
  const mooring=scene.getObjectByName('mooring')
  const [a,b]=scene.children.filter(m=>m!==boat&&m!==mooring)
  const fixed=mooring.position.clone()
  for(let i=0;i<800;i++){
    bob(i*.1)
    swim(i*.1)
    const box=new Box3().setFromObject(boat)
    assert.ok(box.min.y<-.32&&box.max.y>0)
    assert.ok(box.max.z<3.4&&box.max.x< -5)
    assert.ok(box.max.x-box.min.x>3.9)
    assert.ok(fixed.equals(mooring.position))
    for(const duck of [a,b])assert.ok(box.distanceToPoint(duck.position)>.35)
  }
})
