import * as T from 'three'

// Renaissance gun foundry. The hot work stays in a masonry wing, separate
// from the timber casting hall and the travelling hoist over its apron.
export function foundry({box,shaft,place,stage,far}){
  const ashlar=0x938577,brick=0xb15b3b,soot=0x3a3028,oak=0x64422f,wood=0x96673b
  const lime=0xe1c79d,bronze=0xc18a46,rope=0xd6ac6f,iron=0x464344
  const {PI,cos,sin}=Math
  const sides=[-1,1]
  stage(0)
  box(.34,.114,-.286,1.98,.45,1.99,ashlar,'clay')
  box(-1.07,.116,-.032,.915,.45,1.73,ashlar,'clay')
  box(.04,.087,1.05,2.58,.36,.78,ashlar,'clay')
  if(!far){
    for(let i=0;i<6;i++)box(-1.035+i*.43,.31,1.055,.42,.092,.765,0xb4a393,'clay')
    for(let i=0;i<5;i++)box(-.75+i*.38,.092,1.565,.374,.19,.276,ashlar,'clay')
  }
  stage(1)
  // Corbelled furnace hood, brick surround and firebox.
  const fx=-.985
  box(fx,1.023,-.075,.99,1.37,1.28,brick,'clay')
  box(fx,.594,.6,1.037,.497,.26,soot,'clay')
  const taper=(bottom,top,h,y,tint)=>place(
    new T.CylinderGeometry(top/Math.SQRT2,bottom/Math.SQRT2,h,4).rotateY(PI/4),
    fx,y,-.066,tint,'clay')
  taper(1.02,.52,.67,2.045,0x985139)
  box(fx,1.703,-.066,1.067,.106,1.307,ashlar,'clay')
  box(fx,2.542,-.066,.52,.324,.52,brick,'clay')
  box(fx,2.38,-.066,.582,.084,.582,soot,'clay')
  box(fx,1.127,.581,.67,.67,.05,soot,'clay')
  box(fx,1.016,.613,.553,.385,.026,0xff721d,'glow')
  shaft([fx,1.201,.61],[fx,1.201,.626],.277,0xff721d,'glow',far?7:14)
  for(const s of sides)box(fx+s*.37,1.03,.633,.175,.458,.177,ashlar,'clay')
  for(let i=-4;i<=4;i++){
    const angle=i*PI/9
    box(fx+.367*sin(angle),1.205+.367*cos(angle),.633,.13,.18,.18,
      i===0?lime:ashlar,'clay',-angle)
  }
  if(!far){
    for(let i=-3;i<=3;i++)
      box(fx+i*.083,1.035,.681,.021,.41,.035,soot,'iron')
    box(fx,.886,.632,.502,.121,.016,0xffdd72,'glow')
    box(fx,1.181,.689,.609,.043,.039,iron,'iron')
    box(fx,.811,.701,.905,.074,.248,ashlar,'clay')
    for(const s of sides)for(let i=0;i<7;i++){
      const count=3+i%2
      for(let j=0;j<count;j++)
        box(fx+s*.496,.459+i*.18,-.715+(j+.5)*1.28/count,.023,.163,1.28/count-.015,brick,'clay')
    }
    // A timber shot bin on the apron.
    box(-.885,.43,1.089,.68,.143,.455,wood)
    for(const s of sides){
      box(-.885+s*.319,.542,1.089,.043,.21,.458,oak)
      box(-.885,.533,1.089+s*.204,.641,.188,.053,wood)
    }
    for(let i=-1;i<=1;i++)for(const z of [.994,1.182])
      place(new T.IcosahedronGeometry(.095,0),-.885+i*.189,.59,z,iron,'iron')
    for(const s of sides)
      place(new T.IcosahedronGeometry(.095,0),-.885+s*.095,.728,1.089,iron,'iron')
  }

  // Oak bents with a lime infill, a raised sill and a pair of angle braces.
  const cx=.367
  box(cx,1.498,-1.105,1.74,2.315,.138,lime,'clay')
  for(const s of sides){
    const x=cx+s*.843
    box(x,1.487,-.27,.116,2.29,1.748,lime,'clay')
    box(x,.62,-.264,.177,.567,1.82,ashlar,'clay')
    for(const z of [-1.12,.571])box(x,1.542,z,.169,2.404,.166,oak)
    for(const y of [.91,2.598])box(x,y,-.275,.171,.136,1.883,oak)
    box(cx+s*.605,2.241,.574,.684,.111,.145,oak,'wood',-s*PI/4)
    if(!far){
      for(const z of [-.707,.121]){
        box(x+s*.064,1.738,z,.045,1.071,.568,0x463828,'clay')
        for(let i=-2;i<=2;i++)
          box(x+s*.093,1.74,z+i*.119,.047,1.104,.059,oak)
        for(const y of [1.181,2.304])box(x+s*.095,y,z,.11,.08,.718,wood)
      }
      box(x,1.745,-.271,.161,1.705,.124,oak)
      box(x,.55,.571,.214,.424,.208,ashlar,'clay')
      for(const y of [1.016,2.286])box(x,y,.571,.19,.076,.187,iron,'iron')
    }
  }
  box(cx,2.579,.561,1.881,.218,.193,oak)
  box(1.205,1.819,.682,.341,.767,.028,0xffffff,'cloth')
  if(!far){
    box(1.205,2.214,.689,.421,.047,.061,bronze,'iron')
    box(1.205,1.485,.704,.345,.033,.021,bronze,'iron')
    for(let i=0;i<3;i++){
      box(.81,.539+i*.364,-.657,.511,.354,.572,wood)
      for(const dx of [-.191,.191])box(.81+dx,.539+i*.364,-.657,.041,.37,.584,iron,'iron')
    }
  }

  // The barrel hangs from a double sling. Revolve its profile including
  // the stepped mouldings and a recessed bore for the forward right view.
  box(cx,2.505,.235,.18,.217,2.845,wood)
  shaft([cx,2.047,.564],[cx,2.444,1.039],.064,oak,'wood',6)
  shaft([cx,2.45,1.359],[cx,1.554,1.359],.025,rope,'wood',5)
  for(const s of sides){
    shaft([cx,1.554,1.359],[cx+s*.438,1.032,1.359],.024,rope,'wood',5)
    box(cx+s*.438,.907,1.359,.073,.306,.331,oak)
    if(!far){
      shaft([cx+s*.129,2.43,1.277],[cx+s*.129,2.43,1.472],.043,iron,'iron',6)
      shaft([cx+s*.055,2.473,1.359],[cx+s*.055,1.557,1.359],.013,rope,'wood',5)
      box(cx+s*.114,2.513,1.359,.042,.298,.36,iron,'iron')
    }
  }
  if(!far)for(const y of [1.554,2.451])
    shaft([cx-.087,y,1.359],[cx+.087,y,1.359],.109,bronze,'iron')
  const profile=far?[[0,-.8],[.187,-.685],[.123,.54],[.159,.73],[.077,.73],[.077,.53]]:
    [[0,-.82],[.052,-.79],[.052,-.733],[.18,-.694],[.192,-.655],[.167,-.627],
     [.157,-.258],[.173,-.243],[.173,-.204],[.153,-.193],[.124,.513],
     [.157,.646],[.158,.684],[.171,.702],[.166,.741],[.078,.741],[.078,.491]]
  place(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),far?8:16).rotateZ(-PI/2),
    cx,.907,1.359,bronze,'iron')
  if(!far){
    shaft([cx,.907,1.148],[cx,.907,1.571],.063,bronze,'iron')
    shaft([cx+.49,.907,1.359],[cx+.507,.907,1.359],.078,soot,'iron')
  }

  stage(2)
  // The furnace stack projects above the tiled ridge. Leave a dark throat.
  taper(.52,.394,.898,3.149,brick)
  box(fx,3.61,-.066,.495,.14,.495,0x86462c,'clay')
  box(fx,3.712,-.066,.536,.091,.536,ashlar,'clay')
  box(fx,3.76,-.066,.356,.019,.356,0x231e1a,'clay')
  if(!far)for(let i=0;i<7;i++){
    const width=.534-i*.018
    box(fx,2.74+i*.126,-.066,width,.023,width,0x874c37,'clay')
  }
  const rise=.669,run=1.016,ridge=2.7+rise,slope=Math.atan2(rise,run)
  const tile=0x9e472c
  const gable=new T.Shape()
  gable.moveTo(-.926,0)
  gable.lineTo(0,rise-.055)
  gable.lineTo(.926,0)
  gable.closePath()
  for(const z of [-1.137,.572])
    place(new T.ExtrudeGeometry(gable,{depth:.054,bevelEnabled:false}),cx,2.691,z,lime,'clay')
  for(const s of sides){
    const rows=far?1:7
    for(let row=0;row<rows;row++){
      const t=(row+.5)/rows,count=far?1:9+row%2
      for(let j=0;j<count;j++)
        box(cx+s*t*run,ridge-t*rise,.773-(j+.5)*2.035/count,
          Math.hypot(run,rise)/rows+.03,.082,2.035/count-(far?0:.006),tile,'clay',-s*(slope-(far?0:.114)))
    }
    for(const z of [-1.216,.723])
      box(cx+s*.509,ridge-rise*.5-.087,z,Math.hypot(run,rise),.112,.082,oak,'wood',-s*slope)
    if(!far)box(cx+s*.26,2.897,.638,.64,.06,.062,oak,'wood',-s*.619)
  }
  box(cx,2.978,.651,.105,.589,.099,oak)
  const count=far?1:9
  for(let i=0;i<count;i++)
    shaft([cx,ridge,-1.26+i*2.035/count],[cx,ridge,-1.26+(i+1)*2.035/count],.084,tile,'clay',far?5:8)
}
