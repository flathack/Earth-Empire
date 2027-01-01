import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {globeChart,transport} from '../web/globe-minimap.js'

test('tactical map and globe overview preserve surface distances and pointer inverses at both poles',()=>{
  for(const radius of [256,1024,2048,8192]){
    for(const y of [-1,1]){
      const up=new Vector3(0,y,0),north=new Vector3(0,0,1)
      for(const span of [80,320,Math.PI*2*radius]){
        const {project,unproject,rim,scale}=globeChart(up,north,radius,span)
        for(const [x,y] of [[300,300],[301,293],[179,416],[598,300],[300,4]]){
          const point=unproject(x,y)
          const [u,v]=project(point)
          assert.ok(Math.hypot(u-x,v-y)<1e-7)
          assert.ok(Math.abs(up.angleTo(new Vector3(...point))*radius-Math.hypot(x-300,y-300)/scale)<1e-6)
        }
        assert.equal(unproject(301+rim,300),null)
      }
    }
  }
})

test('camera heading survives pole and longitude crossings without snapping to a unit',()=>{
  for(const up of [new Vector3(0,1,0),new Vector3(0,0,-1)]){
    const east=new Vector3(1,0,0)
    const start=up.clone().addScaledVector(east,-.01).normalize()
    const end=up.clone().addScaledVector(east,.01).normalize()
    const forward=east.clone().projectOnPlane(start).normalize()
    const heading=transport(start,forward,end)
    assert.ok(heading.dot(east)>.999)
    assert.ok(Math.abs(heading.dot(end))<1e-12)
    assert.ok(transport(end,heading,start).distanceTo(forward)<1e-10)
    assert.ok(transport(start,forward,start.clone().negate()).distanceTo(forward)<1e-10)
  }
})
