import * as T from 'three'

// Both saddle and draught horses face +Z. The leg pivots sit at z = ±.535.
export function horseBody(root,team,coat,dark,{finish,mesh,loft,cord}){
  const leather=finish('leather',0x432819),brass=0xb48b47,black=0x1d1714
  function part(shape,fine=false){
    if(fine)shape.userData.fine=true
    root.add(shape)
    return shape
  }
  function dot(x,y,z,r,color,metal=0){
    const bead=mesh(new T.SphereGeometry(r,8,6),color,.42,metal)
    bead.position.set(x,y,z)
    return part(bead,true)
  }
  function line(points,r,color=leather,fine=true){
    return part(cord(points,r,color),fine)
  }
  function trim(points,r,color=leather){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    return part(mesh(new T.TubeGeometry(curve,Math.max(3,points.length),r,4),color),true)
  }
  // Sculpted barrel from rounded croup through tucked flank and deep girth
  // to raised withers and muscular breast.
  const barrel=part(loft([
    [-.88,0,0,-1.19],[-.86,.07,.1,-1.19],[-.79,.24,.26,-1.18],[-.63,.345,.375,-1.16],
    [-.46,.355,.37,-1.14],[-.26,.305,.32,-1.105],[-.07,.34,.36,-1.08],
    [.18,.36,.39,-1.095],[.38,.34,.415,-1.13],[.57,.315,.39,-1.145],
    [.73,.235,.315,-1.155],[.82,.105,.175,-1.17],[.85,0,0,-1.18]
  ],coat))
  barrel.rotation.x=Math.PI/2
  // Arched neck rising from withers to poll with a defined throatlatch hollow.
  part(loft([
    [1.06,.235,.25,.56],[1.25,.28,.31,.525],[1.42,.23,.295,.52],
    [1.58,.182,.252,.555],[1.74,.148,.208,.64],[1.88,.118,.152,.735],[1.96,.078,.082,.785]
  ],coat))
  // Sculpted head: wide jowl/cheekbone tapering into a lean nasal bridge.
  part(loft([
    [1.46,.08,.075,1.155],[1.54,.1,.132,1.125],[1.64,.118,.182,1.035],
    [1.73,.16,.228,.945],[1.84,.162,.206,.89],[1.94,.12,.148,.84],
    [2.01,.068,.072,.815]
  ],coat))
  // Tapered muzzle with softer chin and dark nose.
  part(loft([
    [1.405,0,0,1.152],[1.415,.058,.06,1.154],[1.465,.104,.115,1.168],
    [1.525,.114,.122,1.162],[1.575,.088,.098,1.15],[1.59,0,0,1.148]
  ],dark))
  // Arched crest mane with layered volume and a forelock between the ears.
  part(loft([
    [1.38,0,0,.205],[1.4,.048,.056,.21],[1.53,.086,.092,.222],[1.68,.076,.096,.315],
    [1.83,.06,.102,.482],[1.96,.048,.126,.682],[2.02,.034,.062,.802],[2.045,0,0,.81]
  ],black))
  trim([[0,2.01,.81],[0,1.98,.895],[0,1.90,.965],[0,1.81,1.005]],.024,black)
  // Full docked tail flowing naturally away from the hindquarters.
  part(loft([
    [.32,0,0,-1.045],[.48,.074,.062,-1.005],[.71,.092,.088,-1.035],
    [1.04,.078,.082,-1.00],[1.27,.062,.075,-.935],[1.39,.048,.074,-.818]
  ],black))

  // A cloth following the barrel instead of a flat plate across the spine.
  const vertices=[],faces=[],uv=[]
  for(let i=0;i<=16;i++){
    const angle=(i-8)*.206
    for(const z of [-.395,.22])vertices.push(.367*Math.sin(angle),1.10+.395*Math.cos(angle),z)
    uv.push(i/16,0,i/16,1)
    const j=i*2
    if(i)faces.push(j-2,j-1,j,j,j-1,j+1)
  }
  const cloth=new T.BufferGeometry()
  cloth.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  cloth.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  cloth.setIndex(faces)
  cloth.computeVertexNormals()
  part(mesh(cloth,team))
  for(const z of [-.395,.22]){
    const trim=[]
    for(let i=-4;i<=4;i++)trim.push([.369*Math.sin(i*.412),1.10+.398*Math.cos(i*.412),z])
    line(trim,.012,brass)
  }
  // Contoured leather saddle with raised pommel and cantle.
  part(loft([[1.413,.265,.255,-.076],[1.494,.225,.28,-.076],[1.53,.188,.215,-.073],[1.535,0,0,-.073]],leather))
  trim([[-.17,1.495,-.305],[0,1.565,-.33],[.17,1.495,-.305]],.026,leather)
  trim([[-.15,1.495,.155],[0,1.55,.185],[.15,1.495,.155]],.024,leather)
  for(const s of [-1,1]){
    // Pointed, cupped equine ears angled slightly forward.
    part(loft([[1.908,.042,.052,.782,.092*s],[2.0,.056,.042,.798,.11*s],
      [2.09,.036,.028,.824,.132*s],[2.165,0,0,.868,.134*s]],coat))
    // Sculpted brow ridge and recessed dark eye instead of a bare pin.
    trim([[.122*s,1.872,.938],[.152*s,1.858,.975],[.14*s,1.832,1.008]],.016,coat)
    dot(.142*s,1.825,.976,.024,black)
    // Sculpted nostril flare and dark interior.
    trim([[.076*s,1.565,1.195],[.102*s,1.538,1.212],[.086*s,1.508,1.216]],.015,dark)
    dot(.088*s,1.534,1.216,.021,black)
    // Bit ring, cheekpiece, throatlatch and reins.
    dot(.122*s,1.502,1.136,.026,brass,.58)
    line([[.103*s,1.974,.771],[.168*s,1.857,.866],[.158*s,1.738,1.02],[.122*s,1.502,1.136]],.015)
    trim([[.108*s,1.938,.775],[.142*s,1.79,.782],[.08*s,1.67,.792],[0,1.645,.798]],.012)
    line([[.122*s,1.502,1.136],[.284*s,1.309,.72],[.283*s,1.347,.455],[.192*s,1.535,.15]],.012,leather,false)
    line([[.371*s,1.07,-.39],[.371*s,1.066,-.09],[.371*s,1.07,.224]],.012,brass)
    // Girth strap and stirrup leather with brass iron.
    line([[.19*s,1.446,.28],[.365*s,1.14,.28],[.289*s,.853,.28],[0,.712,.28]],.033,leather,false)
    dot(.364*s,1.117,.282,.034,brass,.62)
    trim([[.25*s,1.43,-.04],[.375*s,1.14,-.03],[.365*s,.88,-.02]],.014,leather)
    trim([[.365*s,.88,-.02],[.372*s,.81,-.062],[.372*s,.778,-.02],[.372*s,.81,.022],[.365*s,.88,-.02]],.01,brass)
    // Layered crest mane locks.
    for(let i=0;i<4;i++){
      const y=1.5+i*.092,z=.235+i*.086
      trim([[.028*s,y+.064,z],[.118*s,y,z+.052],[.162*s,y-.084,z+.092]],.015,black)
    }
    // Layered tail strands.
    trim([[.024*s,1.36,-.85],[.076*s,1.06,-.995],[.095*s,.70,-1.068],[.07*s,.42,-1.032]],.015,dark)
    trim([[.018*s,1.31,-.89],[.046*s,.94,-1.035],[.054*s,.58,-1.062],[.038*s,.35,-1.018]],.013,black)
  }
  line([[-.118,1.573,1.106],[-.082,1.598,1.224],[0,1.608,1.262],[.082,1.598,1.224],[.118,1.573,1.106]],.019)
  line([[-.156,1.87,.904],[0,1.902,1.052],[.156,1.87,.904]],.015,brass)
}
