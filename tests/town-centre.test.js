import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Raycaster,Vector3} from 'three'
import {townCentre,townPeriod,nextTownPeriod,townStyle,townSmoke} from '../web/town-centre.js'
import {roofDetail} from '../web/lodge.js'
import {footprint} from '../web/construction.js'

const blue=0x4398cc,red=0xc54d32,epochs=Array.from({length:15},(_,i)=>i+1)

test('seven periods cover all epochs without gaps',()=>{
  assert.deepEqual(epochs.map(townPeriod),[0,0,1,1,2,2,3,3,4,4,4,5,5,6,6])
  assert.equal(townPeriod(undefined),townPeriod(3))
  assert.equal(nextTownPeriod(1),3)
  assert.equal(nextTownPeriod(11),12)
  assert.equal(nextTownPeriod(14),15)
  assert.equal(nextTownPeriod(15),undefined)
  assert.deepEqual([12,14,15].map(townStyle),[5,6,7])
})

for(const capital of [false,true])for(const large of [false,true])test((large?'large ':'compact ')+(capital?'capitals':'town centres')+' stand out, fit their plot and keep the door free',()=>{
  const radius=footprint({type:'town',housing:large?2:undefined}),shapes=new Map(),v=new Vector3(),ray=new Raycaster()
  for(const epoch of epochs){
    const root=townCentre(large,blue,epoch,capital),other=townCentre(large,red,epoch,capital)
    root.updateMatrixWorld(true)
    let triangles=0,meshes=0
    root.traverse(mesh=>{
      if(!mesh.isMesh)return
      meshes++
      const {position,normal,uv,color}=mesh.geometry.attributes
      triangles+=position.count/3
      for(const a of [position,normal,uv,color])assert.ok(!a||a.array.every(Number.isFinite),mesh.name)
      for(let i=0;i<position.count;i++){
        v.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
        const reach=Math.hypot(v.x,v.z)
        // Walls stay inside the plot, eaves and flags may hang over people.
        assert.ok(reach<=(v.y<2?radius+.11:radius+.65),`${epoch} ${mesh.name} ${v.toArray()}`)
      }
    })
    assert.ok(triangles<(capital?15000:12000),`${epoch}: ${triangles} triangles`)
    assert.ok(meshes<=12,`${epoch}: ${meshes} meshes`)
    const height=new Box3().setFromObject(root,true).max.y
    assert.ok(Math.abs(root.userData.sinkDepth-height-.2)<.01) // Hidden at the start of work.
    assert.ok(height>6&&height<17,`${epoch}: ${height}`) // Houses end below 5 m.
    // A person can walk along the axis of the plaza up to the stairs or door.
    for(const x of [-.5,0,.5])for(const y of [.6,1.1,1.7]){
      ray.set(new Vector3(x,y,radius+1),new Vector3(0,0,-1))
      const hit=ray.intersectObject(root,true)[0]
      assert.ok(hit&&hit.point.z<radius*.94,`${epoch}: blocked at ${hit?.point.z}`)
    }
    const colours=node=>{const all=new Set();node.traverse(m=>m.isMesh&&/team$/.test(m.name)&&all.add(m.material.color.getHex()));return [...all]}
    assert.deepEqual(colours(root),[blue])
    assert.deepEqual(colours(other),[red])
    const [x,y,z]=townSmoke(large,epoch)
    ray.set(new Vector3(x,40,z),new Vector3(0,-1,0))
    const roof=ray.intersectObject(root,true)[0].point.y
    assert.ok(y>roof&&y<roof+.12,`${epoch}: smoke ${y}, roof ${roof}`)
    const main=root.children[0].geometry,period=townPeriod(epoch)
    if(shapes.has(period))assert.equal(shapes.get(period),main)
    else{assert.ok(![...shapes.values()].includes(main));shapes.set(period,main)}
    roofDetail(root,50) // Modern halls swap their roof, others stay untouched.
    roofDetail(root,10)
  }
  assert.equal(shapes.size,7)
  if(capital)for(const [period,main] of shapes)
    assert.notEqual(main,townCentre(large,blue,[1,3,5,7,9,12,14][period]).children[0].geometry)
})
