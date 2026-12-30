import * as T from 'three'

const oak=0x75452b,ash=0xc19259,tar=0x352823,hemp=0xb99c67,brass=0xc99a51
const up=new T.Vector3(0,1,0)

// Near-only fittings share the hull's wood and metal batches. Open rope ends
// terminate inside spars or blocks, so they don't need separate end caps.
export function sailFittings(w,level,{deck,width,half},iron){
  const poop=deck+(level===5 ? .55 : level===6 ? .39 : .26)+.019
  const gilding=level===7?brass:ash
  function cord(a,b,r=.006,tint=tar){
    const from=new T.Vector3(...a),d=new T.Vector3(...b).sub(from)
    const tube=new T.CylinderGeometry(r,r,d.length(),4,1,true)
    tube.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,d.normalize()))
    w.add(tube.translate(...from.lerp(new T.Vector3(...b),.5).toArray()),tint)
  }
  function board(x,y,z,sx,sy,sz,tint){
    w.add(new T.BoxGeometry(sx,sy,sz).translate(x,y,z),tint)
  }
  function drum(x,y,z,r,h,tint,material){
    w.add(new T.CylinderGeometry(r,r,h,10).translate(x,y,z),tint,material)
  }

  // Ratlines taper with each pair of shrouds. The lower yard braces run
  // aft through wooden blocks to the belaying rails, clear of the canvas.
  function rig(z,top,span,tiers,base,foot){
    const yard=top-(top-base-.39)*(tiers-1)/tiers
    const platform=yard-.037
    drum(0,platform,z-.062,.116,.033,oak)
    drum(0,platform+.019,z-.062,.12,.012,gilding)
    for(const side of [-1,1]){
      const x=side*width((z-.22)/half)*.83
      const head=[0,platform,z-.048]
      const ends=[z-.35,z-.08].map(p=>[x,foot+.093,p])
      board(x,foot+.049,z-.215,.05,.106,.335,oak)
      for(const end of ends){
        cord(end,head,.009)
        w.add(new T.CylinderGeometry(.035,.035,.025,8).rotateZ(Math.PI/2).translate(...end),tar)
      }
      const rungs=Math.floor((platform-foot)/.095)
      for(let i=1;i<rungs;i++){
        const f=i/rungs
        const [a,b]=ends.map(end=>end.map((p,j)=>p+f*(head[j]-p)))
        cord(a,b,.005,oak)
      }
      const block=[x,foot+.206,z-.35]
      const tip=[side*(span+.035),yard,z]
      cord(tip,block,.007,hemp)
      cord(block,[x,foot+.096,z-.35],.009,tar)
      w.add(new T.SphereGeometry(.027,6,4).scale(1,1.52,1).translate(...block),ash)
      if(tiers>1)cord(tip,[0,top,z-.016],.006,hemp)
    }
  }
  const tiers=level===5?2:3
  rig(-.14,level===7?3.11:2.83,.93,tiers,deck,deck)
  rig(.93,level===5?2.13:2.56,.74,tiers,deck,deck)
  rig(-1.19,2.14,.58,level===7?2:1,deck+.24,poop)

  // Hatch coaming, openwork grating and timber capstan with iron binding.
  board(0,deck+.022,.36,.33,.048,.48,tar)
  for(let i=-3;i<=3;i++)board(i*.046,deck+.051,.36,.018,.019,.454,ash)
  for(let i=-4;i<=4;i++)board(0,deck+.06,.36+i*.055,.33,.014,.017,oak)
  drum(0,deck+.088,-.627,.083,.176,oak)
  for(const h of [.027,.152])drum(0,deck+h,-.627,.099,.027,0x35312d,iron)
  drum(0,deck+.184,-.627,.106,.029,ash)
  for(const s of [-1,1]){
    cord([-.18,deck+.173,-.627+s*.086],[.18,deck+.173,-.627-s*.086],.013,oak)

    // Quarterdeck rail follows the stepped stern, with a hooded lantern
    // above each aft corner and a short ladder down to the waist.
    const post=z=>s*width(z/half)*.826
    for(let i=0;i<5;i++){
      const z=-1.24-i*.134
      board(post(z),poop+.074,z,.023,.15,.025,oak)
      if(i)cord([post(z),poop+.15,z],[post(z+.134),poop+.15,z+.134],.016,gilding)
    }
    const x=post(-1.776)
    drum(x,poop+.191,-1.776,.039,.096,0xf5c679)
    drum(x,poop+.154,-1.776,.047,.021,brass,iron)
    w.add(new T.ConeGeometry(.055,.067,8).translate(x,poop+.265,-1.776),tar,iron)
    cord([s*.102,deck,-.853],[s*.102,poop,-1.174],.014,oak)

    // Cathead and stowed anchor at the bow.
    const bow=width(1.37/half)*s
    w.spar([.62*bow,deck,1.32],[bow+s*.122,deck+.145,1.37],.028,ash)
    const ax=bow+s*.095
    w.spar([ax,deck+.14,1.37],[ax,deck-.176,1.15],.018,0x39383a,iron)
    w.spar([ax-.094,deck+.074,1.327],[ax+.094,deck+.074,1.327],.019,oak)
    for(const arm of [-1,1])
      w.spar([ax,deck-.176,1.15],[ax,deck-.078,1.102+arm*.113],.023,0x39383a,iron)
  }
  const steps=level===5?6:4
  for(let i=1;i<steps;i++){
    const t=i/steps
    board(0,deck+(poop-deck)*t,-.853-.321*t,.215,.024,.065,ash)
  }
}
