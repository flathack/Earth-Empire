import {fitWall,fortProgress} from '../web/fort-model.js'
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
      assert.ok(height>3.4&&height<3.5)
    }else if(kind==='gate'){
      assert.ok(width>2&&depth<1.2)
      assert.ok(height>5.65&&height<5.75)
    }else{
      assert.ok(width>1.8&&height>5.6&&height<5.7)
    }
  }
})

test('limestone uses shared mipmapped PBR layers, while construction and team dyes stay local',()=>{
  const tower=fortModel('tower',0x4398cc),other=fortModel('tower',0xc54d32)
  const [stone,cloth]=tower.children
  assert.equal(stone.geometry,other.children[0].geometry)
  assert.notEqual(cloth.geometry,other.children[1].geometry)
  const mat=stone.material
  assert.equal(mat,fortModel('wall',0).children[0].material)
  assert.equal(mat.roughnessMap,mat.aoMap)
  for(const layer of [mat.map,mat.normalMap,mat.roughnessMap]){
    assert.equal(layer.image.data.length,256*256*4)
    assert.equal(layer.wrapS,T.RepeatWrapping)
    assert.ok(layer.generateMipmaps)
  }
  fortProgress(tower,.3)
  assert.ok(stone.scale.y<.4&&!cloth.visible)
  assert.equal(other.children[0].scale.y,1)
  assert.ok(other.children[1].visible)
  fortProgress(tower,1)
  assert.ok(cloth.visible&&stone.scale.y===1)
  for(const [kind,budget] of [['wall',800],['gate',1600],['tower',5000]]){
    const parts=fortModel(kind,1).children
    assert.ok(parts.length<=2)
    assert.ok(parts.reduce((n,m)=>n+m.geometry.index.count/3,0)<=budget)
    for(const mesh of parts)assert.ok(mesh.castShadow&&mesh.receiveShadow)
  }
})

test('the vaulted gate is open below the keystone on both faces',()=>{
  const model=fortModel('gate',0)
  model.updateMatrixWorld()
  for(const side of [-1,1]){
    const hits=(x,y)=>new T.Raycaster(new T.Vector3(x,y,2*side),new T.Vector3(0,0,-side))
      .intersectObject(model).length
    for(const x of [-.35,0,.35])assert.equal(hits(x,1.8),0)
    assert.equal(hits(0,4.96),0)
    assert.ok(hits(0,4.99)>0)
    assert.ok(hits(.96,1)>0)
  }
})

test('wall skins meet at shared midpoints without moving selections or bridging destroyed sections',()=>{
  for(const length of [1,2,2.1,4,9.3,48]){
    const a={x:1.123,z:3.47},b={x:a.x+length*.8,z:a.z+length*.6}
    const points=wallLine(a,b)
    assert.ok(points.length>=2)
    const walls=points.map(p=>({...p,owner:0,type:'wall',hp:450}))
    let end
    for(const [i,p] of points.entries()){
      const node=fortModel('wall',1)
      node.rotation.y=lineFacing(a,b)
      node.position.set(p.x,0,p.z)
      const mesh=node.children[0]
      fitWall(node,p,[],0,points)
      const preview=mesh.scale.x
      fitWall(node,p,walls,0)
      assert.ok(close(preview,mesh.scale.x))
      assert.equal(node.position.x,p.x)
      assert.equal(node.position.z,p.z)
      const center=Math.hypot(p.x-a.x,p.z-a.z)+mesh.position.x
      if(i)assert.ok(close(end-(center-.905*mesh.scale.x),.014))
      end=center+.905*mesh.scale.x
    }
  }
  const node=fortModel('wall',1),p={x:0,z:0}
  const tower={x:2.12,z:0,owner:0,hp:900,type:'tower'}
  fitWall(node,p,[tower],0)
  assert.ok(node.children[0].position.x>0)
  for(const changes of [{hp:0},{owner:1},{planned:true},{x:3}]){
    fitWall(node,p,[{...tower,...changes}],0)
    assert.equal(node.children[0].position.x,0)
  }
})

test('a lone end follows its pier on first load, with all epoch trim attached',()=>{
  const wall={id:1,type:'wall',owner:0,x:1.125,z:-4.7,hp:450}
  for(const [type,d,width] of [['gate',1.5,1.36],['gate',2.4,1.36],['tower',2.12,.88]]){
    const pier={...wall,id:2,type,x:wall.x+.8*d,z:wall.z+.6*d}
    const entities=[wall,pier]
    const facing=wallFacing(wall,entities)
    assert.ok(near(facing,lineFacing(wall,pier)))
    for(const changes of [{hp:0},{owner:1},{planned:true},{x:8}]){
      assert.equal(wallFacing(wall,[wall,{...pier,...changes}],.2),.2)
    }
    for(const epoch of [6,9,12]){
      const root=fortModel('wall',0x4398cc,epoch)
      root.rotation.y=facing
      const ring=new T.Group()
      root.add(ring)
      const [masonry,trim]=root.children
      for(const progress of [.5,1]){
        fortProgress(root,progress)
        fitWall(root,wall,entities,0)
        assert.equal(trim.visible,progress===1)
        assert.equal(trim.position.x,masonry.position.x)
        assert.equal(trim.scale.x,masonry.scale.x)
        assert.ok(close(trim.position.x+.905*trim.scale.x,d-width+.007))
        assert.equal(ring.position.x,0)
        assert.equal(ring.scale.x,1)
      }
      fitWall(root,wall,[wall],0)
      assert.equal(trim.position.x,0)
      assert.equal(trim.scale.x,masonry.scale.x)
    }
  }
})
