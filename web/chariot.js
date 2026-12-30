import * as T from 'three'
import {variants} from './mount-shapes.js'

// Local axes: the horse pulls towards +Z. Keep the rear open for the archer.
export function chariotBody(root,team,{finish,box,beam,mesh,cord}){
  const oak=finish('wood',0x875333),ash=finish('wood',0xb78350),leather=finish('leather',0x42291e),bronze=0xba8644
  function place(parent,part,x,y,z,fine=false){
    part.position.set(x,y,z)
    if(fine)part.userData.fine=true
    parent.add(part)
    return part
  }
  function across(parent,r,length,color,x,y,z,fine=false){
    const rod=place(parent,beam(r,length,color),x,y,z,fine)
    rod.rotation.z=Math.PI/2
    return rod
  }
  const wheels=[]
  across(root,.056,1.34,leather,0,.39,-.36)
  for(let i=0;i<6;i++)
    place(root,box(.9,.08,.163,i%2?oak:ash),0,.52,-.78+i*.167)
  for(let i=0;i<4;i++){
    const color=[oak,ash,team,oak][i]
    place(root,box(.85,.11,.053,color),0,.615+i*.115,.16)
  }
  across(root,.036,.94,leather,0,1.035,.16)
  place(root,box(.88,.065,.045,team),0,.493,-.86)
  for(const s of [-1,1]){
    const wheel=new T.Group()
    place(root,wheel,s*.565,.39,-.36)
    wheels.push(wheel)
    const ring=(radius,thickness,color,offset,fine=false)=>{
      const rim=(sides,n)=>new T.TorusGeometry(radius,thickness,sides,n).rotateY(Math.PI/2)
      const geometry=fine?rim(6,24):variants(rim(6,24),rim(5,16),rim(4,12))
      place(wheel,mesh(geometry,color),offset,0,0,fine)
    }
    ring(.35,.04,oak,0)
    ring(.381,.009,leather,0,true)
    ring(.35,.009,bronze,s*.036,true)
    across(wheel,.082,.182,oak,0,0,0)
    across(wheel,.062,.032,bronze,s*.093,0,0,true)
    across(wheel,.03,.052,leather,s*.104,0,0,true)
    for(let i=0;i<4;i++)
      place(wheel,box(.034,.664,.033,ash),0,0,0).rotation.x=i*Math.PI/4

    const x=s*.417
    place(root,box(.065,.08,1.09,leather),x,.465,-.357)
    for(let i=0;i<3;i++)
      place(root,box(.048,.09,.945,[oak,ash,team][i]),x,.604+.094*i,-.336)
    for(const [z,h] of [[-.8,.36],[-.32,.48],[.15,.55]]){
      place(root,box(.05,h,.056,leather),s*.445,.49+h/2,z)
      place(root,box(.06,.046,.069,bronze),s*.445,.456+h,z,true)
      across(root,.016,.018,bronze,s*.472,.63,z,true)
    }
    root.add(cord([[x,.84,-.81],[x,.948,-.32],[x,1.035,.16]],.031,oak))
    // Paired shafts clear the flanks, rising to meet the breast harness.
    const shaft=cord([[x,.465,.06],[s*.357,.63,.61],[s*.317,.866,1.54]],.031,ash)
    root.add(shaft)
    for(const z of [.22,.265,.31])
      place(root,beam(.041,.032,leather),s*(.417-.11*(z-.06)),.465+.31*(z-.06),z,true).rotation.x=1.27
    across(root,.045,.147,bronze,s*.287,.86,1.49)
    root.add(cord([[s*.315,.86,1.49],[s*.275,.99,1.48],[s*.15,1.122,1.45],[0,1.16,1.44]],.025,leather))
    root.add(cord([[s*.315,.86,1.49],[s*.25,.81,1.72],[0,.84,1.89]],.03,leather))
  }
  return wheels
}
