import * as T from 'three'

// Riders use the same articulated horse and elephant as the mounted archers.
// Their trappings are rigid parts of the mount and share its LOD batches.
export const cavalryGear={
  'persian-cavalry':'spear',carabineer:'musket',dragoon:'musket',
  horseman:'sword','spear-cavalry':'spear','war-elephant':'spear',
  cataphract:'sword',knight:'spear','royal-cuirassier':'sword','imperial-cuirassier':'sword'
}

export function tack(root,unit,team,{finish,loft,cord,oval}){
  const hide=finish('leather',0x442b20),brass=0xc39c56,iron=0x5d6368
  function add(shape,fine=false){
    shape.userData.fine=fine
    root.add(shape)
    return shape
  }
  function boss(x,y,z,r){
    const button=add(oval(r,r,r,brass,.41,.62),true)
    button.position.set(x,y,z)
  }
  if(unit==='war-elephant'){
    // Segmented forehead plate follows the brow and leaves the eyes clear.
    for(let i=0;i<5;i++){
      const y=1.77+i*.095,z=1.8-i*i*.008,w=.13+i*.034
      add(loft([[y,w*.8,.02,z],[y+.062,w,.035,z-.018],[y+.11,w,.021,z-.044]],i%2?hide:brass))
      boss(0,y+.045,z+.019,.019)
    }
    for(const s of [-1,1]){
      // Carry the cheek strap from the brow plate past the outside of
      // the eye, forward of the folded ear, then under the jaw.
      const cheek=[
        [.215,2.116,1.688],[.304,2.077,1.553],[.404,1.971,1.488],
        [.456,1.839,1.476],[.467,1.715,1.445],[.443,1.59,1.424],
        [.406,1.467,1.403],[.335,1.345,1.382],[.235,1.259,1.353],
        [.124,1.202,1.326],[0,1.18,1.311]
      ]
      add(cord(cheek.map(([x,y,z])=>[s*x,y,z]),.034,hide))
      for(const i of [1,4,6,7,8,9]){
        const [x,y,z]=cheek[i]
        boss(s*(x+.013),y,z+.024,.024)
      }
      const band=add(loft([[0,.081,.082,0],[.09,.075,.076,0]],brass))
      band.rotation.set(1.923,0,-s*.12)
      band.position.set(s*.243,1.411,1.69)
    }
    return
  }
  const knight=unit==='knight',heavy=knight||unit==='cataphract'
  const guns=cavalryGear[unit]==='musket',late=guns||unit.endsWith('cuirassier')
  // Barding wraps the barrel, with the girth visible forward of the saddle.
  if(heavy){
    const mantle=add(loft([[-.84,.177,.226,-1.167],[-.68,.343,.383,-1.15],[-.38,.374,.39,-1.128],
      [-.09,.376,.39,-1.098],[.23,.383,.392,-1.104],[.52,.343,.368,-1.132],[.68,.235,.3,-1.164]],knight?team:iron))
    mantle.rotation.x=Math.PI/2
    add(loft([[1.567,.07,.026,1.234],[1.726,.091,.033,1.179],[1.858,.11,.031,1.087],
      [1.961,.133,.03,.976],[2.013,.079,.03,.868]],iron))
    for(const [y,z] of [[1.63,1.244],[1.78,1.178],[1.926,1.042]])boss(0,y,z,.017)
  }
  for(const s of [-1,1]){
    if(heavy){
      const bands=knight?2:6
      for(let i=0;i<bands;i++){
        const d=(i-(bands-1)/2)*(knight?.24:.074),x=s*(.383-d*d)
        add(cord([[.79*x,1.155+d,-.734],[x,1.124+d,-.39],[x,1.1+d,.03],
          [x,1.113+d,.33],[.82*x,1.14+d,.575]],knight?.016:.012,knight?brass:hide,i>1))
      }
    }
    if(unit==='persian-cavalry'){
      // Braided breast collar and hanging bronze ornaments.
      add(cord([[s*.276,1.346,.425],[s*.276,1.092,.676],[0,.975,.818]],.021,team))
      for(let i=1;i<=4;i++){
        const d=i*.057
        boss(s*d,.966+d*.37,.844-d*d*1.98,.023)
      }
    }
    if(guns){
      // A leather valise hangs under each end of the bedroll.
      const bag=add(loft([[1.1,.07,.092,-.46],[1.16,.104,.129,-.46],
        [1.32,.102,.136,-.45],[1.371,.077,.113,-.444]],hide))
      bag.position.x=s*.31
      add(cord([[s*.309,1.379,-.449],[s*.414,1.325,-.455],[s*.412,1.22,-.46]],.022,0x885735))
      boss(s*.437,1.242,-.456,.014)
    }
    if(late){
      // Flapped holsters in front of the thighs, folded roll behind the cantle.
      const pouch=add(loft([[1.04,.043,.039,.41,s*.305],[1.375,.075,.092,.325,s*.235],
        [1.443,.092,.095,.306,s*.225],[1.469,.076,.084,.307,s*.224]],hide))
      pouch.rotation.x=.025
      boss(s*.313,1.388,.362,.024)
      const strap=add(loft([[-.019,.113,.108,0],[.019,.113,.108,0]],hide))
      strap.rotation.z=Math.PI/2
      strap.position.set(s*.183,1.548,-.448)
    }
    // Chest straps clear the shoulder joints and meet at the central medallion.
    add(cord([[s*.203,1.443,.3],[s*.324,1.295,.465],[s*.256,1.157,.705],[0,1.043,.835]],
      unit==='horseman'?.024:.036,unit==='spear-cavalry'?team:hide))
    boss(s*.28,1.202,.657,.024)
  }
  if(late){
    const roll=add(loft([[-.292,.09,.092,0],[-.256,.109,.106,0],[.256,.109,.106,0],[.292,.09,.092,0]],
      unit==='royal-cuirassier'?0x832d21:0x30445b))
    roll.rotation.z=Math.PI/2
    roll.position.set(0,1.548,-.448)
  }
  boss(0,1.046,.836,heavy?.071:.048)
}

