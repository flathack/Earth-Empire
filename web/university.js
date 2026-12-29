import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {finish} from './house.js'

const {PI,sin,cos}=Math
const limestone=0xe6d6b3,shadow=0xab987b,oak=0x774529,bronze=0xd49d54
const banners=new Map()
let template

// A small teaching hall with a four-column portico, terracotta pan and cover
// tiles and an astronomical dial in each gable. Dimensions are in map units.
function academy(){
  const root=new T.Group()
  const batches=new Map()
  let seed=3733
  const variation=()=>.86+.25*((seed=seed*16807%2147483647)/2147483647)
  const metal=new T.MeshStandardMaterial({roughness:.43,metalness:.58,vertexColors:true})
  const materials={stone:finish('clay'),oak:finish('wood'),bronze:metal,cloth:finish('wood')}
  let phase=0
  function add(shape,x,y,z,tint,kind='stone'){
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
      [2.28,.116,.14,.08],[2.35,.14,.197,.06]]){
      add(new T.CylinderGeometry(top,bottom,h,20),x,y,z,limestone)
    }
    // Slight entasis and narrow channels cut into each shaft.
    const shaft=new T.CylinderGeometry(.113,.14,1.67,48,5,true)
    const p=shaft.attributes.position
    for(let i=0;i<p.count;i++){
      const t=p.getY(i)/1.67+.5
      const k=(.95+.05*cos(i%49*PI/2))*(1+.045*sin(t*PI))
      p.setXYZ(i,p.getX(i)*k,p.getY(i),p.getZ(i)*k)
    }
    shaft.computeVertexNormals()
    add(shaft,x,1.41,z,limestone)
    block(x,2.426,z,.41,.095,.41,limestone)
  }

  block(0,.096,-.17,3.54,.432,2.99,shadow)
  for(let i=0;i<3;i++){
    const width=3.54-i*.13
    for(let j=0;j<5;j++)block((j-2)*width/5,.06+i*.12,1.84-i*.207,
      width/5-.004,.12,.215,limestone)
  }
  for(let i=0;i<6;i++)for(let j=0;j<5;j++){
    block((i-2.5)*.59,.334,-.15+(j-2)*.598,.585,.052,.593,limestone)
  }
  phase=1
  for(const x of [-1.4,-.52,.52,1.4])column(x,1.08)
  // Recessed lintel and deeply set double doors seen between the columns.
  block(0,1.38,-1.47,3.07,2.08,.18,shadow)
  for(let row=0;row<8;row++){
    const n=row%2===0?5:6
    for(let i=0;i<n;i++)block(3.21*((i+.5)/n-.5),.49+row*.263,-1.583,
      3.21/n-.008,.255,.054,limestone)
  }
  block(0,.5,-1.605,3.285,.232,.102,shadow)
  for(const x of [-1.34,-.67,0,.67,1.34]){
    block(x,1.94,-1.619,.397,.551,.028,0x2d2017,'oak')
    for(let j=-1;j<=1;j++)block(x+j*.097,1.94,-1.644,.027,.556,.045,oak,'oak')
    for(const y of [1.64,2.24])block(x,y,-1.647,.47,.074,.115,limestone)
  }
  block(0,2.2,-.54,2.76,.49,1.85,shadow)
  block(0,1.155,-.12,1.34,1.6,.11,0x211810)
  for(const side of [-1,1]){
    block(side*1.46,1.41,-.59,.18,2.1,1.89,0x70624c)
    block(side*.976,1.41,.2,1.03,2.1,.2,shadow)
    for(let j=0;j<8;j++){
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
      block(side*1.016,y,.325,1.18,.255,.093,0xd7c097)
    }
    block(side*1.56,.5,-.606,.17,.232,2.02,shadow)
    for(const z of [-1.27,-.59,.09]){
      block(side*1.606,1.94,z,.035,.555,.437,0x2d2017,'oak')
      for(let j=-1;j<=1;j++)block(side*1.644,1.94,z+j*.107,.045,.546,.024,oak,'oak')
      for(const y of [1.64,2.24])block(side*1.642,y,z,.135,.074,.54,limestone)
    }
    block(side*.462,1.165,.338,.118,1.61,.12,oak,'oak')
    for(let i=0;i<4;i++)block(side*(.051+i*.102),1.155,.109,.099,1.59,.074,oak,'oak')
    for(const y of [.64,1.6]){
      block(side*.218,y,.153,.391,.046,.017,bronze,'bronze')
      for(let i=0;i<3;i++)add(new T.SphereGeometry(.02,6,4),side*(.06+i*.145),y,.163,bronze,'bronze')
    }
    block(side*.818,2.32,1.086,.302,.044,.044,bronze,'bronze')
    block(side*.804,2.03,1.086,.199,.778,.024,0xffffff,'cloth')
    for(const y of [1.71,2.32])block(side*.804,y,1.106,.201,.025,.018,bronze,'bronze')
  }
  block(0,2.023,.323,1.166,.15,.247,oak,'oak')
  block(0,2.514,-.137,3.42,.13,2.94,limestone)
  block(0,2.645,-.137,3.37,.135,2.91,0x725441)
  for(const side of [-1,1]){
    for(let j=-9;j<=9;j++)block(.176*j,2.65,-.137+side*1.465,.08,.113,.077,limestone)
    for(let j=-8;j<=8;j++)block(side*1.69,2.65,-.137+.17*j,.077,.113,.075,limestone)
  }

  phase=2
  block(0,2.75,-.137,3.585,.1,3.06,limestone)
  // Gable walls, fascia, cast-bronze dial and the two tiled slopes.
  const gable=new T.Shape()
  gable.moveTo(-1.75,0);gable.lineTo(1.75,0);gable.lineTo(0,.631);gable.closePath()
  const slope=Math.atan(.36)
  add(new T.ExtrudeGeometry(gable,{depth:2.96,bevelEnabled:false}),0,2.796,-1.617,0xc0a37b)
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
        block(offset,height,z,.259,.055,.244,0xb85c36,undefined,-side*slope)
      }
      for(let i=0;i<=13;i++){
        const cover=new T.CylinderGeometry(.047,.054,.262,7,1,true,PI/2,PI)
        cover.rotateX(PI/2).rotateY(PI/2).rotateZ(-side*slope)
        add(cover,offset,height+.024,-1.736+i*.246,0xd07b4a)
      }
    }
  }
  for(let i=0;i<11;i++){
    const cap=new T.CylinderGeometry(.077,.086,.307,10,1,true,PI/2,PI).rotateX(PI/2)
    add(cap,0,3.505,-1.618+i*.297,0xc66a40)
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

export function universityModel(team){
  template??=academy()
  if(!banners.has(team)){
    const cloth=finish('wood').clone()
    cloth.color.set(team)
    banners.set(team,cloth)
  }
  const building=template.clone()
  building.getObjectByName('cloth').material=banners.get(team)
  return building
}
