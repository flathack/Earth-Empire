import {Vector3} from 'three'
import {portrait} from './portraits.js'
import {sitePortraits} from './globe-kinds.js'

const images={Villager:'villager',Soldier:'spearman',Priest:'priest',Prophet:'prophet',...sitePortraits}

// Project only the current seat's filtered frame. Keep the same screen-space
// positions for picking and drawing, including while dragging around a pole.
export function globeContacts(layer,sphere,camera,models){
  const marks=new Map(),point=new Vector3()
  const flag=document.createElement('i')
  flag.id='rallyFlag'
  let act,radius,rally,selectBox,bodyId,preview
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
    preview?.()
  }
  function sync(frame,body,id,kinds,colors,onPick,extra,onBox){
    selectBox=onBox
    bodyId=body.id
    act=onPick
    rally=frame.entities.find(row=>row.id===id)?.order?.Rally?.target_up
    if(rally&&!flag.parentNode)layer.append(flag)
    models.sync(frame,body,update)
    radius=body.radius
    const ids=new Set(frame.entities.map(row=>row.id))
    const members=frame.entities.filter(row=>row.id===id||extra?.has(row.id))
    const work=new Set(members.map(row=>row.order?.Gather?.resource_id??row.order?.ReturnResource?.depot_id))
    const targets=new Set(members
      .map(row=>row.order?.Attack?.target_id??row.order?.Convert?.target_id??row.order?.Invoke?.target_id).filter(target=>target!=null))
    for(const [key,{node,goal}] of marks)if(!ids.has(key)){
      goal?.remove()
      node.remove()
      marks.delete(key)
    }
    for(const row of frame.entities){
      let entry=marks.get(row.id)
      if(entry&&(entry.node.dataset.kind!==row.kind||entry.row.troop!==row.troop||entry.row.owner!==row.owner)){
        entry.goal?.remove()
        entry.node.remove()
        entry=null
      }
      if(!entry){
        const node=document.createElement('span')
        if(row.builder)node.dataset.builder=row.builder
        else node.dataset.contact=row.id
        node.dataset.kind=row.kind
        node.className=row.builder?'site':row.owner===null?'deposit':row.owner===frame.player.seat?'ally':'enemy'
        node.style.setProperty('--pin',colors[row.kind]??'#beaf9c')
        if(images[row.kind])node.style.setProperty('--art',portrait(row.unit??images[row.kind]))
        if(row.kind==='Launchpad')node.style.setProperty('--art',"url('/launchpad.svg') center / contain no-repeat")
        node.textContent=row.unitLabel??kinds[row.kind]
        layer.append(node)
        entry={node}
        marks.set(row.id,entry)
      }
      entry.row=row
      if(row.builder){
        const percent=Math.floor(row.progress*100)
        entry.node.dataset.progress=percent+'%'
        entry.node.ariaLabel=kinds[row.kind]+' · '+percent+' %'
      }
      const selected=row.id===id||!!extra?.has(row.id)
      entry.node.classList.toggle('selected',selected)
      entry.node.classList.toggle('workTarget',work.has(row.id))
      entry.node.classList.toggle('attackTarget',targets.has(row.id))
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
  function pick(x,y,up,forward,ray,extend,button){
    let best,distance=Infinity
    for(const {node,row,x:cx,y:cy,hit} of marks.values()){
      if(node.hidden)continue
      const d=Math.hypot(cx-x,cy-y)
      if(d<=hit&&d<distance){best=row;distance=d}
    }
    const hit=best??models.pick(ray)
    if(button==='same'){
      if(!hit||!marks.get(hit.id)?.node.classList.contains('ally'))return
      const visible=[]
      for(const {node,row} of marks.values())if(!node.hidden&&row.kind===hit.kind&&row.troop===hit.troop)visible.push(row)
      return selectBox?.(visible,true)
    }
    act?.(up,forward,hit,extend,button)
  }
  function beginBox(start,add){
    if(!selectBox)return null
    const box=document.createElement('i'),origin=bodyId
    box.className='selectionBox'
    const count=document.createElement('b')
    box.append(count)
    const highlighted=new Set()
    let left,top,width,height
    function cancel(){
      for(const mark of highlighted){
        mark.node.classList.remove('inBox')
        models.highlight(mark)
      }
      highlighted.clear()
      box.remove()
      preview=null
    }
    function refresh(){
      if(origin!==bodyId||!selectBox)return cancel()
      const rows=[]
      for(const {node,row,x,y} of marks.values()){
        if(!node.hidden&&x>=left&&x<=left+width&&y>=top&&y<=top+height)rows.push(row)
      }
      const {units,total}=selectBox(rows,false,add)
      const targets=new Set(units.map(row=>marks.get(row.id)))
      for(const mark of highlighted)if(!targets.has(mark)){
        mark.node.classList.remove('inBox')
        models.highlight(mark)
        highlighted.delete(mark)
      }
      for(const mark of targets)if(!highlighted.has(mark)){
        mark.node.classList.add('inBox')
        models.highlight(mark)
        highlighted.add(mark)
      }
      const label=units.length+(total>units.length?' / '+total:'')
      if(count.textContent!==label)count.textContent=label
      return rows
    }
    function move(end,finish=false){
      const rect=layer.getBoundingClientRect()
      left=Math.min(start.x,end.x)-rect.left
      top=Math.min(start.y,end.y)-rect.top
      width=Math.abs(start.x-end.x)
      height=Math.abs(start.y-end.y)
      if(!finish){
        Object.assign(box.style,{left:left+'px',top:top+'px',width:width+'px',height:height+'px'})
        if(!box.parentNode)layer.append(box)
        preview=refresh
        refresh()
        return
      }
      const rows=refresh()
      cancel()
      if(rows)selectBox(rows,true,add)
    }
    return {move,cancel}
  }
  function clear(){
    selectBox=null
    preview?.()
    marks.clear()
    models.clear()
    layer.replaceChildren()
    act=null
    rally=null
  }
  return {sync,update,pick,beginBox,clear}
}
