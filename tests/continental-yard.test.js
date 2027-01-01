import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Raycaster,Vector3} from 'three'
import {yardModel,yardDetail} from '../web/continental-yard.js'
import {constructionDepth} from '../web/camera.js'
import {mountedFigure} from '../web/mounts.js'
import {cavalry} from '../web/stable.js'
import {siege} from '../web/siege.js'
import {ramModel} from '../web/ram-model.js'
import {siegeTowerModel} from '../web/siege-tower-model.js'
import {launcherModel} from '../web/launcher-model.js'
import {gunModel} from '../web/gun-model.js'

const blue=0x284d85
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b)
for(const [type,epochs] of [['stable',[3,6,9,12]],['siege',[4,6,7,9,12,14]]])
for(const epoch of epochs)test(type+' open passage and usable bays, epoch '+epoch,()=>{
  const root=yardModel(type,blue,epoch),peer=yardModel(type,0x880000,epoch)
  const count=node=>node.children.reduce((sum,m)=>sum+m.geometry.attributes.position.count/3,0)
  const near=count(root)
  assert.notEqual(root.getObjectByName(type+'-team').material,peer.getObjectByName(type+'-team').material)
  for(const distance of [12,35,12]){
    yardDetail(root,distance,false)
    assert.equal(count(peer),near)
    assert.ok(distance===35?count(root)<near*.8:count(root)===near)
    root.updateMatrixWorld(true)
    const door=new Box3().setFromObject(root.getObjectByName(type+'-door'),true)
    close(door.min.x,2.45)
    close(door.max.x,3.55)
    close(door.min.y,.14)
    close(door.max.y,2.34)
    for(const mesh of root.children){
      const {position:p,normal}=mesh.geometry.attributes
      assert.ok(normal.array.every(Number.isFinite))
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
        assert.ok(Math.abs(x)<=4.32&&Math.abs(z)<=3.54&&y>=-.021&&y<=constructionDepth(type,2))
        // Check the whole triangle, including potential spans above the lane.
        if(i%3===0)for(let k=0;k<3;k++)assert.ok(p.getX(i+k)*Math.sign(x)>=1.7)
      }
    }
    const ray=new Raycaster()
    for(const x of [2.5,3,3.5]){
      ray.set(new Vector3(x,2.33,3.31),new Vector3(0,-1,0))
      assert.ok(!ray.intersectObject(root).length)
    }
    if(type==='stable'){
      const horse=new Box3().setFromObject(root.getObjectByName('stall-horse'),true)
      assert.ok(horse.min.z>.06&&horse.max.z<3.04&&horse.min.x>-4&&horse.max.x<-2)
      assert.ok(horse.max.y>2&&horse.max.y<2.6)
    }
  }
})

test('all mounted and siege models fit the open centre in travel pose',()=>{
  const models={'stone-launcher':launcherModel,ram:ramModel,'field-gun':gunModel,'siege-tower':siegeTowerModel}
  for(const u of [...cavalry,...siege]){
    const node=models[u.gear]?models[u.gear](u.id,blue):mountedFigure(u.id,blue,1,u.from)
    const b=new Box3().setFromObject(node,true)
    assert.ok(b.min.x>=-1.5&&b.max.x<=1.5&&b.min.z>=-3.54&&b.max.z<=3.54,u.id)
  }
})