// The spear's axis and the shield's face normal are both modelled along
// local +Y. Remove all three parent rotations before aiming in mount space.
const palm=new T.Quaternion(),direction=new T.Vector3(),up=new T.Vector3(0,1,0)
function hold(body,arm,x,y,z){
  const elbow=arm.children[0],tool=elbow.children[0]
  palm.copy(body.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion).invert()
  tool.quaternion.setFromUnitVectors(up,direction.set(x,y,z).normalize()).premultiply(palm)
}

// The generic human pose supplies the seated knees. Repose arms in the
// saddle so the striking hand passes alongside the animal's neck.
export function ride(rider,e,ms,moving,gear,heavy){
  const body=rider.children[2],left=body.children[0],right=body.children[1]
  const fore=right.children[0]
  const active=!moving&&(e.order?.type==='attack'||e.order?.engage&&e.order.target)
  // Melee weapons reload in four simulation ticks, including the lance.
  const strike=active?Math.sin(Math.PI*(ms%400)/400)**4:0
  const thrust=gear==='spear'
  body.rotation.x=(moving?.128:.025)+strike*.19
  body.rotation.y=thrust?-.16*strike:.28-.52*strike
  const shield=left.children[0].children.length>0
  left.rotation.z=shield?-.66:-.12
  left.rotation.x=shield?-.19:-.34
  left.children[0].rotation.x=shield?-1.24:-.96
  if(shield)hold(body,left,-.91,.1,.44)
  right.rotation.z=heavy?.84:.68
  right.rotation.x=-.33-strike*.91
  fore.rotation.x=-1.18+strike*.82
  // Carry the long lance over the elephant’s head, below the gate arch.
  // Keep the original downward angle at full extension.
  const carry=heavy?(moving?1.42:1.36):(moving?.71:.36)
  const angle=thrust?carry+((heavy?2.13:1.91)-carry)*strike:-.22+2.25*strike
  hold(body,right,thrust?.045:.26-.23*strike,Math.cos(angle),Math.sin(angle))
}
