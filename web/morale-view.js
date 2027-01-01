import * as T from 'three'
import {houseBounds,moraleFor,within} from './morale.js'

// Render a single instanced batch for the points around friendly units.
// Each marker is positioned at the interpolated feet rather than the next
// simulation position. The level itself is always from the simulation tick.
export function moraleView(scene,height=()=>0){
  const marks=new T.InstancedMesh(new T.CircleGeometry(.098,10).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0xffdd85,toneMapped:false}),1600*6)
  marks.frustumCulled=false
  marks.count=0
  marks.visible=false
  scene.add(marks)
  const matrix=new T.Matrix4(),spots=[]
  const edge=new T.MeshBasicMaterial({color:0xffdf8d,transparent:true,opacity:.8,depthWrite:false})
  const square=new T.RingGeometry(.992,1,4,1,Math.PI/4).rotateX(-Math.PI/2)
  const circle=new T.RingGeometry(.992,1,64).rotateX(-Math.PI/2)
  const borders=[]
  let zones=[],selected=[],planned=false
  function redraw(){
    let i=0
    for(const z of zones){
      if(planned?z.warrior:!selected.includes(z.id))continue
      if(!borders[i]){borders[i]=new T.Mesh(square,edge);scene.add(borders[i])}
      const border=borders[i++]
      border.geometry=z.warrior?circle:square
      border.visible=true
      if(planned){
        const {x,z:row,width}=houseBounds(z)
        border.position.set(x+width/2,.12+height(x+width/2,row+width/2),row+width/2)
        border.scale.setScalar(width/Math.sqrt(2))
      }else{
        border.position.set(z.x,.12+height(z.x,z.z),z.z)
        border.scale.setScalar(z.warrior?z.radius:z.radius*Math.SQRT2)
      }
    }
    for(;i<borders.length;i++)borders[i].visible=false
  }
  function preview(type){
    planned=type==='house'
    redraw()
  }
  function sync(entities,ids,areas){
    zones=areas
    selected=ids
    spots.length=0
    if(zones.length)for(const e of entities){
      const level=moraleFor(zones,e)
      if(level)spots.push({id:e.id,level})
    }
    redraw()
  }
  function frame(nodes){
    let n=0
    for(const spot of spots){
      const at=nodes.get(spot.id).position
      for(let j=0;j<spot.level&&n<marks.instanceMatrix.count;j++){
        const angle=(j-(spot.level-1)*.5)*.49
        marks.setMatrixAt(n++,matrix.makeTranslation(at.x+.82*Math.sin(angle),.13+at.y,at.z+.82*Math.cos(angle)))
      }
    }
    marks.visible=n>0
    marks.count=n
    if(n){marks.instanceMatrix.clearUpdateRanges();marks.instanceMatrix.addUpdateRange(0,16*n);marks.instanceMatrix.needsUpdate=true}
  }
  return {sync,preview,frame,contributes:point=>zones.some(z=>z.level<z.limit&&within(z,point))}
}
