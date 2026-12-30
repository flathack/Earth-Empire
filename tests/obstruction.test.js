import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {obstructs} from '../web/obstruction.js'
import {kernel} from '../web/kernel.js'

test('Rust cutaway candidates match camera segments for 2048 targets across map scales',()=>{
  const line=new T.Line3(),nearest=new T.Vector3(),center=new T.Vector3()
  for(const n of [2048,1,77,0]){
    const ptr=kernel.cutaway_rays(n)
    const ends=new Float64Array(kernel.memory.buffer,ptr,3*n)
    const hits=new Uint32Array(kernel.memory.buffer,kernel.cutaway_hits(),n)
    line.start.set(427.125,48.2,-319.186)
    const targets=Array.from({length:n},(_,i)=>{
      const target=new T.Vector3(400+(i%64),1+Math.cos(i),-350+Math.floor(i/64))
      target.clone().sub(line.start).toArray(ends,i*3)
      return target
    })
    for(let i=0;i<80;i++){
      center.set(400+(i*7%61),i%51,-350+(i*13%35))
      const expected=[],allowed=[],r=1+i%10
      targets.forEach((v,index)=>{
        line.end.copy(v)
        const distance=line.closestPointToPoint(center,true,nearest).distanceTo(center)
        if(distance<=r)expected.push(index)
        if(distance<=r+1.01e-9)allowed.push(index)
      })
      const delta=center.clone().sub(line.start)
      const count=kernel.cutaway_candidates(delta.x,delta.y,delta.z,r,false)
      const actual=[...hits.subarray(0,count)]
      // A one-nanometre conservative margin admits grazing rays only.
      assert.deepEqual(actual,allowed.filter(i=>actual.includes(i)))
      assert.ok(expected.every(i=>actual.includes(i)))
      assert.equal(kernel.cutaway_candidates(delta.x,delta.y,delta.z,r,true),Math.min(1,count))
      if(count)assert.equal(hits[0],actual[0])
    }
  }
})

test('static cutaway matches Three.js for indexed and plain geometry, transforms, sides and updates',()=>{
  for(const indexed of [true,false]){
    const source=new T.TorusGeometry(2,.7,12,32)
    const geometry=indexed?source:source.toNonIndexed()
    geometry.computeBoundingBox()
    const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial())
    const probe=new T.Raycaster()
    for(let phase=0;phase<3;phase++){
      if(phase===1){
        geometry.translate(0,1.25,0)
        if(indexed)geometry.index.needsUpdate=true
      }
      if(phase===2)geometry.setDrawRange(3,180)
      mesh.position.set(1,phase,-.5)
      mesh.scale.set(1.25,.84,.57)
      mesh.rotation.set(.2*phase,.65,.37)
      mesh.updateMatrixWorld()
      for(const side of [T.FrontSide,T.BackSide,T.DoubleSide]){
        mesh.material.side=side
        for(let i=0;i<100;i++){
          probe.near=i%4
          probe.far=5+i%8
          probe.ray.origin.set(0,0,8)
          probe.ray.direction.set(Math.sin(i)*3+1,Math.cos(i*.72)*3+phase,-8).normalize()
          const hits=[]
          mesh.raycast(probe,hits)
          assert.equal(obstructs(mesh,probe),hits.length>0)
        }
      }
    }
  }
})

test('static cutaway handles interleaved position attributes and invalidates on buffer updates',()=>{
  for(const indexed of [true,false]){
    const source=new T.TorusGeometry(2,.7,12,32)
    const base=indexed?source:source.toNonIndexed()
    const pos=base.attributes.position
    const stride=6
    const interleaved=new T.InterleavedBuffer(new Float32Array(pos.count*stride),stride)
    for(let i=0;i<pos.count;i++){
      interleaved.array[i*stride]=pos.getX(i)
      interleaved.array[i*stride+1]=pos.getY(i)
      interleaved.array[i*stride+2]=pos.getZ(i)
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.InterleavedBufferAttribute(interleaved,3,0))
    if(indexed)geometry.setIndex(base.index.clone())
    geometry.computeBoundingBox()
    const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial())
    const probe=new T.Raycaster()
    for(let phase=0;phase<2;phase++){
      if(phase===1){
        for(let i=0;i<pos.count;i++)interleaved.array[i*stride+1]+=1.5
        interleaved.needsUpdate=true
        geometry.computeBoundingBox()
        geometry.computeBoundingSphere()
      }
      mesh.position.set(-.4,phase*.5,.2)
      mesh.rotation.set(.15,.4*phase,-.2)
      mesh.updateMatrixWorld()
      for(const side of [T.FrontSide,T.BackSide,T.DoubleSide]){
        mesh.material.side=side
        for(let i=0;i<80;i++){
          probe.near=i%3
          probe.far=5+i%8
          probe.ray.origin.set(0,0,8)
          probe.ray.direction.set(Math.sin(i)*3-.4,Math.cos(i*.72)*3+phase*1.5,-8).normalize()
          const hits=[]
          mesh.raycast(probe,hits)
          assert.equal(obstructs(mesh,probe),hits.length>0)
        }
      }
    }
  }
})
