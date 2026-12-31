import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Raycaster,Vector3} from 'three'
import {houseModel} from '../web/house.js'

test('three house variants stay grounded inside the 1.65 metre footprint',()=>{
  const roofs=new Set()
  for(let id=0;id<3;id++){
    const root=houseModel(0x4398cc,id)
    assert.ok(root.isGroup)
    assert.equal(root.children.length,3)
    const box=new Box3().setFromObject(root)
    assert.ok(box.min.y<=0 && box.min.y>-.11)
    assert.ok(box.max.y>3.35 && box.max.y<3.70)
    roofs.add(root.getObjectByName('reed').geometry)
    for(const mesh of root.children){
      assert.ok(mesh.castShadow&&mesh.receiveShadow)
      assert.ok(mesh.material.isMeshStandardMaterial)
      assert.ok(mesh.material.normalMap?.image.data.some(x=>x<110))
      assert.ok(mesh.material.map?.image.data.some(x=>x<170))
      const {position,uv,normal}=mesh.geometry.attributes
      assert.ok(uv.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
      for(let i=0;i<position.count;i++)
        assert.ok(Math.hypot(position.getX(i),position.getZ(i))<=1.65)
    }
  }
  assert.equal(roofs.size,3)
})

test('construction and team dye do not affect other copies of a house',()=>{
  const a=houseModel(0x4398cc,1),b=houseModel(0x4398cc,4),c=houseModel(0xc54d32,1)
  a.scale.y=.35
  assert.equal(b.scale.y,1)
  assert.equal(a.getObjectByName('reed').geometry,c.getObjectByName('reed').geometry)
  const timber=node=>node.getObjectByName('wood').geometry.attributes
  assert.equal(timber(a).position,timber(c).position)
  assert.equal(timber(a).color,timber(b).color)
  assert.notDeepEqual(timber(a).color.array,timber(c).color.array)
})

test('the seven front door boards span an adult-sized opening in each era',()=>{
  for(const epoch of [3,6,9,12])for(const id of [0,1,2]){
    const wood=houseModel(0x4398cc,id,epoch).getObjectByName('wood')
    const p=wood.geometry.attributes.position
    const xs=[],ys=[]
    for(let i=0;i<p.count;i++)if(Math.abs(p.getZ(i)-.762)<.00001){
      xs.push(p.getX(i))
      ys.push(p.getY(i))
    }
    assert.equal(new Set(xs).size,14)
    assert.ok(Math.max(...xs)-Math.min(...xs)>.82)
    assert.ok(Math.max(...ys)-Math.min(...ys)>2)
  }
})

test('continental houses fit a dwelling, door and landing inside the four metre site',()=>{
  const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-5,actual+' vs '+expected)
  const team=0x4398cc
  for(const epoch of [3,6,9,12])for(const id of [0,1,2]){
    const home=houseModel(team,id,epoch,1)
    home.updateMatrixWorld()
    const hit=(origin,direction)=>new Raycaster(new Vector3(...origin),new Vector3(...direction))
      .intersectObject(home)[0].point
    // Measure the usable room between the inner faces, at bed and head height.
    for(const y of [.5,1.9])for(const sign of [-1,1]){
      close(hit([0,y,0],[sign,0,0]).x,sign*2.2)
      close(hit([0,y,0],[0,0,sign]).z,sign*1.8)
    }
    const door=id===1?.92:-.92
    for(const dx of [-.54,0,.54]){
      close(hit([door+dx,1,2.61],[0,-1,0]).y,.14)
      assert.equal(new Raycaster(new Vector3(door+dx,1,2.61),new Vector3(0,1,0),0,1.24).intersectObject(home).length,0)
    }
    const boards=home.getObjectByName('wood').geometry.attributes.position
    const xs=[],ys=[]
    for(let i=0;i<boards.count;i++)if(Math.abs(boards.getZ(i)-2.062)<1e-5){
      xs.push(boards.getX(i))
      ys.push(boards.getY(i))
    }
    assert.equal(new Set(xs).size,14)
    close(Math.max(...xs),door+.417)
    close(Math.min(...xs),door-.417)
    close(Math.max(...ys),2.158)
    close(Math.min(...ys),.14)
    for(const mesh of home.children){
      const {position,normal,uv}=mesh.geometry.attributes
      assert.ok(uv.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
      for(let i=0;i<position.count;i++)
        assert.ok(Math.hypot(position.getX(i),position.getZ(i))<=4)
    }
    const timber=node=>node.getObjectByName('wood').geometry.attributes
    const other=houseModel(0xdd7755,id,epoch,1)
    assert.equal(timber(home).position,timber(other).position)
    assert.notDeepEqual(timber(home).color.array,timber(other).color.array)
    assert.notEqual(timber(home).position,timber(houseModel(team,id,epoch)).position)
  }
})
