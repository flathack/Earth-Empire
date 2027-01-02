import * as T from 'three'
import {eruption,erupt} from './volcano.js'
import {spells} from './globe-kinds.js'

const puffs=18
// Deep cracks that fan out from the middle, and the dust above them.
function quake(radius){
  const root=new T.Group(),points=[]
  for(let i=0;i<9;i++){
    const angle=i*2.4+.5*Math.sin(i*7)
    let x=0,z=0,width=.2
    const steps=9,reach=radius*(.68+.27*Math.sin(i*5)**2)
    for(let j=1;j<=steps;j++){
      const turn=angle+.55*Math.sin(j*3.1+i*11),step=reach/steps
      const nx=x+step*Math.cos(turn),nz=z+step*Math.sin(turn),thin=.2*(1-j/steps)
      const sx=-Math.sin(turn),sz=Math.cos(turn)
      const a=[x+sx*width,0,z+sz*width],b=[x-sx*width,0,z-sz*width],c=[nx+sx*thin,0,nz+sz*thin],d=[nx-sx*thin,0,nz-sz*thin]
      points.push(...a,...c,...b,...b,...c,...d)
      x=nx;z=nz;width=thin
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  const cracks=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0x17100b,transparent:true,opacity:.86,depthWrite:false,side:T.DoubleSide}))
  cracks.position.y=.035
  root.add(cracks)
  const ball=new T.IcosahedronGeometry(1,1)
  for(let i=0;i<puffs;i++)
    root.add(new T.Mesh(ball,new T.MeshLambertMaterial({color:0xa98d68,transparent:true,depthWrite:false})))
  return root
}
function rumble(root,time,radius){
  for(let i=0;i<puffs;i++){
    const puff=root.children[i+1],age=(time/13+i*.618)%1,angle=i*2.4,r=radius*(.15+.8*((i*.37)%1))
    puff.position.set(r*Math.cos(angle)+.5*age,.15+1.9*age,r*Math.sin(angle))
    puff.scale.setScalar(.25+1.05*age)
    puff.material.opacity=.42*Math.sin(Math.PI*age)
  }
}

// Visuals only. The fields are never pick targets, vision sources or orders.
export function globeCalamities(sphere){
  const fields=new Map(),circle=new T.RingGeometry(.975,1,96).rotateX(-Math.PI/2)
  const up=new T.Vector3(),turn=new T.Quaternion(),impact=new T.Vector3(),bounds=new T.Sphere()
  const axis=new T.Vector3(0,1,0)
  let radius,tickMs=100
  const keyOf=row=>row.spell+row.up.join()
  function remove(key,{root}){
    root.traverse(node=>{node.geometry?.dispose();node.material?.dispose?.()})
    root.removeFromParent()
    fields.delete(key)
  }
  function sync(frame,body,now){
    radius=body.radius
    tickMs=frame.tickMs||100
    const rows=new Map((frame.calamities??[]).map(row=>[body.id+keyOf(row),row]))
    for(const [key,field] of fields)if(!rows.has(key))remove(key,field)
    for(const [key,row] of rows){
      let field=fields.get(key)
      if(!field){
        const root=new T.Group(),node=row.spell==='Volcano'?eruption():quake(row.radius)
        root.add(node)
        const ring=new T.Mesh(circle.clone(),new T.MeshBasicMaterial({color:spells[row.spell].color,transparent:true,opacity:.7,depthWrite:false,side:T.DoubleSide}))
        ring.scale.setScalar(row.radius)
        ring.position.y=.07
        root.add(ring)
        root.scale.setScalar(1/radius)
        root.position.fromArray(row.up)
        root.quaternion.setFromUnitVectors(axis,up.fromArray(row.up))
        root.visible=false
        sphere.add(root)
        field={root,node}
        fields.set(key,field)
      }
      if(field.row?.next!==row.next||field.row?.left!==row.left)field.received=now
      field.row=row
    }
  }
  function update(metres,eye,frustum){
    let count=0
    for(const {root,row} of fields.values()){
      bounds.center.copy(root.position)
      bounds.radius=(row.radius+8)/radius
      root.visible=metres<160&&bounds.center.dot(eye)>1&&frustum.intersectsSphere(bounds)
      if(root.visible)count++
    }
    return count
  }
  function animate(now){
    for(const {root,node,row,received} of fields.values()){
      if(!root.visible)continue
      const time=now/tickMs
      if(row.spell!=='Volcano'){rumble(node,time,row.radius);continue}
      // The impact lies on the sphere, expressed in metres of the crater.
      impact.fromArray(row.impact).sub(root.position).multiplyScalar(radius).applyQuaternion(turn.copy(root.quaternion).invert())
      const wait=Math.max(0,row.next-(now-received)/tickMs)
      erupt(node,time,T.MathUtils.clamp(1-wait/10,0,1),impact.x,impact.y,impact.z)
    }
  }
  // How strongly a building beside an earthquake trembles.
  const tremor=at=>{
    for(const {row} of fields.values())
      if(row.spell==='Earthquake'&&up.fromArray(row.up).distanceTo(at)*radius<row.radius)return .012
    return 0
  }
  return {sync,update,animate,tremor,clear(){for(const [key,field] of fields)remove(key,field)}}
}
