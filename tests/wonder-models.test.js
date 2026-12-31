import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Raycaster,Vector3} from 'three'
import {wonderModel,wonderProgress} from '../web/wonder-models.js'

const kinds=['babel','ishtar','zeus','alexandria','pharos','colosseum']

test('all six monuments fit the free-placement radius, with bounded geometry and draw calls',()=>{
  const heights=new Set()
  for(const kind of kinds){
    const model=wonderModel(kind,0x4377bb)
    const bounds=new Box3().setFromObject(model,true)
    assert.ok(bounds.min.y<0&&bounds.min.y>-.2&&bounds.max.y>2.8,kind)
    heights.add(bounds.max.y)
    assert.ok(model.isGroup&&model.children.length<=3)
    let triangles=0
    const point=new Vector3()
    for(const mesh of model.children){
      assert.ok(mesh.castShadow&&mesh.receiveShadow)
      assert.ok(mesh.material.isMeshStandardMaterial&&mesh.material.map&&mesh.material.normalMap)
      const {position,normal,color,uv}=mesh.geometry.attributes
      for(const attr of [position,normal,color,uv]){
        assert.equal(attr.count,position.count)
        assert.ok(attr.array.every(Number.isFinite))
      }
      for(let i=0;i<position.count;i++){
        point.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
        assert.ok(Math.hypot(point.x,point.z)<4,kind)
      }
      assert.ok(mesh.geometry.index.array.every(i=>i<position.count))
      triangles+=mesh.geometry.index.count/3
    }
    assert.ok(triangles<12000,kind)
  }
  assert.equal(heights.size,kinds.length)
  assert.throws(()=>wonderModel('unknown',0),RangeError)
})

test('construction visibility and team banners are isolated with shared masonry',()=>{
  for(const kind of kinds){
    const first=wonderModel(kind,0x4377bb),second=wonderModel(kind,0xb53733)
    const cloth=kind+'-reed'
    assert.equal(first.getObjectByName(cloth).material.color.getHex(),0x4377bb)
    assert.equal(second.getObjectByName(cloth).material.color.getHex(),0xb53733)
    for(const mesh of first.children){
      const other=second.getObjectByName(mesh.name)
      mesh.visible=false
      assert.ok(other.visible)
      assert.equal(mesh.geometry,other.geometry)
      if(mesh.name!==cloth)assert.equal(mesh.material,other.material)
    }
  }
})

test('simultaneous foundations raise complete masonry courses independently and rewind',()=>{
  for(const kind of kinds){
    const a=wonderModel(kind,1),b=wonderModel(kind,2)
    const indices=model=>model.children.reduce((sum,m)=>sum+Math.min(m.geometry.index.count,m.geometry.drawRange.count),0)
    const full=indices(a)
    for(const t of [0,.5,1,.25,0,1]){
      wonderProgress(a,t)
      assert.equal(indices(b),full)
      if(t===0||t===1)assert.equal(indices(a),full*t)
      else assert.ok(indices(a)>0&&indices(a)<full)
    }
  }
})

test('both Zeus porticoes admit adults from the steps up to the closed double doors',()=>{
  for(const epoch of [3,6,9,12]){
    const model=wonderModel('zeus',0x4377bb,epoch)
    model.updateMatrixWorld(true)
    const door=model.getObjectByName('zeus-wood')
    for(const side of [-1,1])for(const x of [-.57,-.075,.075,.57]){
      // Measure from below the roof, so the first downward hit is the tread.
      for(const [z,y] of [[3.46,.44/3],[3.14,.88/3],[2.82,.44],[2.42,.44]]){
        const ray=new Raycaster(new Vector3(x,2.55,z*side),new Vector3(0,-1,0))
        const floor=ray.intersectObject(model)[0]
        assert.ok(Math.abs(floor.point.y-y)<1e-5)
      }
      for(const y of [.46,.62,1.08,1.92,2.52,2.59]){
        const ray=new Raycaster(new Vector3(x,y,4*side),new Vector3(0,0,-side))
        const hit=ray.intersectObject(model)[0]
        assert.equal(hit.object.name,door.name)
        assert.ok(Math.abs(hit.point.z-2.0425*side)<1e-5)
      }
    }
  }
})

