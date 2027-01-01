import {Vector3} from 'three'
import {portrait} from './portraits.js'

const images={TownCentre:'town',Villager:'villager',Soldier:'spearman',Barracks:'barracks'}

// Project only the current seat's filtered frame. Keep the same screen-space
// positions for picking and drawing, including while dragging around a pole.
export function globeContacts(layer,sphere,camera,models){
  const marks=new Map(),point=new Vector3()
  const flag=document.createElement('i')
  flag.id='rallyFlag'
  let act,radius,rally
  function update(){
    const width=layer.clientWidth,height=layer.clientHeight
    const metres=(camera.position.z-1)*radius*2*Math.tan(camera.fov*Math.PI/360)
    const size=Math.max(9,Math.min(38,height*2.35/metres))
    for(const entry of marks.values()){
      const {node,row,goal}=entry
      if(goal){
        point.fromArray(row.order.MoveTo.target_up).applyQuaternion(sphere.quaternion)
        goal.hidden=point.dot(camera.position)<=1
        if(!goal.hidden){
          point.project(camera)
          goal.style.transform='translate('+(point.x+1)*width/2+'px,'+(1-point.y)*height/2+'px) translate(-50%,-50%) rotate(45deg)'
        }
      }
      point.fromArray(row.up).applyQuaternion(sphere.quaternion)
      // Surface normal dotted with the direction to the camera must be positive.
      const behind=point.dot(camera.position)<=1
      point.project(camera)
      node.hidden=behind||Math.abs(point.x)>1||Math.abs(point.y)>1
      if(node.hidden)continue
      entry.x=(point.x+1)*width/2
      entry.y=(1-point.y)*height/2
      const diameter=row.owner===null?size*.54:size
      entry.hit=Math.max(7,diameter/2)
      node.style.width=diameter+'px'
      node.style.transform='translate('+entry.x+'px,'+entry.y+'px) translate(-50%,-50%)'
    }
    flag.hidden=true
    if(rally){
      point.fromArray(rally).applyQuaternion(sphere.quaternion)
      if(point.dot(camera.position)>1){
        point.project(camera)
        flag.hidden=false
        flag.style.transform='translate('+(point.x+1)*width/2+'px,'+(1-point.y)*height/2+'px) translate(-1px,-100%)'
      }
    }
    models.update(marks,metres)
  }
  function sync(frame,body,id,kinds,colors,onPick,extra){
    act=onPick
    rally=frame.entities.find(row=>row.id===id)?.order?.Rally?.target_up
    if(rally&&!flag.parentNode)layer.append(flag)
    models.sync(frame,body,update)
    radius=body.radius
    const ids=new Set(frame.entities.map(row=>row.id))
    for(const [key,{node,goal}] of marks)if(!ids.has(key)){
      goal?.remove()
      node.remove()
      marks.delete(key)
    }
    for(const row of frame.entities){
      let entry=marks.get(row.id)
      if(!entry){
        const node=document.createElement('span')
        node.dataset.contact=row.id
        node.dataset.kind=row.kind
        node.className=row.owner===null?'deposit':row.owner===frame.player.seat?'ally':'enemy'
        node.style.setProperty('--pin',colors[row.kind]??'#beaf9c')
        if(images[row.kind])node.style.setProperty('--art',portrait(images[row.kind]))
        if(row.kind==='Launchpad')node.style.setProperty('--art',"url('/launchpad.svg') center / contain no-repeat")
        node.textContent=kinds[row.kind]
        layer.append(node)
        entry={node}
        marks.set(row.id,entry)
      }
      entry.row=row
      const selected=row.id===id||!!extra?.has(row.id)
      entry.node.classList.toggle('selected',selected)
      if(selected&&extra?.size&&row.order?.MoveTo){
        if(!entry.goal){
          entry.goal=document.createElement('i')
          entry.goal.className='formationGoal'
          layer.append(entry.goal)
        }
      }else if(entry.goal){
        entry.goal.remove()
        entry.goal=null
      }
    }
    update()
  }
  function pick(x,y,up,forward,ray,extend){
    let best,distance=Infinity
    for(const {node,row,x:cx,y:cy,hit} of marks.values()){
      if(node.hidden)continue
      const d=Math.hypot(cx-x,cy-y)
      if(d<=hit&&d<distance){best=row;distance=d}
    }
    act?.(up,forward,best??models.pick(ray),extend)
  }
  function clear(){
    marks.clear()
    models.clear()
    layer.replaceChildren()
    act=null
    rally=null
  }
  return {sync,update,pick,clear}
}
