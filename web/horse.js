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
  // Sections from croup to breast, with a tucked flank and raised withers.
  const barrel=part(loft([
    [-.87,0,0,-1.19],[-.86,.05,.08,-1.19],[-.8,.22,.24,-1.18],[-.64,.32,.35,-1.15],
    [-.47,.34,.36,-1.13],[-.27,.31,.33,-1.11],[-.08,.345,.36,-1.08],
    [.19,.36,.38,-1.09],[.39,.33,.4,-1.12],[.57,.30,.38,-1.13],
    [.73,.22,.30,-1.15],[.81,.09,.16,-1.17],[.83,0,0,-1.18]
  ],coat))
  barrel.rotation.x=Math.PI/2
  part(loft([
    [1.08,.22,.23,.55],[1.28,.275,.305,.51],[1.45,.229,.299,.525],
    [1.58,.18,.26,.56],[1.74,.147,.215,.64],[1.87,.123,.16,.733],[1.95,.08,.08,.78]
  ],coat))
  part(loft([
    [1.47,.09,.085,1.14],[1.56,.116,.15,1.108],[1.66,.127,.20,1.014],
    [1.74,.165,.237,.94],[1.85,.16,.201,.891],[1.95,.118,.145,.84],[2.0,.07,.07,.817]
  ],coat))
  part(loft([
    [1.41,0,0,1.143],[1.42,.06,.062,1.143],[1.46,.11,.122,1.154],[1.53,.125,.129,1.149],[1.58,.096,.105,1.144],[1.59,0,0,1.144]
  ],dark))
  part(loft([
    [1.39,0,0,.21],[1.4,.046,.054,.21],[1.52,.083,.086,.222],[1.67,.074,.091,.314],
    [1.82,.058,.098,.478],[1.95,.045,.123,.679],[2.012,.025,.048,.8],[2.033,0,0,.8]
  ],black))
  part(loft([
    [.34,0,0,-1.037],[.49,.067,.053,-.99],[.71,.086,.079,-1.015],
    [1.05,.072,.077,-.98],[1.28,.058,.071,-.919],[1.395,.044,.075,-.804]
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
  part(loft([[1.413,.265,.255,-.076],[1.494,.223,.275,-.076],[1.527,.184,.21,-.073],[1.53,0,0,-.073]],leather))
  for(const s of [-1,1]){
    part(loft([[1.907,.046,.056,.78,.092*s],[2,.06,.044,.794,.11*s],
      [2.089,.04,.031,.818,.135*s],[2.156,0,0,.859,.137*s]],coat))
    dot(.15*s,1.823,.972,.026,black)
    dot(.095*s,1.532,1.22,.024,black)
    dot(.127*s,1.501,1.13,.027,brass,.58)
    line([[.103*s,1.974,.771],[.17*s,1.857,.863],[.165*s,1.738,1.017],[.127*s,1.501,1.13]],.016)
    line([[.127*s,1.501,1.13],[.284*s,1.309,.72],[.283*s,1.347,.455],[.192*s,1.535,.15]],.012,leather,false)
    line([[.371*s,1.07,-.39],[.371*s,1.066,-.09],[.371*s,1.07,.224]],.012,brass)
    line([[.19*s,1.446,.28],[.365*s,1.14,.28],[.289*s,.853,.28],[0,.712,.28]],.033,leather,false)
    dot(.364*s,1.117,.282,.034,brass,.62)
    for(let i=0;i<4;i++){
      const y=1.5+i*.092,z=.235+i*.086
      line([[.03*s,y+.062,z],[.122*s,y,z+.055],[.166*s,y-.082,z+.094]],.016,black)
    }
    line([[.024*s,1.36,-.84],[.073*s,1.07,-.977],[.092*s,.71,-1.048],[.068*s,.437,-1.016]],.014,dark)
  }
  line([[-.125,1.573,1.096],[-.086,1.597,1.219],[0,1.607,1.259],[.086,1.597,1.219],[.125,1.573,1.096]],.02)
  line([[-.16,1.87,.899],[0,1.901,1.052],[.16,1.87,.899]],.015,brass)
}