test('Alexandria has a dry approach between the pools and clear headroom under the portico',()=>{
  for(const epoch of [3,6,9,12]){
    const model=wonderModel('alexandria',0x4377bb,epoch)
    model.updateMatrixWorld(true)
    const down=(x,z)=>new Raycaster(new Vector3(x,2.46,z),new Vector3(0,-1,0))
      .intersectObject(model)[0].point.y
    for(const side of [-1,1]){
      assert.ok(Math.abs(down(side*.86,1.2)-.34)<1e-5)
      for(const x of [.2*side,.49*side,.57*side]){
        assert.ok(Math.abs(down(x,2.74)-.155)<1e-5)
        for(const z of [2.43,2.21,1.84,1.2,.51,.36])
          assert.ok(Math.abs(down(x,z)-.31)<1e-5)
        // The beam must span the entrance at adult height, even at the edges.
        const beam=new Raycaster(new Vector3(x,2.46,2.21),new Vector3(0,1,0))
        assert.ok(Math.abs(beam.intersectObject(model)[0].point.y-2.61)<1e-5)
        if(Math.abs(x)>.5)continue
        for(const y of [.32,.42,1.6,2.46]){
          const ray=new Raycaster(new Vector3(x,y,4),new Vector3(0,0,-1))
          const hit=ray.intersectObject(model)[0]
          assert.equal(hit.object.name,'alexandria-wood')
          assert.ok(Math.abs(hit.point.z-.295)<1e-5)
        }
      }
    }
  }
})

test('Pharos has four equal risers, an adult doorway and a clear lantern gallery',()=>{
  for(const epoch of [3,6,9,12]){
    const model=wonderModel('pharos',0x4377bb,epoch)
    model.updateMatrixWorld(true)
    const bounds=new Box3().setFromObject(model,true)
    assert.ok(Math.abs(model.userData.barHeight-bounds.max.y-.5)<1e-4)
    if(epoch===6)assert.ok(bounds.max.y>11.22) // Finial above the medieval cross.
    for(const x of [-.51,0,.51]){
      for(const [z,y] of [[3.4,.17],[3.05,.34],[2.75,.34],[2.73,.51],[2.43,.51],[2.41,.68],[1.76,.68]]){
        const ray=new Raycaster(new Vector3(x,2.83,z),new Vector3(0,-1,0))
        assert.ok(Math.abs(ray.intersectObject(model)[0].point.y-y)<1e-5)
      }
      for(const y of [.7,1.15,1.86,2.81]){
        const ray=new Raycaster(new Vector3(x,y,4),new Vector3(0,0,-1))
        const hit=ray.intersectObject(model)[0]
        assert.equal(hit.object.name,'pharos-wood')
        assert.ok(Math.abs(hit.point.z-1.67)<1e-5)
      }
    }
    // The full octagonal aisle clears the brazier and lies inside the rail.
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4
      for(const r of [.59,1.28]){
        const origin=new Vector3(r*Math.sin(a),8,r*Math.cos(a))
        const face=dy=>new Raycaster(origin,new Vector3(0,dy,0)).intersectObject(model)[0].point.y
        assert.ok(Math.abs(face(1)-face(-1)-2.18)<1e-5)
      }
      const rail=new Raycaster(new Vector3(1.34*Math.sin(a),9,1.34*Math.cos(a)),new Vector3(0,-1,0))
      assert.ok(Math.abs(rail.intersectObject(model)[0].point.y-8.25)<1e-5)
    }
  }
})

