import * as T from 'three'

const black=0x202c30,gunmetal=0x34454d,steel=0x85969a,ivory=0xdcd8c2
const brass=0xb88a48,rust=0xa04729

// All fittings share the hull's metal batch. Use open sections for the
// rigging and pipe ends that terminate inside other components.
export function steamFittings(w,level,{deck,half,width,rise},iron){
  const modern=level===10,paint=level===8?0xb7b5a2:modern?0x757f81:0x9ca8a7
  const add=(g,tint)=>w.add(g,tint,iron)
  const plate=(x,y,z,sx,sy,sz,tint)=>add(new T.BoxGeometry(sx,sy,sz).translate(x,y,z),tint)
  const up=new T.Vector3(0,1,0)
  function pipe(a,b,r,tint){
    const from=new T.Vector3(...a),to=new T.Vector3(...b),dir=to.clone().sub(from)
    const tube=new T.CylinderGeometry(r,r,dir.length(),5,1,true)
    tube.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,dir.normalize()))
    add(tube.translate(...from.lerp(to,.5).toArray()),tint)
  }
  function cable(a,b,sag){
    const from=new T.Vector3(...a),to=new T.Vector3(...b)
    const mid=from.clone().lerp(to,.5)
    mid.y-=sag
    add(new T.TubeGeometry(new T.QuadraticBezierCurve3(from,mid,to),5,.005,4),black)
  }
  for(const s of [-1,1]){
    // Short chain runs and plated hawse pipes on the rising forecastle.
    const z=.775*half,x=.093*s,y=rise(.775)
    plate(x,y+.012,z,.126,.04,.143,gunmetal)
    pipe([x,y+.025,z],[x,y+.081,z],.042,black)
    add(new T.CylinderGeometry(.057,.057,.018,8).translate(x,y+.082,z),level===8?brass:steel)
    const fairlead=[s*width(.865),rise(.865)+.014,.865*half]
    pipe([x,y+.057,z],fairlead,.012,black)
    add(new T.TorusGeometry(.031,.01,4,8).rotateX(1.33).translate(...fairlead),paint)

    // The aft deck drops away from the gun. Fit louvered vents outboard.
    const aft=-.825*half,h=rise(-.825)
    plate(.165*s,h+.026,aft,.117,.072,.135,gunmetal)
    for(let i=-1;i<=1;i++)plate(.165*s,h+.064,aft+i*.04,.13,.012,.022,paint)

    // Signal halyards, mast stays and navigation lights.
    cable([s*.445,deck+1.03,.41],[s*.318,deck+.593,.53],.035)
    cable([0,deck+1.37,.38],[s*width(0),deck+.089,0],.092)
    plate(s*.354,deck+.605,.704,.044,.058,.066,s<0?0xc43922:0x347458)
    plate(s*.354,deck+.642,.704,.057,.015,.083,gunmetal)
    // Steel doors and small, recessed portholes on the bridge wings.
    plate(s*.329,deck+.144,.782,.015,.252,.132,gunmetal)
    plate(s*.339,deck+.144,.782,.012,.228,.109,paint)
    for(const pos of [.32,.51,.782]){
      add(new T.CircleGeometry(.033,8).rotateY(s*Math.PI/2)
        .translate(s*(pos===.782 ? .348 : .328),deck+.209,pos),black)
    }
    const ring=new T.TorusGeometry(.069,.016,5,12).rotateY(s*Math.PI/2)
    add(ring.translate(s*.345,deck+.17,.42),rust)
    for(const side of [-1,1])plate(s*.346,deck+.17+side*.069,.42,.035,.034,.029,ivory)

    if(modern){
      // Lash two sealed survival capsules to each rack below the funnel.
      for(const pos of [-.54,-.205]){
        plate(s*.326,deck+.04,pos,.156,.068,.258,gunmetal)
        const pod=new T.CapsuleGeometry(.071,.164,2,8).rotateX(Math.PI/2)
        add(pod.translate(s*.326,deck+.146,pos),ivory)
        for(const offset of [-.066,.066]){
          const band=new T.CylinderGeometry(.075,.075,.025,8,1,true).rotateX(Math.PI/2)
          add(band.translate(s*.326,deck+.146,pos+offset),gunmetal)
        }
      }
      pipe([s*.275,deck+.74,.65],[s*.298,deck+1.35,.612],.007,black)
    }else{
      // Paired davits with suspended falls over the existing launch.
      for(const pos of [-.59,-.11]){
        const pivot=[s*.218,deck+.34,pos],hook=[s*.36,deck+.394,pos]
        pipe([s*.218,deck,pos],pivot,.019,paint)
        pipe(pivot,hook,.015,paint)
        pipe(hook,[s*.32,deck+.153,pos],.007,black)
      }
      const rim=new T.TorusGeometry(1,.044,4,12).rotateX(Math.PI/2).scale(.093,.17,.312)
      add(rim.translate(s*.32,deck+.143,-.35),gunmetal)
      for(const pos of [-.47,-.35,-.23])plate(s*.32,deck+.184,pos,.154,.013,.047,ivory)
      if(level===8){
        // Flared steam-era ventilators, with a shadowed forward mouth.
        pipe([s*.208,deck,-1.13],[s*.208,deck+.244,-1.13],.048,paint)
        const mouth=new T.CylinderGeometry(.083,.047,.119,10).rotateX(Math.PI/2)
        add(mouth.translate(s*.208,deck+.243,-1.098),brass)
        add(new T.CircleGeometry(.071,10).translate(s*.208,deck+.243,-1.037),black)
      }else{
        // Hooded searchlights on the bridge roof.
        pipe([s*.233,deck+.73,.709],[s*.233,deck+.851,.709],.017,steel)
        const hood=new T.CylinderGeometry(.058,.048,.095,10).rotateX(Math.PI/2)
        add(hood.translate(s*.233,deck+.854,.709),gunmetal)
        add(new T.CircleGeometry(.047,10).translate(s*.233,deck+.854,.758),ivory)
      }
    }
  }
}
