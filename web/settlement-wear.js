import {wonderKinds} from './globe-kinds.js'
import * as T from 'three'

// One local, metre-scaled mask, independent of world size. Red: worn earth,
// green: footpaths, blue: compacted gravel. Repaint only when sites change
// or the camera leaves the inner part of the patch.
const span=256
export function settlementWear(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const ctx=canvas.getContext('2d',{alpha:false})
  const map=new T.CanvasTexture(canvas)
  map.flipY=false
  const origin=new T.Vector3(),east=new T.Vector3(1,0,0),north=new T.Vector3(0,0,1)
  const uniforms={wearMap:{value:map},wearOrigin:{value:origin},wearEast:{value:east},wearNorth:{value:north}}
  let signature,bodyId
  function redraw(rows,key){
    if(key===signature)return
    signature=key
    ctx.resetTransform()
    ctx.globalCompositeOperation='source-over'
    ctx.fillStyle='black'
    ctx.fillRect(0,0,1024,1024)
    ctx.translate(512,512)
    ctx.scale(4,4)
    ctx.globalCompositeOperation='lighter'
    const dab=(x,z,a,b,angle,color)=>{
      ctx.save()
      ctx.translate(x,z)
      ctx.rotate(angle)
      ctx.scale(a,b)
      const g=ctx.createRadialGradient(0,0,.24,0,0,1)
      g.addColorStop(0,'rgb('+color+')')
      g.addColorStop(.64,'rgba('+color+',.62)')
      g.addColorStop(1,'rgba('+color+',0)')
      ctx.fillStyle=g
      ctx.fillRect(-1,-1,2,2)
      ctx.restore()
    }
    const links=new Set()
    for(const a of rows){
      const {x,z,r,id}=a
      const angle=id*2.39996
      dab(x,z,r+3,r+2.6,angle,'245,0,68')
      for(let j=0;j<13;j++){
        const t=angle+j*2.4,d=r*(.78+.22*Math.sin(j*23+id))
        dab(x+d*Math.cos(t),z+d*Math.sin(t),1.25+.17*r,.58+.09*r,t+1.57,'85,0,110')
      }
      dab(a.doorX,a.doorZ,2.4,1.8,a.angle,'200,45,144')
      // Use a single nearest neighbour per building to avoid a web of roads.
      let b,distance=32
      for(const row of rows){
        if(row===a||a.owner!==row.owner)continue
        const d=Math.hypot(row.x-x,row.z-z)
        if(d<distance){distance=d;b=row}
      }
      if(!b||links.has(b.id+':'+id))continue
      links.add(id+':'+b.id)
      const dx=b.doorX-a.doorX,dz=b.doorZ-a.doorZ
      const bend=.12*Math.sin(angle)
      ctx.beginPath()
      ctx.moveTo(a.doorX,a.doorZ)
      ctx.quadraticCurveTo(a.doorX+.5*dx-dz*bend,a.doorZ+.5*dz+dx*bend,b.doorX,b.doorZ)
      ctx.lineCap='round'
      for(const [w,color] of [[2.55,'#002900'],[1.75,'#004700'],[1.05,'#00682e'],[.46,'#003500']]){
        ctx.lineWidth=w
        ctx.strokeStyle=color
        ctx.stroke()
      }
    }
    map.needsUpdate=true
  }
  function site(e,x,z,r,angle){
    return {id:e.id,owner:e.owner,x,z,r,angle,doorX:x+Math.sin(angle)*r,doorZ:z+Math.cos(angle)*r}
  }
  function flat(rows,center){
    const x=Math.round(center.x/48)*48,z=Math.round(center.z/48)*48
    origin.set(x,0,z)
    const near=rows.filter(e=>Math.abs(e.x-x)<150&&Math.abs(e.z-z)<150)
    redraw(near.map(e=>site(e,e.x-x,e.z-z,e.r,e.angle)),[x,z,...near.map(e=>[e.id,e.owner,e.x,e.z,e.r,e.angle])].join(';'))
  }
  function globe(rows,body,up){
    const point=up.clone().multiplyScalar(body.radius)
    if(body.id!==bodyId||origin.distanceTo(point)>28){
      bodyId=body.id
      origin.copy(point)
      east.set(0,Math.abs(up.y)>.94?0:1,Math.abs(up.y)>.94?1:0).cross(up).normalize()
      north.crossVectors(up,east)
      signature=null
    }
    const near=[]
    for(const row of rows){
      const r={TownCentre:4,House:4,Granary:6,Barracks:6,Archery:6,Stable:6,Hospital:6,University:6,Temple:6,Workshop:6,Launchpad:4.5}[row.kind]??(wonderKinds[row.kind]&&12)
      if(!r||row.builder)continue
      const delta=new T.Vector3(...row.up).multiplyScalar(body.radius).sub(origin)
      if(delta.length()>156)continue
      const forward=new T.Vector3(...row.forward)
      near.push(site(row,delta.dot(east),delta.dot(north),r,Math.atan2(forward.dot(east),forward.dot(north))))
    }
    redraw(near,near.map(e=>[e.id,e.owner,e.x,e.z,e.r,e.angle]).join(';'))
  }
  return {uniforms,flat,globe}
}

export const wearShader=`
uniform sampler2D wearMap;
uniform vec3 wearOrigin,wearEast,wearNorth;
vec3 settlementMask(vec3 position){
  vec3 d=position-wearOrigin;
  vec2 uv=vec2(dot(d,wearEast),dot(d,wearNorth))/256.+.5;
  float fade=1.-smoothstep(100.,126.,length(d));
  return texture2D(wearMap,uv).rgb*fade;
}
vec3 trodden(vec3 base,vec3 mask,vec3 pebbles,vec3 dust,float noise){
  float grit=dot(pebbles,vec3(.27,.57,.16));
  float wear=max(mask.r,mask.g);
  float cover=smoothstep(.13,.78,wear+clamp(noise,-.3,.3)*.65+clamp(grit-.19,-.12,.12));
  cover*=smoothstep(.035,.22,wear);
  vec3 earth=vec3(.27,.166,.086)*(.68+dot(dust,vec3(.58,.68,.34))+noise*.38);
  earth*=1.+.32*mask.g-.18*mask.b;
  float stones=smoothstep(.32,.85,mask.b+grit*.85+noise*.45);
  return mix(base,mix(earth,pebbles*vec3(1.09,.92,.78),stones*.78),cover*.94);
}
`
