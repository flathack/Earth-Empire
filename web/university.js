import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'
import {epochStyle} from './epoch-style.js'

const {PI,sin,cos}=Math
const banners=new Map(),templates=new Map()
const styles=[
  {limestone:0xe6d6b3,shadow:0xab987b,oak:0x774529,bronze:0xd49d54,door:0x2d2017,dark:0x211810,inner:0x70624c,brick:0xd7c097,gable:0xc0a37b,roofA:0xb85c36,roofB:0xd07b4a,roofC:0xc66a40,trim:0x725441,solar:0x263d4c},
  {limestone:0xd3ccb8,shadow:0x9b9484,oak:0x5d402c,bronze:0x8a7448,door:0x2a1d15,dark:0x1c1611,inner:0x5c5347,brick:0xb9ab8c,gable:0xa79d85,roofA:0x3f464c,roofB:0x586168,roofC:0x4d565d,trim:0x4a4340,solar:0x263d4c},
  {limestone:0xb0654b,shadow:0x8a4d3a,oak:0x4e382b,bronze:0x4c5559,door:0x2a1e18,dark:0x1b1714,inner:0x6a4a3c,brick:0xd2b89a,gable:0x975843,roofA:0x4f5c60,roofB:0x6c7b7e,roofC:0x5e6c70,trim:0x5c4b40,solar:0x263d4c},
  {limestone:0xd6dbd8,shadow:0x98a2a2,oak:0x666a69,bronze:0x88959b,door:0x27333a,dark:0x1c2428,inner:0x7f8b8c,brick:0xc7cfcd,gable:0xb9c1bf,roofA:0x4f7f90,roofB:0x72a4b4,roofC:0x5f8f9f,trim:0x6d7878,solar:0x1f394b},
]

