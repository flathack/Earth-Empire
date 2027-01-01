// Studio-only entry points for props which do not have a production button.
// Keep gameplay modules in charge of all geometry, materials and animation.
import * as T from 'three'
import {kernel} from '../../web/kernel.js'
import {treeCrown} from '../../web/crown.js'
import {treeWood,treeDetail} from '../../web/tree-model.js'
import {outcrop} from '../../web/outcrops.js'
import {berryModel,berryDetail} from '../../web/berry-model.js'
import {deer} from '../../web/deer.js'
import {wildlife} from '../../web/wildlife.js'
import {fishingModel} from '../../web/fishing.js'
import {skiff} from '../../web/skiff.js'
import {landscapeProps} from '../../web/landscape.js'
import {volcanoes} from '../../web/volcano.js'
import {scaffold} from '../../web/scaffold.js'
import {supports} from '../../web/foundation.js'
import {wonders} from '../../web/wonders.js'
import {ruinModel} from '../../web/ruins.js'
import {wreckModel} from '../../web/wrecks.js'
import {ferryLabels} from '../../web/ferry-labels.js'
import {hunterLabels} from '../../web/portraits.js'
import {hunters} from '../../web/submarine.js'
import {frigateLabels} from '../../web/frigate-labels.js'
import {bodies,FALL_MS} from '../../web/bodies.js'
import {ramModel} from '../../web/ram-model.js'
import {person,pose,detail} from '../../web/people.js'
import {fireEffects} from '../../web/fire.js'

const roman='– I II III IV V VI VII VIII IX X XI XII XIII XIV XV'.split(' ')
const span=(from=1,to=15)=>from===to?roman[from]:roman[from]+'–'+roman[to]
const buildingTypes=[
  ['wall','Mauer',3],['gate','Tor',3],['tower','Wachturm'],
  ['dock','Hafen',2],['house','Haus'],['settlement','Siedlung'],['capital','Hauptstadt'],
  ['barracks','Kaserne'],['archery','Bogenschießplatz',2,6],['stable','Stall',3,9],
  ['siege','Belagerungswerkstatt',4],['town','Stadtzentrum'],['farm','Feld',3],
  ['granary','Kornspeicher',3],['temple','Tempel'],['hospital','Hospital',3],
  ['university','Universität',3],
  ...Object.entries(wonders).map(([id,row])=>[id,row[2],3])
]

function tree(id,climate){
  const node=new T.Group(),{canopy,tips}=treeCrown(id,climate)
  node.add(canopy,treeWood(id,tips,climate))
  treeDetail(node,3,false)
  return node
}

function bird(name){
  const scene=new T.Group()
  wildlife(scene)
  const node=scene.getObjectByName(name).removeFromParent()
  node.position.set(0,0,0)
  return node
}

// Preserve instance colours, transforms and wind shaders. Isolate the first
// complete specimen from each batch, retaining all pieces of the bridge.
function sample(mesh,count=1){
  const part=new T.InstancedMesh(mesh.geometry,mesh.material,count)
  const matrix=new T.Matrix4(),color=new T.Color()
  for(let i=0;i<count;i++){
    mesh.getMatrixAt(i,matrix)
    part.setMatrixAt(i,matrix)
    mesh.getColorAt(i,color)
    part.setColorAt(i,color)
  }
  return part
}

function base(type){
  const node=new T.Group(),foundation=supports(type)
  const settings={mapType:'generated',terrainKind:1,mapSize:2,mapPlayers:2,seed:42}
  const point=type==='dock'?{x:-52.65,z:4.78}:{x:-56.281,z:10.107}
  foundation.place(settings,node,point)
  return node.add(foundation)
}

function fallen(unit){
  const team=0x4398cc,scene=new T.Group(),site=bodies(scene)
  const node=unit?ramModel(unit,team):person(true,team,1,'spear')
  node.userData.id=1
  if(!unit){
    detail(node,3)
    pose(node,{id:1,type:'soldier'},650,false)
  }
  const {wrapper}=site.add(node)
  site.update(0)
  site.update(FALL_MS+1800)
  return wrapper.removeFromParent()
}

