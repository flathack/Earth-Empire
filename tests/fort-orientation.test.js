import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {lineFacing,wallFacing,fortFacing} from '../web/fort-orientation.js'
import {wallLine} from '../web/forts.js'
import {fortModel} from '../web/models.js'

const close=(a,b)=>Math.abs(a-b)<1e-9
const near=(a,b,tolerance=1e-9)=>{
  const diff=Math.abs(a-b)%Math.PI
  return diff<tolerance||Math.abs(diff-Math.PI)<tolerance
}

test('wall facing follows the exact free direction and its opposite',()=>{
  assert.ok(close(lineFacing({x:0,z:0},{x:5,z:0}),0))
  assert.ok(close(lineFacing({x:0,z:0},{x:0,z:5}),-Math.PI/2))
  const diagonal=lineFacing({x:-3.123,z:4.567},{x:5.789,z:13.371})
  const expected=Math.atan2(-(13.371-4.567),5.789+3.123)
  assert.ok(near(diagonal,expected))
  assert.ok(near(lineFacing({x:5.789,z:13.371},{x:-3.123,z:4.567}),diagonal))
  assert.equal(lineFacing({x:1,z:1},{x:1,z:1}),0)
  assert.equal(lineFacing({x:0,z:0},{x:NaN,z:1}),0)
})

test('straight and diagonal chains align every piece and survive destruction',()=>{
  const a={x:-18.37,z:6.21},b={x:9.44,z:23.07}
  const points=wallLine(a,b)
  assert.ok(points.length>=2)
  const walls=points.map((point,i)=>({id:i+1,type:'wall',owner:0,hp:1,...point}))
  const expected=lineFacing(a,b)
  for(const wall of walls)assert.ok(near(wallFacing(wall,walls),expected))
  // Destroying pieces keeps the remaining run aligned to the same axis.
  const alive=walls.filter(wall=>wall.id!==1&&wall.id!==2&&wall.id!==12)
  for(const wall of alive)assert.ok(near(wallFacing(wall,alive),expected))
  // Removing every neighbour keeps the previous rotation instead of snapping.
  assert.equal(wallFacing({id:99,type:'wall',owner:0,x:50,z:50},alive,0.37),0.37)
})

test('gates and towers take the adjoining wall axis; enemies and plans do not steer',()=>{
  const angle=0.91,u={x:Math.cos(angle),z:-Math.sin(angle)}
  const expected=lineFacing({x:0,z:0},u)
  const gate={id:20,type:'gate',owner:0,x:0,z:0}
  const left={id:21,type:'wall',owner:0,x:-2.4*u.x,z:-2.4*u.z,hp:1}
  const right={id:22,type:'wall',owner:0,x:2.4*u.x,z:2.4*u.z,hp:1}
  const entities=[gate,left,right]
  const facing=fortFacing('gate',gate,entities)
  assert.ok(near(facing,expected))
  const turned=new T.Object3D()
  turned.rotation.y=facing
  turned.updateMatrixWorld()
  const axis=new T.Vector3(1,0,0).transformDirection(turned.matrixWorld)
  assert.ok(close(axis.x,u.x))
  assert.ok(close(axis.z,u.z))
  assert.ok(near(fortFacing('gate',gate,[gate,right]),expected))
  assert.ok(near(fortFacing('tower',{id:23,type:'tower',owner:0,x:-1.4*u.x,z:-1.4*u.z},[left,right]),expected))
  assert.equal(fortFacing('gate',gate,[gate],0.2),0.2)
  assert.equal(fortFacing('wall',{id:24,type:'wall',owner:0,x:0,z:0},[gate,left,right],0),0)
  const enemies=[gate,{...left,owner:1},{...right,owner:1},{...left,id:25,owner:0,planned:true}]
  assert.equal(fortFacing('gate',gate,enemies,0),0)
})

test('fort models put their wall, arch and cap geometry along local x',()=>{
  for(const kind of ['wall','gate','tower']){
    const root=fortModel(kind,0x4398cc)
    const mesh=root.children[0]
    assert.ok(mesh.isMesh)
    assert.ok(mesh.castShadow&&mesh.receiveShadow)
    mesh.geometry.computeBoundingBox()
    const {min,max}=mesh.geometry.boundingBox
    const width=max.x-min.x,depth=max.z-min.z,height=max.y-min.y
    if(kind==='wall'){
      assert.ok(width>depth*1.3)
      assert.ok(height>1.3&&height<1.7)
    }else if(kind==='gate'){
      assert.ok(width>2&&depth<1.2)
      assert.ok(height>2.5)
    }else{
      assert.ok(width>1.8&&height>3)
    }
  }
})