test('Colosseum leaves both axes open and retains adult clearances after oval scaling',()=>{
  for(const epoch of [3,6,9,12]){
    const model=wonderModel('colosseum',0x4377bb,epoch)
    model.updateMatrixWorld(true)
    const top=new Box3().setFromObject(model,true).max.y
    assert.ok(Math.abs(model.userData.barHeight-top-.5)<1e-4)
    for(const x of [-.47,0,.47])for(const y of [.2,1.3,2.25]){
      for(const axis of ['x','z']){
        const origin=new Vector3(x,y,x),dir=new Vector3()
        origin[axis]=-5
        dir[axis]=1
        assert.equal(new Raycaster(origin,dir).intersectObject(model).length,0,axis+' '+x+' '+y)
      }
    }
    const hit=(x,y,z,dy)=>new Raycaster(new Vector3(x,y,z),new Vector3(0,dy,0)).intersectObject(model)[0].point.y
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6
      const at=(r,y,dir)=>hit(r*Math.sin(a),y,.81*r*Math.cos(a),dir)
      assert.ok(Math.abs(at(3.45,1.3,1)-2.68)<1e-4)
      assert.ok(Math.abs(at(3.45,4.2,1)-5.44)<1e-4)
      for(const r of [2.31,3.16]){
        assert.ok(Math.abs(at(r,4,-1)-2.89)<1e-4)
        assert.ok(Math.abs(at(r,4,1)-5.5)<1e-4)
      }
    }
    for(let i=0;i<4;i++){
      const a=(i+.5)*Math.PI/2
      for(const [r,y] of [[1.7,.58],[2.42,.58],[2.44,1.03],[3.16,1.03]])
        assert.ok(Math.abs(hit(r*Math.sin(a),2.3,.81*r*Math.cos(a),-1)-y)<1e-4)
    }
  }
})

test('continental arena has an independent, bounded model and reversible construction in all four styles',()=>{
  const heights=new Set()
  for(const epoch of [3,6,9,12]){
    const compact=wonderModel('colosseum',1,epoch)
    const arena=wonderModel('colosseum',1,epoch,2)
    const neighbour=wonderModel('colosseum',2,epoch,2)
    const clay=m=>m.getObjectByName('colosseum-clay').geometry
    assert.equal(clay(compact),clay(wonderModel('colosseum',2,epoch,1)))
    assert.notEqual(clay(arena),clay(compact))
    assert.equal(clay(arena),clay(neighbour))
    assert.equal(arena.children.length,2)
    const bounds=new Box3().setFromObject(arena,true)
    heights.add(bounds.max.y)
    assert.ok(Math.abs(bounds.max.x-11.95)<1e-4&&Math.abs(bounds.max.z-11.95*.81)<1e-4)
    assert.ok(Math.abs(arena.userData.barHeight-bounds.max.y-.5)<1e-4)
    for(const mesh of arena.children){
      const {attributes,index}=mesh.geometry
      assert.ok(attributes.position.count<65536&&index.array.BYTES_PER_ELEMENT===2)
      for(const attr of Object.values(attributes))assert.ok(attr.array.every(Number.isFinite))
      const p=attributes.position
      for(let i=0;i<p.count;i++)assert.ok(Math.hypot(p.getX(i),p.getZ(i)/.81)<12)
    }
    const triangles=m=>m.children.reduce((sum,{geometry:g})=>sum+Math.min(g.index.count,g.drawRange.count)/3,0)
    const full=triangles(arena)
    assert.ok(full<30000)
    const stages=[0,.25,.5,.75,1,.5,0,1].map(t=>{
      wonderProgress(arena,t)
      assert.equal(triangles(neighbour),full)
      return triangles(arena)
    })
    for(let i=1;i<=4;i++)assert.ok(stages[i]>stages[i-1])
    assert.deepEqual(stages.slice(5),[stages[2],0,full])
    assert.equal(clay(arena),clay(neighbour))
  }
  assert.equal(heights.size,4)
  assert.equal(wonderModel('pharos',1,3,2).children[0].geometry,wonderModel('pharos',1,3).children[0].geometry)
})

