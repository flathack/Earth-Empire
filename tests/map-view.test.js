import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,PerspectiveCamera,Ray,Vector3} from 'three'
import {surfaceHit,hillPitch} from '../web/map-view.js'
import {terrainHeight,worldSize} from '../web/terrain-rules.js'
import {reflectCamera} from '../web/river.js'

test('all generated sizes support continuous ground picking and sea level',()=>{
  for(let terrainKind=0;terrainKind<7;terrainKind++)for(let mapSize=0;mapSize<8;mapSize++){
    const settings={mapType:'generated',terrainKind,mapSize,mapPlayers:4,seed:42}
    const half=worldSize(settings)/2
    const height=(x,z)=>Math.max(0,terrainHeight(settings,x,z))
    const ray=new Ray(new Vector3(half*.65876,37.28,-half*.5973),new Vector3(0,-1,0))
    const hit=surfaceHit(ray,new Vector3(),half,height)
    assert.equal(hit.x,ray.origin.x)
    assert.equal(hit.z,ray.origin.z)
    assert.ok(Math.abs(hit.y-height(hit.x,hit.z))<1e-5)
    ray.origin.x=half+.001
    assert.equal(surfaceHit(ray,new Vector3(),half,height),null)
    ray.origin.x=half
    assert.ok(surfaceHit(ray,new Vector3(),half,height))
  }
})

test('camera rises above highland occluders and the near ridge wins over ground behind it',()=>{
  const hill=(x,z)=>Math.max(0,8-2*Math.abs(z-5))
  const center=new Vector3()
  const ray=new Ray(new Vector3(0,10,10),new Vector3(0,-1,-1).normalize())
  const hit=surfaceHit(ray,new Vector3(),64,hill)
  assert.ok(Math.abs(hit.z-6)<1e-5)
  const pitch=hillPitch(center,14,0,1,.4,hill)
  assert.ok(pitch>Math.atan2(8,5))
  assert.equal(hillPitch(center,14,0,-1,.4,hill),.4)
})

test('coastal reflections use sea level zero without changing the existing river camera',()=>{
  const camera=new PerspectiveCamera(42,1,.1,360),mirror=new PerspectiveCamera()
  camera.position.set(1,14,3)
  camera.lookAt(0,0,0)
  reflectCamera(camera,mirror,new Matrix4(),0)
  assert.equal(mirror.position.y,-14)
  reflectCamera(camera,mirror,new Matrix4())
  assert.equal(mirror.position.y,-14.64)
})