function projectile(kind){
  const scene=new T.Group(),source=new T.Group(),target=new T.Group()
  const data=source.userData
  data.shot={tick:0,time:0,flight:5,sx:0,sz:0,x:5,z:0,target:2}
  if(kind==='arrow'){data.gear='bow';data.shot.flaming=1}
  else if(kind==='spear')data.rider=Object.assign(new T.Group(),{userData:{gear:'spear'}})
  else if(kind==='stone')data.releasePoint=new T.Vector3(0,2,0)
  else data.round=kind
  const fire=fireEffects(scene,()=>0)
  fire(new Map([[1,source],[2,target]]),200,2)
  return scene.children.find(child=>child.isMesh).removeFromParent()
}

export function extras(){
  const rows=[]
  function add(group,id,de,file,make,epoch=span()){
    rows.push({id,de,group,epoch,source:'web/'+file+'.js',make})
  }
  for(const [climate,label] of ['Laubbaum','Nadelbaum','Schirmbaum'].entries())
    for(let i=0;i<7;i++)add('Bäume','tree-'+climate+'-'+i,label+' · Form '+(i+1),'crown',()=>tree(i,climate))
  for(let i=0;i<4;i++){
    for(const [id,label] of Object.entries({gold:'Goldader',iron:'Eisenerz',stone:'Steinvorkommen'}))
      add('Rohstoffe',id+'-'+i,label+' · Form '+(i+1),'outcrops',()=>outcrop(id,i))
    add('Rohstoffe','berries-'+i,'Beerenstrauch · Form '+(i+1),'berry-model',()=>{
      const shrub=berryModel(i)
      berryDetail(shrub,3,false)
      return shrub
    })
  }
  add('Tiere','deer','Hirsch','deer',()=>deer(false))
  add('Tiere','carcass','Erlegter Hirsch','deer',()=>deer(true))
  add('Tiere','fish','Fisch aus dem Schwarm','fishing',()=>fishingModel('fish',0).children[0].removeFromParent())
  for(const [name,label] of Object.entries({'mallard-drake':'Stockente · Erpel','mallard-hen':'Stockente · Weibchen','red-kite':'Rotmilan'}))
    add('Tiere',name,label,'wildlife',()=>bird(name))

  let valley,dry
  const river=()=>valley??=landscapeProps()
  const plain=()=>dry??=landscapeProps(true)
  for(const [kind,label] of Object.entries({reed:'Schilf',cattail:'Rohrkolben',sedge:'Segge',flowers:'Uferblumen',roots:'Wurzelwerk'}))
    add('Landschaft','river-'+kind,label,'riparian',()=>sample(river().find(m=>m.name==='river-'+kind)))
  add('Landschaft','pebble','Uferstein','landscape',()=>sample(river().find(m=>m.geometry.type==='IcosahedronGeometry')))
  add('Landschaft','grass','Grasbüschel','landscape',()=>sample(river().find(m=>m.material.name==='wind-grass')))
  add('Landschaft','seed-heads','Gräser mit Ähren','landscape',()=>sample(plain().filter(m=>m.material.name==='wind-grass')[1]))
  add('Landschaft','distant-tree','Baum am Kartenrand','landscape',()=>{
    const [trunks,leaves]=river().slice(-2)
    return new T.Group().add(sample(trunks,4),sample(leaves,8))
  })
  add('Landschaft','river-bridge','Holzbrücke','landscape',()=>{
    const start=river().findIndex(m=>m.geometry.type==='BoxGeometry')
    const parts=river().slice(start,start+3)
    if(parts.length!==3||parts.some((mesh,i)=>mesh.count!==[44,24,190][i]))throw Error('Bridge batches changed')
    return new T.Group().add(...parts.map(m=>sample(m,m.count)))
  })
  add('Landschaft','moored-skiff','Festgemachter Kahn mit Poller','skiff',()=>{
    const group=new T.Group()
    skiff(group)
    return group
  })
  add('Landschaft','volcano','Ausbrechender Vulkan','volcano',()=>{
    const group=new T.Group()
    volcanoes(group,{apply(){}},()=>0)({settings:{},disasters:[{kind:'volcano',x:0,z:0,next:10,left:3}]},4)
    return group
  })
  for(const [id,label,start] of [['wall','Mauer',3],['tower','Turm und Tor'],['house','Haus und Wirtschaftsgebäude'],['settlement','Siedlung'],['babel','Weltwunder',3],['barracks','Standard']]){
    for(const high of [false,true])add('Baustellen','scaffold-'+id+(high?'-high':'-low'),
      (high?'Baugerüst':'Absteckung')+' · '+label,'scaffold',()=>{
        const frame=scaffold(id)
        if(!high)frame.remove(frame.children[1])
        return frame
      },span(start))
  }
  for(const [id,label] of [['town','Mauersockel'],['house','Haussockel mit Treppe'],['dock','Pfahlgründung mit Landgang']])
    add('Baustellen','support-'+id,label,'foundation',()=>base(id),span(id==='dock'?2:1))
  for(const [id,label,first,last] of buildingTypes)
    add('Ruinen','ruin-'+id,'Ruine · '+label,'ruins',()=>ruinModel(id),span(first,last))
  add('Ruinen','ruin-colosseum-continental','Ruine · Kolosseum · Kontinental','ruins',()=>ruinModel('colosseum',2),span(3))
  for(const [type,label,age] of [['temple','Tempel',1],['hospital','Hospital',3],['university','Universität',3],['granary','Kornspeicher',3],['settlement','Siedlung',1],['town','Stadtzentrum',1],['capital','Hauptstadt',1]])
    add('Ruinen','ruin-'+type+'-continental','Ruine · '+label+' · Kontinental','ruins',()=>ruinModel(type,undefined,2),span(age))
  add('Ruinen','ruin-barracks-continental','Ruine · Kaserne · Kontinental','ruins',()=>ruinModel('barracks',undefined,2),span(1))
  add('Ruinen','ruin-farm-continental','Ruine · Feld · Kontinental','ruins',()=>ruinModel('farm',undefined,1),span(3))
  add('Ruinen','ruin-house-continental','Ruine · Wohnhaus · Kontinental','ruins',()=>ruinModel('house',undefined,1),span(1))
  for(const [i,first] of [2,4,8,11,13].entries())
    add('Wracks','wreck-fishing-'+i,'Wrack · Fischerboot '+i,'wrecks',()=>wreckModel(false,i),span(first))
  for(const [i,{de}] of ferryLabels.entries())
    add('Wracks','wreck-ferry-'+i,'Wrack · '+de,i?'ferry-wreck':'wrecks',()=>wreckModel(true,i),span(kernel.ferry_epoch(i)))
  for(const [i,{de}] of frigateLabels.entries())
    add('Wracks','wreck-naval-'+i,'Wrack · '+de,i<2?'raft-wreck':'frigate-wreck',()=>wreckModel(false,i,true),span(kernel.frigate_epoch(i)))
  for(const [i,{id,de}] of hunterLabels.entries())
    add('Wracks','wreck-'+id,'Wrack · '+de,'hunter-model',()=>wreckModel(false,i,false,true),span(hunters[i].epoch))
  add('Wracks','wreck-ram','Trümmer · Rammbock','ram-wreck',()=>fallen('ram'),span(4,6))
  add('Wracks','wreck-heavy-ram','Trümmer · Schwerer Rammbock','ram-wreck',()=>fallen('heavy-ram'),'VI')
  add('Fallpose','fallen-soldier','Gefallener Soldat · vorhandenes Figurenmodell','bodies',()=>fallen())
  for(const [id,label,epoch] of [['arrow','Pfeil','III–VI'],['spear','Wurfspeer der persischen Kavallerie','V'],['stone','Wurfstein','IV–VI'],['ball','Kanonenkugel','VII–XV'],['shell','Granate','X–XV'],['pulse','Energiegeschoss','XIII–XV'],['missile','Rakete','XIII–XV']])
    add('Geschosse','projectile-'+id,label,'fire',()=>projectile(id),epoch)
  return rows
}
