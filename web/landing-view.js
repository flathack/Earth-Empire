import {isTower,towerPlaces} from './tower-cargo.js'
import {automaticLanding} from './cargo.js'
import * as T from 'three'
import {kernel} from './kernel.js'
import {near,shoreStop,landingPlaces,transferOrigin} from './landing.js'
import {isGenerated} from './terrain-rules.js'

// Fixed-size markers. No new meshes or materials on pointer movement.
export function landingView(scene,height){
  const group=new T.Group()
  group.visible=false
  scene.add(group)
  const material=new T.MeshBasicMaterial({depthTest:false,depthWrite:false,transparent:true,opacity:.95,side:T.DoubleSide})
  function marker(geometry){
    const mesh=new T.Mesh(geometry,material)
    mesh.renderOrder=11
    group.add(mesh)
    return mesh
  }
  const ring=new T.RingGeometry(.27,.37,40).rotateX(-Math.PI/2)
  const places=Array.from({length:kernel.ferry_max()},()=>marker(ring))
  const cross=[-1,1].map(sign=>marker(new T.PlaneGeometry(1,.13).rotateZ(sign*Math.PI/4).rotateX(-Math.PI/2)))
  let last,report,status
  function reset(callback){
    group.visible=false
    report=callback
    last=status=null
  }
  function draw(game,ship,point){
    if(!ship?.passengers?.length||!point){
      group.visible=false
      if(status)report?.(null)
      last=status=null
      return
    }
    const {x,z}=point,s=game.settings,now=performance.now(),tower=isTower(ship)
    const same=last&&last.x===x&&last.z===z&&last.sx===ship.x&&last.sz===ship.z
    if(same&&last.tick===game.tick){group.visible=true;return}
    // Route searches on generated maps are bounded to ten per second.
    if(!tower&&!same&&last&&isGenerated(s)&&now-last.time<100){
      group.visible=false
      return
    }
    const here=tower||near(s,transferOrigin(game,ship),point)
    const stop=here?ship:!automaticLanding(game.transport)?null:same&&game.transport!==6?last.stop:shoreStop(s,ship,point,game)
    last={x,z,sx:ship.x,sz:ship.z,tick:game.tick,time:same?last.time:now,stop}
    const plan=tower?towerPlaces(game,ship,point):stop&&landingPlaces(game,ship,point,stop)
    const next=!stop?'invalid':!plan?'blocked':here?'ready':'approach'
    if(status!==next){status=next;report?.(status)}
    material.color.setHex(!plan?0xff6742:here?0x65ffcd:0xffcc63)
    group.visible=true
    for(const [i,node] of places.entries()){
      const p=plan?.[i]
      node.visible=!!p
      if(p)node.position.set(p.x,height(p.x,p.z)+.08,p.z)
    }
    for(const node of cross){
      node.visible=!plan
      if(!plan)node.position.set(x,point.y+.08,z)
    }
  }
  return {reset,draw}
}
