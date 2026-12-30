import * as T from 'three'

// Shared vehicle lane and service clearances. The metal shed has a rolled
// standing-seam roof, the later shell carries its loads on external frames.
export function assembly({box,shaft,place,stage,far},future){
  const skin=future?0xd4d8d2:0x879189,frame=future?0x495768:0x555e57
  const gap=0x252e34,metal=0xa7aaa3,signal=0xefab39,light=future?0x9fe5fa:0xffe6b5
  const sides=[-1,1]
  function plate(points,z,d,color,material='steel'){
    const section=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
    const g=new T.ExtrudeGeometry(section,{depth:d,bevelEnabled:false})
    place(g,0,0,z-d/2,color,material)
  }
  function edge(x,y,u,v,z,w,d,color,material='steel'){
    box((x+u)/2,(y+v)/2,z,Math.hypot(u-x,v-y),w,d,color,material,Math.atan2(v-y,u-x))
  }

  stage(0)
  box(0,.12,-.06,2.66,.48,2.6,0x928e85,'clay')
  for(let i=0;i<3;i++)box(0,.09-.059*i,1.31+i*.144,1.91,.37-.1*i,.145,0xb7b5ab,'clay')
  if(!far)for(const s of sides){
    box(s*.8,.364,.24,.046,.006,1.99,signal,'clay')
    for(let i=0;i<6;i++)box(s*.586,.364,-.91+i*.36,.129,.006,.173,0x514f48,'clay')
  }

  stage(1)
  box(0,1.53,-1.23,2.34,2.34,.14,frame,'steel')
  box(0,2.37,.884,2.3,.66,.146,frame,'steel')
  box(0,2.37,.963,1.85,.29,.036,0x638497,'glass')
  box(0,2.08,1.055,1.93,.077,.32,frame,'steel')
  box(0,2.056,1.206,1.54,.037,.035,light,'glow')
  // Raised rolling door, inspection lamps and a travelling bridge hoist.
  box(0,1.921,.791,1.86,.34,.074,metal,'steel')
  box(0,1.758,.831,1.86,.045,.02,gap,'iron')
  box(0,2.12,-.405,2.19,.11,.14,signal,'steel')
  for(const s of sides){
    box(s*1.14,1.53,-.147,.135,2.34,2.274,skin,'steel')
    box(s*1.014,1.53,.871,.233,2.34,.208,frame,'steel')
    box(s*1.021,1.276,.994,.139,1.575,.045,0xffffff,'cloth')
    box(s*1.207,.63,-.134,.136,.54,2.239,frame,'steel')
    box(s*.83,2.043,-.19,.079,.049,1.719,light,'glow')
    box(s*.884,.607,1.101,.075,.49,.075,signal,'steel')
    box(s*1.21,2.207,-.125,.023,.34,1.98,0x799299,'glass')
    if(future){
      // Splayed legs and inset service panels flank the loading aperture.
      for(const z of [-1.012,-.182,.68]){
        plate([[1.1,.36],[1.403,.36],[1.403,1.012],[1.269,1.977],[1.28,2.70],[1.1,2.70]]
          .map(([x,y])=>[x*s,y]),z,.32,frame)
        edge(s*1.381,1.138,s*1.268,1.946,z,.062,.225,skin)
        box(s*1.294,2.31,z,.039,.614,.226,skin,'steel')
        if(!far)box(s*1.413,.782,z,.022,.079,.19,light,'glow')
      }
      edge(s*.61,2.027,s*.902,1.737,.981,.156,.159,skin)
      box(s*1.04,2.379,1.027,.17,.35,.095,skin,'steel')
      box(s*1.04,2.379,1.085,.087,.164,.035,light,'glow')
    }else{
      for(const z of [-1.153,-.45,.253,.925])
        box(s*1.229,1.574,z,.104,2.25,.085,frame,'steel')
      if(!far)for(let i=0;i<29;i++){
        const z=-1.195+i*.076
        box(s*1.214,1.46,z,.028,1.136,.032,metal,'steel')
        box(s*1.214,2.547,z,.028,.282,.032,metal,'steel')
      }
    }
    if(!far){
      for(const y of [.5,.694])box(s*.884,y,1.101,.078,.073,.078,gap,'iron')
      for(const y of [2.019,2.4,2.63])box(s*1.221,y,-.132,.034,.048,2.13,frame,'steel')
      for(const z of [-1.093,-.206,.683]){
        box(s*.932,.83,z,.044,.94,.045,metal,'steel')
        box(s*1.044,.83,z,.069,.94,.045,frame,'steel')
      }
      for(const z of [-.88,-.43,.02,.47])box(s*.907,.782,z,.336,.044,.433,frame,'steel')
      for(const y of [.66,1.19])box(s*.932,y,-.221,.084,.091,1.804,metal,'steel')
    }
  }
  if(!far){
    for(let i=-3;i<=3;i++)box(.244*i,2.37,.994,.035,.318,.04,gap,'iron')
    for(let i=0;i<7;i++)box(0,1.804+.044*i,.837,1.79,.011,.016,frame,'steel')
    box(-.321,1.985,-.405,.245,.178,.218,frame,'steel')
    for(const x of [-.346,-.296])box(x,1.636,-.405,.013,.556,.013,metal,'iron')
    box(-.321,1.351,-.405,.112,.118,.074,signal,'steel')
    // Stacked returnable bins on a pallet at the back of the service lane.
    box(-.123,.377,-.873,1.396,.034,.49,0x927756,'steel')
    for(const x of [-.575,-.123,.329])for(const y of [.57,.934]){
      box(x,y,-.873,.434,.355,.453,0x879069,'steel')
      for(const dx of [-.141,.141])box(x+dx,y,-.642,.035,.356,.025,frame,'iron')
      box(x,y+.048,-.634,.121,.053,.02,0xd7d0ac,'steel')
    }
  }

  stage(2)
  if(future){
    const shell=[[-1.28,2.7],[-.847,3.14],[-.656,3.222],[.656,3.222],[.847,3.14],[1.28,2.7]]
    plate(shell,-.142,2.429,gap)
    for(const z of [-.936,-.141,.654]){
      for(const s of sides){
        const panel=[[.226,3.181],[.226,3.296],[.703,3.296],[.905,3.207],[1.347,2.764],[1.347,2.693],[1.215,2.693],[.819,3.085],[.668,3.171]]
        plate(panel.map(([x,y])=>[x*s,y]),z,.737,skin)
        if(!far){
          edge(s*.96,3.162,s*1.203,2.917,z,.039,.395,frame,'iron')
          for(let i=0;i<5;i++){
            const t=i*.044
            edge(s*(.966+t),3.181-t,s*(.989+t),3.158-t,z,.021,.345,gap,'steel')
          }
        }
      }
    }
    box(0,3.25,.297,.396,.103,1.445,frame,'steel')
    if(!far)for(let i=0;i<12;i++)
      box(0,3.31,-.302+i*.109,.313,.031,.072,metal,'steel')
    for(const s of sides){
      edge(.762*s,3.112,1.115*s,2.755,1.083,.038,.033,light,'glow')
      box(.344*s,2.913,1.084,.634,.19,.037,0x688c99,'glass')
    }
  }else{
    // One shallow cylindrical vault with raised, weatherproof transverse seams.
    const curve=Array.from({length:13},(_,i)=>{
      const x=(i-6)*.215
      return [x,3.163-.276*x*x]
    })
    plate(curve,-.141,2.458,skin)
    const ribs=far?[-1.319,1.061]:Array.from({length:11},(_,i)=>-1.319+i*.238)
    for(const z of ribs){
      const strip=curve.concat(curve.slice().reverse().map(([x,y])=>[x,y+(z>.99?.051:.029)]))
      plate(strip,z,.038,frame)
    }
    for(const s of sides){
      box(s*1.273,2.697,-.144,.083,.086,2.459,frame,'steel')
      box(s*.679,3.056,.158,.401,.038,1.431,0x6a8390,'glass',-s*.36)
      if(!far)for(let i=0;i<7;i++)
        box(s*.679,3.084,-.556+i*.238,.429,.027,.037,metal,'steel',-s*.36)
    }
    box(0,2.907,1.108,.446,.223,.053,frame,'iron')
    if(!far)for(let i=0;i<5;i++)box(0,2.831+.037*i,1.143,.39,.018,.032,metal,'steel')
  }
  const h=future?3.408:3.294
  box(0,h,-.932,1.19,.25,.535,frame,'steel')
  for(const s of sides){
    const x=s*.29
    shaft([x,h+.122,-.932],[x,h+.185,-.932],.224,metal,'steel',far?8:18)
    shaft([x,h+.184,-.932],[x,h+.191,-.932],.189,gap,'iron',far?8:18)
    box(x,h+.198,-.932,.385,.016,.016,metal,'iron')
    if(!far){
      for(let i=-3;i<=3;i++){
        if(i===0)continue
        const dz=i*.047
        box(x,h+.198,-.932+dz,2*Math.sqrt(.036-dz*dz),.016,.016,metal,'iron')
      }
      for(let i=0;i<4;i++)box(x,h-.065+.047*i,-.651,.49,.019,.036,metal,'steel')
    }
  }
}
