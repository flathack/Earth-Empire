import * as T from 'three'

// Fit an external figure to the joints of the procedural one. Both share the
// same rest pose, so only the joint numbers differ between templates.
const white=new T.Color(0xffffff)

// Slot of every named joint in the traversal order used by rig.js.
export function jointSlots(parts){
  const torso=parts[6],arms=parts.filter(p=>p.parent===torso&&p.position.y>.3&&Math.abs(p.position.x)>.1)
  const slots={bein_r:0,knie_r:1,fuss_r:2,bein_l:3,knie_l:4,fuss_l:5,rumpf:6,kopf:parts.findIndex(p=>p.name==='archer-neck')}
  for(const arm of arms){
    const side=arm.position.x<0?'r':'l',fore=arm.children[0],grip=fore.children[0]
    slots['arm_'+side]=parts.indexOf(arm)
    slots['unterarm_'+side]=parts.indexOf(fore)
    slots['geraet_'+side]=grip?parts.indexOf(grip):parts.indexOf(fore)
  }
  return slots
}

// Copies share every buffer except the joint numbers of one template shape
// and the small colour buffer of one team.
export function figureGeometry(model,level,slots,team,tints={}){
  const order=model.joints.map(name=>slots[name]),shape=level+':'+order.join(',')
  const key=[shape,team,tints.skin,tints.hair].join('|')
  let geometry=model.views.get(key)
  if(geometry)return geometry
  const source=model.levels[Math.min(level,model.levels.length-1)]
  let joints=model.views.get(shape)
  if(!joints){
    const old=source.attributes.skinIndex,array=new Uint8Array(old.count*4)
    for(let i=0;i<old.count;i++)for(let k=0;k<4;k++)array[i*4+k]=order[old.getComponent(i,k)]
    joints=new T.BufferAttribute(array,4)
    model.views.set(shape,joints)
  }
  const kind=source.attributes._klasse,colours=new Uint8Array(kind.count*4).fill(255)
  const dyes=[white,new T.Color(team),tints.skin?new T.Color(tints.skin):white,tints.hair?new T.Color(tints.hair):white,white]
  for(let i=0;i<kind.count;i++){
    const c=dyes[kind.getX(i)]??white
    colours[i*4]=Math.min(255,c.r*255+.5)
    colours[i*4+1]=Math.min(255,c.g*255+.5)
    colours[i*4+2]=Math.min(255,c.b*255+.5)
  }
  geometry=new T.BufferGeometry()
  for(const name of ['position','normal','uv','skinWeight'])geometry.setAttribute(name,source.attributes[name])
  geometry.setAttribute('skinIndex',joints)
  geometry.setAttribute('color',new T.BufferAttribute(colours,4,true))
  geometry.setIndex(source.index)
  model.views.set(key,geometry)
  return geometry
}