test('continental arena has four unobstructed gates, three arcades and four flights up to the promenade',()=>{
  const model=wonderModel('colosseum',1,3,2)
  model.updateMatrixWorld(true)
  for(const axis of ['x','z'])for(const x of [-.5,0,.5])for(const y of [.18,1.4,2.28]){
    const origin=new Vector3(x,y,x),dir=new Vector3()
    origin[axis]=-13
    dir[axis]=1
    assert.equal(new Raycaster(origin,dir).intersectObject(model).length,0)
  }
  const sample=(r,a,y,dy)=>{
    const origin=new Vector3(r*Math.sin(a),y,.81*r*Math.cos(a))
    return new Raycaster(origin,new Vector3(0,dy,0)).intersectObject(model)[0].point.y
  }
  for(let bay=0;bay<32;bay++)for(let level=0;level<3;level++){
    const floor=.13+2.92*level
    assert.ok(Math.abs(sample(11.33,bay*Math.PI/16,floor+1.6,1)-floor-2.66)<1e-4)
  }
  for(let side=0;side<4;side++){
    const stair=Math.PI/4+side*Math.PI/2
    for(let step=0;step<18;step++){
      const tread=sample(4.65+.3*step,stair,4,-1)
      assert.ok(Math.abs(tread-.13-(step+1)*.46/3)<1e-4)
    }
    assert.ok(Math.abs(sample(9.98,stair,4,-1)-3.05)<1e-4)
    for(const a of [stair-.4,stair+.4])for(let row=0;row<6;row++){
      const seat=sample(4.95+.9*row,a,4,-1)
      assert.ok(Math.abs(seat-.13-(row+1)*.46)<1e-4)
    }
  }
})

test('Babel has two adult doors and continuous clearance over the central stair and both side flights',()=>{
  for(const epoch of [3,6,9,12]){
    const model=wonderModel('babel',0x4377bb,epoch)
    model.updateMatrixWorld(true)
    const floor=(x,z,y)=>{
      const ray=new Raycaster(new Vector3(x,y+2.12,z),new Vector3(0,-1,0))
      const hit=ray.intersectObject(model)[0]
      assert.ok(hit&&Math.abs(hit.point.y-y)<1e-5,JSON.stringify({epoch,x,z,y,actual:hit?.point.y}))
    }
    for(const side of [-1,1]){
      for(let i=0;i<6;i++)for(const offset of [.02,.15,.28])
        floor(.58*side,3.87-.30*i-offset,.17*(i+1))
      for(let i=0;i<9;i++)for(const offset of [.02,.15,.27])for(const x of [1.61,2.08,2.55])
        floor(x*side,1.01-i*2.65/9-offset,.17*(i+7))
      for(let i=0;i<=24;i++){
        floor(i*.1*side,1.48,1.02)
        floor(i*.1*side,-2.14,2.55)
      }
      const y=side>0?1.02:2.55
      for(const x of [-.54,-.055,.055,.54]){
        const z=side>0?1.52:-2.1
        for(const h of [.07,.65,1.52,2.15]){
          const hit=new Raycaster(new Vector3(x,y+h,z),new Vector3(0,0,-side)).intersectObject(model)[0]
          assert.equal(hit?.object.name,'babel-wood')
          assert.ok(Math.abs(hit.point.z-(side>0?1.0025:-1.5625))<1e-5)
        }
        floor(x,side>0?1.06:-1.60,y)
      }
    }
    assert.ok(Math.abs(model.userData.barHeight-new Box3().setFromObject(model,true).max.y-.5)<1e-4)
  }
})

test('Ishtar has two shallow thresholds and a clear passage under the entire vault',()=>{
  for(const epoch of [3,6,9,12]){
    const model=wonderModel('ishtar',0x4377bb,epoch)
    model.updateMatrixWorld(true)
    for(const x of [-.84,-.45,0,.45,.84]){
      for(const sign of [-1,1]){
        for(const z of [1.99,1.73,1.67,1.26,.83,.5,0]){
          const floor=new Raycaster(new Vector3(x,2.38,z*sign),new Vector3(0,-1,0)).intersectObject(model)[0]
          assert.ok(Math.abs(floor.point.y-(z>1.7?.12:.24))<1e-5)
        }
        for(const y of [.25,1.28,2.38]){
          const ray=new Raycaster(new Vector3(x,y,sign*3),new Vector3(0,0,-sign))
          assert.equal(ray.intersectObject(model).length,0)
        }
      }
    }
  }
})
