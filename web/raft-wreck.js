import * as T from 'three'

const {PI,sin,cos}=Math
const pitch=0x392a23,bark=0x73432a,heart=0xbd8651,rope=0xc39c68,copper=0xcb7841

// Use the intact raft's local coordinates, with the bow on +Z.
// Keep the two lashed bundles together at the sides of the break.
export function raftWreck(w,reinforced=false){
  for(const s of [-1,1]){
    const z=s*.92
    w.beam([-.8,.129,z],[.8,.129,z],.05,bark)
    for(let i=-4;i<=4;i++){
      const x=.168*i
      const end=s>0?1.64-.03*i*i+.041*cos(i*4):-1.52+.013*i*i+.029*sin(i*2)
      const crack=.13+.1*sin(i*5)-.048*i+s*(.28+.115*cos(i*3+s))
      const tip=x+.036*sin(i*4+s),y=.005+.035*cos(i*2+s)
      const cut=[tip,y,crack]
      w.beam([x,.014,end],cut,.089,[pitch,bark,0x95623b][(i+6)%3])
      w.beam([x,.014,end],[x,.014,end+s*.008],.068,heart)
      w.beam(cut,[tip,y,crack-.011*s],.076,heart)
      w.beam([tip,y+.05,crack],[tip+.03,y+.076,crack-s*(.096+.049*sin(i))],.018,heart)
      w.add(new T.TorusGeometry(.102,.013,4,10).scale(1,1.5,1).rotateX(s*.28).translate(x,.053,z),rope)
    }
  }
  for(const i of [-3,-1,0,1,2]){
    const length=1.04+.18*sin(8*i)
    w.box(.155,.047,length,.166*i,.185,-1.09+length/2,i*.023,i*.052,i%2?0xa3693c:0x68402b)
  }
  w.box(.16,.049,1.07,.26,.174,.96,.46,.3,heart)
  w.box(.135,.045,.66,-.41,.148,.91,-.22,-.13,bark)

  // A forked stump, a loose stay and the upper spar across the afterdeck.
  w.beam([0,.17,-.52],[.21,.99,-.67],.056,pitch)
  for(const i of [-1,0,1])
    w.add(new T.ConeGeometry(.023,.16+i*.06,5).rotateZ(-.32+i*.12).translate(.232+i*.024,1.015,-.67),heart)
  for(const y of [.84,.87,.9])
    w.add(new T.TorusGeometry(.053,.014,4,10).rotateX(PI/2).rotateZ(-.25).translate(.25*(y-.17),y,-.65),rope)
  const stay=new T.QuadraticBezierCurve3(new T.Vector3(.19,.87,-.65),
    new T.Vector3(-.4,.15,-1.08),new T.Vector3(-.67,.16,-.95))
  w.add(new T.TubeGeometry(stay,10,.012,4,false),rope)
  w.beam([-.91,.18,-1.15],[.29,.29,-.17],.04,bark)
  w.beam([-.73,.14,-1.46],[-1.28,.04,-.36],.033,heart)

  // Partial shield discs retain their split leather faces and raised rims.
  function shield(x,y,z,lean,roll,arc){
    const place=g=>g.rotateY(roll).rotateZ(lean).translate(x,y,z)
    w.add(place(new T.CylinderGeometry(.213,.213,.038,16,1,false,.3,arc)),0x72412c)
    w.add(place(new T.TorusGeometry(.21,.017,5,16,arc).rotateX(-PI/2).rotateY(-PI/2+.3).translate(0,.022,0)),reinforced?copper:heart)
    w.add(place(new T.SphereGeometry(.068,8,5).scale(1,.58,1).translate(0,.024,0)),0xd5a262)
  }
  w.beam([.66,.08,-.83],[.76,.49,-.76],.029,pitch)
  shield(.789,.344,-.78,-1.17,.54,PI*1.52)
  shield(-.26,.233,.76,.23,-.33,PI*1.18)

  if(reinforced){
    // One copper-bound outrigger still attached, the other sheared off.
    for(const s of [-1,1]){
      const x=.87*s
      w.beam([x,.012,-1.22],[x,.012,s>0?1.39:-.08],.109,bark)
      for(const z of s>0?[-.87,-.24,.42,1.03]:[-.87,-.24]){
        w.beam([s*.59,.12,z],[s*.94,.12,z],.028,heart)
        w.add(new T.TorusGeometry(.117,.022,5,12).translate(x,.015,z),copper)
      }
    }
    w.beam([.57,.14,1.09],[.65,.58,1.17],.034,heart)
    w.box(1.05,.095,.055,.08,.28,1.1,-.12,.13,bark)
    w.box(.68,.094,.056,.32,.412,1.138,-.12,.17,heart)
    w.box(.41,.069,.061,.46,.512,1.16,-.12,.17,copper)
  }
}
