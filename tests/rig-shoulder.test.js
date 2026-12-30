import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {detail,person} from '../web/people.js'
import {releaseRig} from '../web/rig.js'

const cases=[[false,'','villager','villager'],[true,'spear','spearman','soldier'],[true,'rifle','marine','soldier'],[false,'','priest','priest']]

test('shoulder vertices blend between torso and upper arms without moving headgear',()=>{
  for(const [soldier,gear,unit,type] of cases){
    const root=person(soldier,0x4398cc,1,gear,unit)
    let skin
    root.traverseVisible(node=>{if(node.isSkinnedMesh)skin=node})
    assert.ok(skin,unit)
    const idx=skin.geometry.attributes.skinIndex,w=skin.geometry.attributes.skinWeight,p=skin.geometry.attributes.position
    const neck=skin.skeleton.bones.findIndex(b=>b.name==='archer-neck')
    assert.ok(neck>=7,unit+' neck bone')
    const armWeights=new Map()
    let blended=0,first=-1,arm=-1,plain=-1
    for(let i=0;i<idx.count;i++){
      const bs=[0,1,2,3].map(j=>idx.getComponent(i,j)),ws=[0,1,2,3].map(j=>w.getComponent(i,j))
      assert.ok(Math.abs(ws.reduce((a,b)=>a+b,0)-1)<1e-6,unit+' normalized')
      if(bs[0]!==6)continue
      const y=p.getY(i),x=Math.abs(p.getX(i))
      if(y>1.5){
        for(let j=1;j<4;j++)assert.ok(bs[j]<7||bs[j]===neck,unit+' head bound to arm')
        assert.ok(ws[bs.indexOf(neck)]>=.95,unit+' head follows neck')
        continue
      }
      const slot=bs.findIndex((bone,j)=>j>0&&bone>=7&&bone!==neck&&ws[j]>0)
      if(slot>0){
        blended++
        armWeights.set(bs[slot],Math.max(armWeights.get(bs[slot])??0,ws[slot]))
        assert.ok(ws[slot]>0&&ws[slot]<=.381,unit+' shoulder weight')
        assert.ok(y>=1.1&&y<=1.47&&x>=.1,unit+' shoulder location')
        if(first<0||ws[slot]>w.getY(first)){first=i;arm=bs[slot]}
      }else if(plain<0&&y>1.0&&y<1.3&&x<.08)plain=i
    }
    assert.ok(blended>0,unit+' has blended shoulders')
    assert.ok(armWeights.size>=1,unit+' arm bones')
    assert.ok(plain>=0,unit+' chest control')
    root.updateMatrixWorld(true)
    skin.skeleton.update()
    const point=new T.Vector3(),base=new T.Vector3(),chest=new T.Vector3()
    skin.getVertexPosition(first,point);base.copy(point)
    skin.getVertexPosition(plain,chest)
    const bone=skin.skeleton.bones[arm]
    bone.rotation.x+=.5
    root.updateMatrixWorld(true)
    skin.skeleton.update()
    skin.getVertexPosition(first,point)
    assert.ok(point.distanceTo(base)>.001,unit+' shoulder follows arm')
    const after=new T.Vector3()
    skin.getVertexPosition(plain,after)
    assert.ok(after.distanceTo(chest)<1e-6,unit+' chest stays still')
    assert.equal(skin.visible,true)
    releaseRig(root)
  }
})

test('both fitted elbow rings stay closed through flexion at every detail level',()=>{
  for(let id=0;id<6;id++){
    const root=person(false,0x4398cc,id)
    const skin=root.getObjectByName('figure')
    for(const [distance,count] of [[7,24],[38,12],[72,6]]){
      detail(root,distance)
      const {skinIndex,skinWeight}=skin.geometry.attributes
      for(const upper of root.children[2].children.slice(0,2)){
        const fore=upper.children[0]
        const a=skin.skeleton.bones.indexOf(upper),b=skin.skeleton.bones.indexOf(fore)
        const above=[],below=[]
        for(let i=0;i<skinIndex.count;i++){
          if(Math.abs(skinWeight.getY(i)-.5)>1e-6)continue
          if(skinIndex.getX(i)===a&&skinIndex.getY(i)===b)above.push(i)
          if(skinIndex.getX(i)===b&&skinIndex.getY(i)===a)below.push(i)
        }
        assert.equal(above.length,count)
        assert.equal(below.length,count)
        for(const angle of [0,-.8,-1.5,-2.1]){
          fore.rotation.x=angle
          root.updateMatrixWorld(true)
          const u=new T.Vector3(),v=new T.Vector3()
          for(let j=0;j<count;j++){
            skin.getVertexPosition(above[j],u)
            skin.getVertexPosition(below[j],v)
            assert.ok(u.distanceTo(v)<1e-6,[id,distance,angle,j])
          }
        }
      }
    }
    releaseRig(root)
  }
})
