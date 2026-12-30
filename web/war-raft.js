import * as T from 'three'
import {person,pose,detail} from './people.js'

const {PI,sin,cos}=Math
const bark=0x714327,ash=0xbe8a50,line=0xd6ac72,hide=0x683e29
const hulls=new Map()

// Local +Z is the bow. Two lashed crossbeams carry a split-board deck
// above nine uneven logs. Leave the log ends and cut heartwood exposed.
function build(team,w,cloth,reinforced){
  for(let i=-4;i<=4;i++){
    const x=i*.168,r=.089+.004*sin(i*7),bow=1.64-.03*i*i+.041*cos(i*4)
    const stern=-1.52+.013*i*i+.029*sin(i*2)
    w.spar([x,.015,stern],[x,.015,bow],r,[bark,0x96653e,0x835330][(i+6)%3])
    for(const z of [stern,bow]){
      const end=z+Math.sign(z)*.006
      w.spar([x,.015,z],[x,.015,end],r*.83,ash)
      w.spar([x,.015,end],[x,.015,end*1.001],r*.5,0xa1693b)
    }
  }
  for(const s of [-1,1]){
    const z=s*.92
    w.spar([-.81,.131,z],[.81,.131,z],.05,bark)
    for(let i=-4;i<=4;i++){
      const x=.168*i
      w.add(new T.TorusGeometry(.102,.013,5,12).rotateX(.27*s).scale(1,1.52,1).translate(x,.053,z),line)
    }
    w.spar([s*.64,.21,-1],[s*.64,.21,1],.035,ash)
    for(const a of [-.79,.02,.78]){
      // Reinforced leather shields hung from the low rail.
      const x=s*.682
      w.spar([x,.15,a],[x,.58,a],.024,bark)
      w.add(new T.CylinderGeometry(.217,.217,.037,20).rotateZ(PI/2).translate(x,.407,a),hide)
      w.add(new T.TorusGeometry(.212,.018,6,20).rotateY(PI/2).translate(x+s*.022,.407,a),ash)
      w.add(new T.CircleGeometry(.18,20).rotateY(s*PI/2).translate(x+s*.023,.407,a),team,cloth)
      w.add(new T.SphereGeometry(.077,10,7).scale(.65,1,1).translate(x+s*.028,.407,a),0xd3a566)
    }
  }
  for(let i=-3;i<=3;i++)
    w.add(new T.BoxGeometry(.162,.048,2.1+.05*sin(i*5)).translate(i*.166,.197,0),i%2?ash:0xaa7448)
  // Raked mast, rigging and a wind-filled linen square with dyed selvages and centre stripe.
  w.spar([0,.209,-.52],[0,2.29,-.65],.043,bark)
  w.spar([-.875,2.15,-.58],[.875,2.15,-.58],.031,ash)
  for(const s of [-1,1]){
    w.line([0,2.27,-.65],[s*.36,1.22,-1.01],[s*.59,.16,-1.26],.011,line)
    w.line([s*.74,.97,-.45],[s*.67,.51,-.24],[s*.64,.21,.03],.011,line)
  }
  for(let i=0;i<12;i++){
    const panel=new T.PlaneGeometry(1,1,2,10)
    const p=panel.attributes.position
    for(let j=0;j<p.count;j++){
      const u=(i+p.getX(j)+.5)/6-1,t=p.getY(j)+.5
      const x=u*(.74+.05*t)
      p.setXYZ(j,x,.89+1.25*t+.08*u*u*(1-t),-.58+.13*(1-t)+sin(PI*t)*(.31-.13*u*u))
    }
    panel.computeVertexNormals()
    w.add(panel,[0,5,6,11].includes(i)?team:i%2?0xe5d3b1:0xcdba93,cloth)
  }
  // Steering sweep and a shallow leather tray of ready sling stones.
  w.spar([.49,.6,-.36],[.93,-.016,-1.55],.024,ash)
  w.add(new T.SphereGeometry(1,9,6).scale(.108,.029,.293).rotateX(-.45).rotateY(-.35).translate(.93,-.016,-1.55),bark)
  w.add(new T.CylinderGeometry(.147,.11,.086,14).translate(-.38,.26,.04),hide)
  for(let i=0;i<7;i++)
    w.add(new T.SphereGeometry(.048,7,5).translate(-.38+.086*sin(i*2.4),.318+i*.006,.04+.086*cos(i*2.4)),i%2?0x888170:0x626057,cloth)
  if(reinforced){
    // Copper bindings, side floats and forward breastwork on the upgraded raft.
    for(const side of [-1,1]){
      w.spar([side*.87,.013,-1.22],[side*.87,.013,1.39],.109,bark)
      for(const z of [-.87,-.24,.42,1.03]){
        w.spar([side*.59,.12,z],[side*.94,.12,z],.028,ash)
        w.add(new T.TorusGeometry(.117,.017,6,12).translate(side*.87,.015,z),0xc47a4f,cloth)
      }
      w.spar([side*.57,.21,1.09],[side*.57,.78,1.09],.029,ash)
    }
    for(let j=0;j<4;j++)
      w.add(new T.BoxGeometry(1.17,.094,.054).translate(0,.284+j*.1,1.105),j===3?team:j%2?ash:bark)
  }
  const hull=w.finishBatch()
  hull.name=reinforced?'frigate-1':'war-raft'
  hull.userData.frigateLevel=reinforced?1:0
  return hull
}

export function warRaft(team,workshop,cloth,reinforced=false){
  const key=team+':'+reinforced
  if(!hulls.has(key))hulls.set(key,build(team,workshop(),cloth,reinforced))
  const root=new T.Group(),hull=hulls.get(key).clone()
  // Cache only the rigid parts. Each slinger needs independent bones and
  // the existing rider disposal path releases its skin when the raft sinks.
  const crew=person(true,team,1,'sling','slinger',2)
  crew.name='raft-slinger'
  crew.position.set(0,.222,.56)
  crew.scale.setScalar(.79)
  hull.add(crew)
  root.add(hull)
  root.userData.rider=crew
  return root
}

export function raftPose(node,e,seconds,distance,lite){
  const crew=node.userData.rider
  detail(crew,distance,lite)
  pose(crew,e,seconds*1000,false)
}