// A small teaching hall with a four-column portico, terracotta pan and cover
// tiles and an astronomical dial in each gable. Dimensions are in map units.
function academy(style=0){
  const palette=styles[style]
  const {limestone,shadow,oak,bronze,door,dark,inner,brick,gable,roofA,roofB,roofC,trim,solar}=palette
  const root=new T.Group()
  const batches=new Map()
  let seed=3733
  const variation=()=>.86+.25*((seed=seed*16807%2147483647)/2147483647)
  const metal=new T.MeshStandardMaterial({roughness:.43,metalness:.58,vertexColors:true})
  const materials={stone:finish('clay'),oak:finish('wood'),bronze:metal,cloth:finish('wood')}
  // Keep the tiled eaves inside the 2 m circle. Stairs use world metres.
  const plan=.77,rise=2*.263
  root.userData.roofBase=2.7+rise
  let phase=0
  function add(shape,x,y,z,tint,kind='stone',scale=plan){
    shape.scale(scale,1,scale)
    x*=scale
    z*=scale
    if(phase===2)y+=rise
    const {position,uv,normal}=shape.attributes,c=new T.Color(tint).multiplyScalar(variation())
    const color=new Float32Array(position.count*3)
    for(let i=0;i<position.count;i++){
      const u=position.getX(i)+x,v=position.getY(i)+y,w=position.getZ(i)+z
      // Stone in the plinth and the interior never gets the full skylight.
      const light=(.56+.44*T.MathUtils.smoothstep(v,0,.54))*(.8+.2*normal.getY(i))
      color.set([c.r*light,c.g*light,c.b*light],i*3)
      if(Math.abs(normal.getY(i))>.7)uv.setXY(i,u,w)
      else uv.setXY(i,Math.abs(normal.getX(i))>.7?w:u,v)
    }
    shape.setAttribute('color',new T.BufferAttribute(color,3))
    shape.translate(x,y,z)
    const key=phase+':'+kind
    if(!batches.has(key))batches.set(key,[])
    batches.get(key).push(shape.index?shape.toNonIndexed():shape)
  }
  function block(x,y,z,w,h,d,tint,kind,angle=0){
    add(new T.BoxGeometry(w,h,d).rotateZ(angle),x,y,z,tint,kind)
  }
  function column(x,z){
    block(x,.405,z,.385,.09,.385,shadow)
    for(const [y,bottom,top,h] of [[.49,.182,.159,.08],[.554,.162,.13,.048],
      [2.28+rise,.116,.14,.08],[2.35+rise,.14,.197,.06]]){
      add(new T.CylinderGeometry(top,bottom,h,20),x,y,z,limestone)
    }
    // Slight entasis and narrow channels cut into each shaft.
    const shaft=new T.CylinderGeometry(.113,.14,1.67+rise,48,5,true)
    const p=shaft.attributes.position
    for(let i=0;i<p.count;i++){
      const t=p.getY(i)/(1.67+rise)+.5
      const k=(.95+.05*cos(i%49*PI/2))*(1+.045*sin(t*PI))
      p.setXYZ(i,p.getX(i)*k,p.getY(i),p.getZ(i)*k)
    }
    shaft.computeVertexNormals()
    add(shaft,x,1.41+rise/2,z,limestone)
    block(x,2.426+rise,z,.41,.095,.41,limestone)
  }

  block(0,.096,-.17,3.54,.432,2.99,shadow)
  // Taper the approach towards the outer edge. Solid risers reach the ground.
  for(const [i,width] of [1.24,2.28,2.86].entries()){
    const height=.12*(i+1)
    for(let j=0;j<5;j++)add(new T.BoxGeometry(width/5-.004,height,.283),
      (j-2)*width/5,height/2,1.74-i*.28,limestone,'stone',1)
  }
  for(let i=0;i<6;i++)for(let j=0;j<5;j++){
    block((i-2.5)*.59,.334,-.15+(j-2)*.598,.585,.052,.593,limestone)
  }
  phase=1
  for(const x of [-1.46,-.84,.84,1.46])column(x,1.08)
  // Recessed lintel and deeply set double doors seen between the columns.
  block(0,1.38+rise/2,-1.47,3.07,2.08+rise,.18,shadow)
  for(let row=0;row<10;row++){
    const n=row%2===0?5:6
    for(let i=0;i<n;i++)block(3.21*((i+.5)/n-.5),.49+row*.263,-1.583,
      3.21/n-.008,.255,.054,limestone)
  }
  block(0,.5,-1.605,3.285,.232,.102,shadow)
  for(const x of [-1.34,-.67,0,.67,1.34]){
    block(x,2.1,-1.619,.397,.87,.028,door,'oak')
    for(let j=-1;j<=1;j++)block(x+j*.097,2.1,-1.644,.027,.874,.045,oak,'oak')
    for(const y of [1.64,2.56])block(x,y,-1.647,.47,.074,.115,limestone)
  }
  block(0,2.2+rise,-.54,2.76,.49,1.85,shadow)
  block(0,1.155+rise/2,-.12,1.47,1.6+rise,.11,dark)
  for(const side of [-1,1]){
    block(side*1.46,1.41+rise/2,-.59,.18,2.1+rise,1.89,inner)
    block(side*1.097,1.41+rise/2,.2,.788,2.1+rise,.2,shadow)
    for(let j=0;j<10;j++){
      const y=.49+j*.263
      for(let i=0;i<3;i++){
        const end=(i+1)/3
        const start=i/3
        const pinch=j%2===0&&i!==2?.125:0
        const prev=j%2===0&&i!==0?.125:0
        const left=start*1.94+prev,right=end*1.94+pinch
        add(new T.BoxGeometry(.09,.255,right-left-.008),
          side*1.562,y,(left+right)*.5-1.565,limestone)
      }
      block(side*1.163,y,.325,.886,.255,.093,brick)
    }
    block(side*1.56,.5,-.606,.17,.232,2.02,shadow)
    for(const z of [-1.27,-.59,.09]){
      block(side*1.606,2.1,z,.035,.87,.437,door,'oak')
      for(let j=-1;j<=1;j++)block(side*1.644,2.1,z+j*.107,.045,.874,.024,oak,'oak')
      for(const y of [1.64,2.56])block(side*1.642,y,z,.135,.074,.54,limestone)
    }
    block(side*.702,1.165+rise/2,.338,.118,1.61+rise,.12,oak,'oak')
    for(let i=0;i<5;i++)block(side*(.064+i*.128),1.155+rise/2,.109,.124,1.59+rise,.074,oak,'oak')
    for(const y of [.72,2.08]){
      block(side*.323,y,.153,.61,.046,.017,bronze,'bronze')
      for(let i=0;i<3;i++)add(new T.SphereGeometry(.02,6,4),side*(.08+i*.235),y,.163,bronze,'bronze')
    }
    block(side*1.15,2.32+rise,1.086,.33,.044,.044,bronze,'bronze')
    block(side*1.15,2.03+rise,1.086,.25,.778,.024,0xffffff,'cloth')
    for(const y of [1.71,2.32])block(side*1.15,y+rise,1.106,.26,.025,.018,bronze,'bronze')
  }
  block(0,2.023+rise,.323,1.594,.15,.247,oak,'oak')
  block(0,2.514+rise,-.137,3.42,.13,2.94,limestone)
  block(0,2.645+rise,-.137,3.37,.135,2.91,trim)
  for(const side of [-1,1]){
    for(let j=-9;j<=9;j++)block(.176*j,2.65+rise,-.137+side*1.465,.08,.113,.077,limestone)
    for(let j=-8;j<=8;j++)block(side*1.69,2.65+rise,-.137+.17*j,.077,.113,.075,limestone)
  }

  phase=2
  if(style===3){
    // Modern flat roof with parapet, solar array, skylight and antenna.
    block(0,2.85,-.137,3.64,.16,3.08,limestone)
    for(const side of [-1,1]){
      block(side*1.76,2.99,-.137,.12,.2,3.08,shadow)
      block(0,2.99,-.137+side*1.49,3.64,.2,.12,shadow)
    }
    add(new T.BoxGeometry(1.2,.05,.66).rotateX(-.22),-.55,3.1,.45,solar,'bronze')
    for(const dx of [-.4,0,.4])
      add(new T.BoxGeometry(.036,.026,.69).rotateX(-.22),-.55+dx,3.137,.45,bronze,'bronze')
    block(.85,3.08,.45,.55,.3,.62,shadow)
    block(.85,3.245,.45,.44,.025,.5,dark)
    add(new T.BoxGeometry(.9,.07,.42),.75,3.01,-.7,roofB,'stone')
    add(new T.CylinderGeometry(.02,.028,1.15,8),1.02,3.52,-1.02,bronze,'bronze')
    for(const y of [3.72,3.97])block(1.02,y,-1.02,.42,.034,.034,bronze,'bronze')
    add(new T.SphereGeometry(.055,10,7),1.02,4.12,-1.02,bronze,'bronze')
  }else{
    block(0,2.75,-.137,3.585,.1,3.06,limestone)
    // Gable walls, fascia, cast-bronze dial and the two tiled slopes.
    const gableShape=new T.Shape()
    gableShape.moveTo(-1.75,0);gableShape.lineTo(1.75,0);gableShape.lineTo(0,.631);gableShape.closePath()
    const slope=Math.atan(.36)
    add(new T.ExtrudeGeometry(gableShape,{depth:2.96,bevelEnabled:false}),0,2.796,-1.617,gable)
    for(const side of [-1,1]){
      const face=-.137+side*1.512
      add(new T.TorusGeometry(.164,.019,6,28),0,3.019,face,bronze,'bronze')
      for(let i=0;i<8;i++){
        const a=i*PI/4
        block(.084*cos(a),3.019+.084*sin(a),face,.157,.019,.018,bronze,'bronze',a)
      }
      for(const s of [-1,1])block(s*.88,3.12,face,1.89,.089,.092,limestone,undefined,-s*slope)
      for(let row=0;row<8;row++){
        const offset=side*(row+.5)*.229
        const height=3.488-Math.abs(offset)*.36
        for(let tile=0;tile<13;tile++){
          const z=-1.613+tile*.246
          block(offset,height,z,.259,.055,.244,roofA,undefined,-side*slope)
        }
        for(let i=0;i<=13;i++){
          const cover=new T.CylinderGeometry(.047,.054,.262,7,1,true,PI/2,PI)
          cover.rotateX(PI/2).rotateY(PI/2).rotateZ(-side*slope)
          add(cover,offset,height+.024,-1.736+i*.246,roofB)
        }
      }
    }
    for(let i=0;i<11;i++){
      const cap=new T.CylinderGeometry(.077,.086,.307,10,1,true,PI/2,PI).rotateX(PI/2)
      add(cap,0,3.505,-1.618+i*.297,roofC)
    }
    if(style===1){
      // Medieval central tower and slate spire over the ridge.
      block(0,3.35,-.95,.72,1.8,.72,limestone)
      for(const side of [-1,1]){
        block(side*.371,3.58,-.95,.03,.46,.34,dark)
        block(0,3.58,-.95+side*.371,.34,.46,.03,dark)
      }
      block(0,4.28,-.95,.84,.12,.84,limestone)
      add(new T.CylinderGeometry(.018,.55,.95,4).rotateY(PI/4),0,4.815,-.95,roofA,'stone')
      add(new T.SphereGeometry(.055,10,7),0,5.33,-.95,bronze,'bronze')
      for(const side of [-1,1]){
        for(const z of [-1.05,-.2,.65]){
          block(side*1.7,1.74-rise/2,z,.16,2.95+rise,.2,shadow)
          block(side*1.7,3.26,z,.21,.16,.25,limestone)
        }
      }
    }else if(style===2){
      // Industrial brick stacks and iron roof vents.
      for(const side of [-1,1]){
        block(side*1.22,3.2,-1.05,.38,2.1,.38,shadow)
        for(const y of [2.7,3.35,4.12])block(side*1.22,y,-1.05,.43,.06,.43,bronze,'bronze')
        block(side*1.22,4.31,-1.05,.46,.12,.46,bronze,'bronze')
        block(side*1.22,4.4,-1.05,.3,.07,.3,dark)
      }
      for(const z of [-.85,.85]){
        block(0,3.58,z,.36,.24,.46,bronze,'bronze')
        block(0,3.72,z,.42,.055,.52,dark)
      }
    }
  }

  for(const [key,parts] of batches){
    const [stage,kind]=key.split(':')
    const mesh=new T.Mesh(mergeGeometries(parts),materials[kind])
    mesh.name=kind
    mesh.userData.phase=Number(stage)
    mesh.castShadow=mesh.receiveShadow=true
    root.add(mesh)
  }
  return root
}

export function universityModel(team,epoch=3){
  const style=epochStyle(epoch)
  if(!templates.has(style))templates.set(style,academy(style))
  if(!banners.has(team)){
    const cloth=finish('wood').clone()
    cloth.color.set(team)
    banners.set(team,cloth)
  }
  const building=templates.get(style).clone()
  building.getObjectByName('cloth').material=banners.get(team)
  return building
}
