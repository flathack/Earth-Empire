import {tailor,dress,cuts} from './costume.js'
import {head,hand as palm,haftRadii} from './anatomy.js'
import {gait} from './gait.js'
import {renderRig,renderShell,prepareRig,pendingNear,preparedCount,rigData} from './rig.js'
import {dressImported,windTime,surface,finishFor,finishes,decorate,shieldFace} from './garment.js'
import * as T from 'three'
import {kernel} from './kernel.js'
import {outfit,uniform,shield,weapon,bowParts} from './equipment.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {epochStyle} from './epoch-style.js'

// Cross-sections in metres along a local vertical axis. Each mesh pivots at
// its proximal joint. Limb, tunic and head profiles have separate proportions.

const people=new Map(),heads=new Map(),palms=new Map()
const fits=Array.from({length:6},(_,id)=>Array.from({length:7},(_,part)=>kernel.figure_fit(id,part)))
function cachedHead(skin,hair,profile,covered,haircut){
  const key=`${skin}-${hair}-${profile}-${covered?1:0}-${haircut}`
  let geo=heads.get(key)
  if(!geo){
    geo=head(skin,hair,profile,covered,haircut)
    const values=new Float32Array(geo.attributes.position.count*3)
    for(let i=0;i<values.length;i+=3)values.set(finishes.skin,i)
    geo.setAttribute('finish',new T.Float32BufferAttribute(values,3))
    if(heads.size>=48){
      const [old,stale]=heads.entries().next().value
      heads.delete(old);stale.dispose()
    }
    heads.set(key,geo)
  }
  return geo
}
function cachedPalm(skin,side,grip){
  const key=`${skin}-${side}-${grip}`
  let geo=palms.get(key)
  if(!geo){
    geo=palm(skin,side,grip)
    const values=new Float32Array(geo.attributes.position.count*3)
    for(let i=0;i<values.length;i+=3)values.set(finishes.skin,i)
    geo.setAttribute('finish',new T.Float32BufferAttribute(values,3))
    if(palms.size>=48){
      const [old,stale]=palms.entries().next().value
      palms.delete(old);stale.dispose()
    }
    palms.set(key,geo)
  }
  return geo
}
function sectionBuilder(level,skin,hair){
  const parts=[]
  function add(geo,params){
    const values=new Float32Array(geo.attributes.position.count*3)
    for(let i=0;i<values.length;i+=3)values.set(params,i)
    geo.setAttribute('finish',new T.Float32BufferAttribute(values,3))
    parts.push(geo)
  }
  function reuse(geo){parts.push(geo)}
  function profile(color,sections,n=12,folds=0,params=finishFor(color,skin,hair)){
    if(level===2)n=Math.min(n,6)
    if(level===1)n=Math.min(n,14)
    if(level===0&&n>=12)n*=2
    const xyz=[],rgb=[],indices=[]
    const base=new T.Color(color)
    for(const [j,[height,rx,rz,x=0,z=0]] of sections.entries()){
      for(let i=0;i<n;i++){
        const angle=i*2*Math.PI/n
        const fold=level===2?0:folds*(.7*Math.sin(7*angle+j*.16)+.3*Math.sin(11*angle-j*.45))
        xyz.push(x+rx*(1+fold)*Math.sin(angle),height,z+rz*(1+fold)*Math.cos(angle))
        const f=1+fold*2-.08*Math.cos(3*angle+j*.4)
        rgb.push(base.r*f,base.g*f,base.b*f)
        const a=j*n+i,b=j*n+(i+1)%n
        if(j)indices.push(a-n,b-n,b,a-n,b,a)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    geo.setIndex(indices);geo.computeVertexNormals()
    add(geo,params)
  }
  function finish(){
    const node=new T.Mesh(mergeGeometries(parts),surface)
    const headIndex=parts.findIndex(p=>p.userData.expression)
    if(headIndex>=0){
      const offset=parts.slice(0,headIndex).reduce((n,p)=>n+p.attributes.position.count,0)
      node.geometry.userData.expression=parts[headIndex].userData.expression.map(([i,w])=>[i+offset,w])
    }
    node.castShadow=node.receiveShadow=true
    return node
  }
  return {profile,finish,add,reuse}
}

// Shaft follows the palm through the fist. The cutting edge points away
// from the wrist along the forearm, so both move with a single joint.
function implement(parts,kind,makeParts,level){
  const shaft=makeParts()
  const z=kind==='hammer'?.34:.46
  const section=mm=>[mm*.001,...haftRadii(mm).map(r=>r*.001)]
  shaft.profile(0x875332,[[-.124,0,0],[-.12,.024,.021],section(-105),
    section(90),[z,.021,.018],[z+.045,.02,.018],[z+.046,0,0]],12,0,finishes.wood)
  for(const y of [-87,-71,74,90]){
    const [x,d]=haftRadii(Math.min(y,90))
    const band=(offset,r)=>[(y+offset)*.001,(x+r)*.001,(d+r)*.001]
    const rings=level===0?[band(0,-1),band(1,3),band(10,3),band(11,-1)]:[band(0,3),band(11,3)]
    shaft.profile(0x503321,rings,10,0,finishes.leather)
  }
  parts.reuse(shaft.finish().geometry.rotateX(Math.PI/2).translate(0,-.329,0))
  const blade=kind==='axe'?
    [[-.165,.002,.095,.03],[-.145,.01,.083,.024],[-.088,.018,.047,.013],[-.04,.032,.037],[.035,.035,.038],[.057,.029,.035],[.058,0,0]]:
    kind==='hammer'?
    [[-.1,0,0],[-.098,.041,.045],[-.083,.042,.044],[-.065,.026,.031],[-.035,.034,.039],[.04,.034,.039],[.095,.019,.012],[.096,0,0]]:
    [[-.225,0,0,.083],[-.163,.015,.013,.046],[-.065,.025,.025,.01],[-.035,.034,.037],[.035,.034,.037],[.112,.023,.021,.023],[.182,.045,.003,.064],[.183,0,0,.064]]
  parts.profile(0x586069,blade.map(([y,w,d,dz=0])=>[y-.329,w,d,0,z+dz]),10,0,finishes.metal)
}

// All wardrobes include the full palette. The rig stays tied to the citizen slot.
const dyes=[0x476879,0xad6d41,0x924337,0x52654d,0x665473,0x317574,0x8b6935,0x525876]
function templateKey({soldier,team,face,gear,unit,tool,era=0,heritage,textile},level){
  return [soldier,team,face,heritage,gear,unit,tool,level,era,textile].join('-')
}
function template(spec,level){
  const {soldier,team,face,gear,unit,tool,era=0,heritage,textile,citizen}=spec
  const id=face%6
  const key=templateKey(spec,level)
  if(people.has(key))return people.get(key)
  const root=new T.Group()
  const style=outfit(gear,unit,team)
  const ranged=soldier&&style.ranged
  root.userData={gear:soldier?gear:null,ranged,variantKey:[soldier,team,face,heritage,gear,unit,tool,era,textile].join('-')}
  const prophet=unit==='prophet',clergy=prophet||unit==='priest'
  const dye=dyes[(heritage-1)%8],cut=Math.floor((heritage-1)/8)
  const fit=citizen?fits[id]:null
  const shortSleeves=textile<5||(textile>=10&&textile<=15)||(textile>=18&&textile<=21)||
    (textile>=30&&textile<=34)||(textile>=39&&textile<=43)
  const covered=clergy||soldier&&!style.early||era>=2||era===1&&!textile
  const fabric=[
    [0x947451,0x806344,0xb6a687],[0xd9c699,0xc3b28e,0xe3d5b6],
    [0xb3a282,0xa77b5c,0x768583],[0x906949,0x795442,0x9e8e70],
    [0xceb997,0xdacfb3,0xba9e80],[0x54716a,0x795143,0x647987],
    [0x9f4d36,0x486078,0x517661],[0x3c506a,0x585673,0x54727a],
    [0x94afa3,0xc9a073,0xc99995],[0x4d6378,0x7b4640,0x52605f],
    [0x963c32,0xc9a781,0x883b44],[0xd5bf97,0xb7af8d,0xc39c6e],
    [0x8c3132,0xa9413e,0x90374b],[0xd09b43,0xbb8337,0xb46a32],
    [0xe3dbc3,0xd4cdb9,0xcac1b2],[0xd8c6a9,0xe3d3b8,0xc9ae8e],
    [0x773c55,0x974737,0x56496a],[0x814231,0x5e5953,0x3e5a67],
    [0xc5ac84,0xd2bea1,0xb19068],[0x9c533c,0x975044,0x6d7278],
    [0xb69b87,0x846179,0xba9c96],[0x98633e,0x6e6258,0x607583]
  ]
  const linen=clergy?(prophet?0x493c6b:0xeee1c4):
    !textile&&heritage&&id%3===0?dye:(cuts[textile]?.palette??fabric[textile])[id%3]
  const profile=citizen?kernel.figure_feature(heritage,face,0):face
  const pigment=citizen?kernel.figure_feature(heritage,face,1):face
  const haircut=citizen?kernel.figure_feature(heritage,face,2):id
  const skin=[0xad7754,0xc58a63,0x935e40,0x70442f,0xdbab85,0xa46e46,0x603825,0xe3b48e,0xb47c55,0x865136,0xce946c,0x955d3f][pigment], leather=0x503321
  const hair=[0x30231c,0x472e1c,0x251d18,0x1e1713,0x876140,0x51453f,0x211916,0x794329,0x382519,0x241815,0x533529,0x655b51][pigment]
  const bronze=0x8e613b
  const makeParts=()=>sectionBuilder(level,skin,hair)
  const torso=makeParts(),shape=torso.profile
  // Ease the tunic over the rib cage and let it bunch just above the belt.
  // Keep the neckline, belt hardware and weapon grips in their rest frames.
  const cloth=soldier?style.coat:linen
  if(textile<2)shape(cloth,[
    [ranged?.817:.65,.222,.17],[ranged?.846:.68,.218,.167],[.86,.199,.151],[.923,.18,.135],[.978,.166,.119],[1.04,.158,.113],
    [1.052,.177,.133],[1.067,.18,.134],[1.091,.167,.123],[1.14,.167,.13],[1.19,.176,.134],[1.27,.19,.139],
    [1.32,.196,.137],[1.353,.203,.13],[1.38,.194,.118],[1.411,.162,.106],[1.44,.125,.088],[1.45,.063,.071]
  ].slice(textile?4:0),28,.047)
  if(!ranged&&!textile)shape(team,[[.66,.226,.173],[.679,.222,.171]],28,.042)
  if(textile)dress(shape,textile,id,team,linen,level,torso.add)
  else if(heritage){
    const accent=cut%2?0xd4b474:0xe9d9b8
    const band=(y,r,d,color,w)=>shape(color,[[y,r,d],[y+w,r-.002,d-.001]],22,.024,finishes.cloth)
    // Woven belt, mantle, wrapped collar or contrasting hem. Carry the
    // colours onto the greatcoat and modern waist instead of adding armour.
    band(1.05,.184,.138,dye,.036)
    if(era===0&&!soldier&&!clergy){
      if(cut===0||cut===3){
        shape(dye,[[1.31,.204,.149],[1.365,.218,.14],[1.424,.16,.106],[1.459,.073,.08]],24,.025,finishes.cloth)
        band(1.31,.211,.152,accent,.014)
      }else if(cut===1||cut===4){
        shape(dye,[[1.394,.189,.122],[1.443,.132,.104],[1.48,.086,.084],[1.494,.069,.069]],22,.06,finishes.cloth)
      }
      band(.692,.226,.173,dye,cut>=2?.079:.029)
      if(cut>=3)band(.724,.228,.175,accent,.012)
    }
  }
  if(!textile)shape(leather,[[.974,.178,.134],[1.04,.169,.128]])
  if(!textile&&level!==0)shape(bronze,[[.981,.035,.01,0,.136],[1.029,.035,.01,0,.133]],8)
  shape(skin,[[1.395,.085,.075],[1.443,.063,.063,0,-.013],[1.475,.054,.056,0,-.009],
    [1.503,.052,.054,0,-.005],[1.545,.061,.064]],18)
  if(level===0){
    torso.reuse(cachedHead(skin,hair,profile,covered,haircut))
    if(!textile)decorate(shape,soldier?style:{ranged:false},soldier?style.coat:linen,id%2?1:-1)
  }else{
    shape(skin,[
      [1.485,.036,.059,0,.043],[1.516,.063,.094,0,.016],[1.578,.078,.099],
      [1.637,.081,.105,0,-.006],[1.707,.069,.095,0,-.012],[1.743,.01,.004]
    ],16)
    shape(skin,[[1.565,.018,.016,0,.105],[1.581,.017,.024,0,.108],[1.622,.01,.007,0,.098]],8)
    for(const s of [-1,1]){
      shape(hair,[[1.586,.012,.005,s*.031,.091],[1.594,.016,.005,s*.031,.092]],8)
      shape(skin,[[1.541,.008,.013,s*.078],[1.59,.015,.024,s*.079],[1.61,.004,.014,s*.077]],8)
    }
    shape(hair,[[1.535,.071,.063,0,-.05],[1.63,.089,.094,0,-.025],[1.682,.087,.119,0,-.008],[1.739,.066,.076],[1.76,0,0]],20,.052)
    if(!covered&&haircut===3)shape(hair,[[1.62,.02,.02,0,-.116],[1.661,.046,.048,0,-.115],[1.701,.028,.03,0,-.112],[1.705,0,0,0,-.111]],12,.058)
    if(!covered&&haircut===4)shape(hair,[[1.623,.091,.102,0,-.021],[1.648,.095,.114,0,-.018],[1.664,.089,.111,0,-.015]],14,.041)
    if(haircut===0||haircut===2||haircut===5)shape(hair,[[1.47,.033,.039,0,.059],[1.51,.062,.066,0,.04],[1.55,.071,.064,0,.032]],12)
  }
  if(clergy){
    shape(team,[[1.305,.236,.146],[1.365,.264,.141],[1.414,.222,.12],[1.465,.074,.082]],24,.043)
    shape(linen,[[1.644,.116,.13],[1.715,.129,.135],[prophet?1.90:1.805,.048,.045],[prophet?1.94:1.815,0,0]],18,.074)
    shape(0xc3964b,[[1.671,.126,.139],[1.699,.13,.141]],18)
  }
  if(soldier)uniform(shape,style,gear,unit,team)
  if(era===1&&!textile){
    // Medieval wool mantle, hood and brass clasp.
    const wool=heritage?dye:0x5c4b38,hood=0x4c3d2d,leather=0x503321,brass=0xb48b49
    shape(wool,[[1.285,.214,.147,0,0],[1.305,.235,.157,0,0],[1.37,.237,.15,0,.004],[1.42,.185,.129,0,.012],[1.445,.12,.085,0,.02]],28,.045,finishes.cloth)
    shape(team,[[1.283,.218,.151,0,0],[1.296,.228,.154,0,0]],24,0,finishes.cloth)
    // Pleated back panel. The shoulder stays pinned beneath the hood.
    if(level<2){
      const cols=level===0?24:12,rows=level===0?14:7
      const cape=new T.PlaneGeometry(1,1,cols,rows)
      const p=cape.attributes.position,colors=[],tint=new T.Color(wool)
      for(let i=0;i<p.count;i++){
        const u=p.getX(i)*2,t=.5-p.getY(i)
        const fold=Math.cos(u*14+t*.6)*(.008+.013*t)
        p.setXYZ(i,u*(.185+.082*t),1.39-.79*t+.042*u*u*t,
          -.147-.117*t+.065*u*u+fold)
        const f=(t>.95?.49:.92)+fold*5
        colors.push(tint.r*f,tint.g*f,tint.b*f)
      }
      cape.deleteAttribute('uv')
      cape.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      cape.computeVertexNormals()
      torso.add(cape,[.94,0,2])
    }
    shape(hood,[[1.39,.105,.1,0,-.075],[1.45,.135,.115,0,-.085],[1.53,.13,.105,0,-.09],[1.585,.09,.075,0,-.075]],22,.035,finishes.cloth)
    shape(brass,[[1.372,.026,.014,0,.142],[1.392,.025,.014,0,.14]],10,0,finishes.metal)
    shape(leather,[[1.34,.01,.009,.115,.092],[1.37,.011,.009,.105,.1]],6,0,finishes.leather)
  }else if(era===2){
    // Industrial greatcoat, epaulettes, belt, satchel and cap.
    const coat=heritage?dye:0x353b3d,dark=0x2f3436,leather=0x4d3a2b,brass=0xb48b49
    shape(coat,[[.61,.235,.178,0,0],[.635,.239,.181,0,0],[.78,.224,.165,0,0],[.88,.205,.151,0,0],[.965,.181,.14,0,0]],28,.03,finishes.cloth)
    shape(dark,[[.61,.238,.181,0,0],[.632,.24,.182,0,0]],24,0,finishes.cloth)
    for(const s of [-1,1]){
      shape(team,[[1.372,.045,.07,s*.235,.005],[1.398,.055,.078,s*.245,.005],[1.418,.032,.055,s*.24,.005]],12,0,finishes.cloth)
      shape(brass,[[1.405,.018,.018,s*.265,.005],[1.42,.015,.015,s*.265,.005]],8,0,finishes.metal)
    }
    shape(leather,[[.935,.185,.145,0,0],[.96,.188,.148,0,0],[1.035,.176,.138,0,0]],24,0,finishes.leather)
    shape(brass,[[.968,.035,.012,0,.146],[.987,.035,.012,0,.145]],8,0,finishes.metal)
    for(const y of [1.12,1.2,1.28])
      shape(brass,[[y,.011,.007,0,.141],[y+.012,.011,.007,0,.141]],6,0,finishes.metal)
    shape(leather,[[.82,.06,.045,.17,-.02],[.86,.075,.055,.175,-.02],[.94,.072,.052,.17,-.02],[.975,.04,.035,.16,-.02]],14,.02,finishes.leather)
    if(!soldier||(!ranged&&!style.plated&&!style.futuristic)){
      shape(dark,[[1.66,.1,.113,0,-.006],[1.685,.105,.119,0,-.006],[1.725,.103,.118,0,-.006],[1.77,.085,.1,0,-.006],[1.785,.045,.06,0,-.006]],20,0,finishes.cloth)
      shape(brass,[[1.672,.107,.121,0,-.006],[1.686,.108,.122,0,-.006]],20,0,finishes.metal)
    }
  }else if(era===3){
    // Modern plate carrier, team patch, backpack with antenna, headset and knee pads.
    const vest=0x3f4c4a,pack=0x343d3c,pouch=0x4c5a56,band=0x252c2d,steel=0x64666a
    shape(vest,[[1.035,.198,.148,0,0],[1.055,.214,.156,0,0],[1.275,.225,.158,0,0],[1.36,.238,.145,0,0],[1.405,.2,.115,0,0]],28,.025,finishes.cloth)
    shape(pouch,[[1.08,.045,.03,.088,.152],[1.085,.05,.034,.088,.156],[1.21,.05,.034,.088,.158],[1.225,.042,.03,.088,.154]],10,0,finishes.cloth)
    shape(pouch,[[1.08,.045,.03,-.088,.152],[1.085,.05,.034,-.088,.156],[1.21,.05,.034,-.088,.158],[1.225,.042,.03,-.088,.154]],10,0,finishes.cloth)
    shape(team,[[1.215,.07,.012,.105,.158],[1.29,.07,.012,.105,.156]],10,0,finishes.cloth)
    shape(pack,[[1.02,.13,.06,0,-.215],[1.05,.155,.075,0,-.225],[1.3,.15,.07,0,-.22],[1.355,.11,.052,0,-.205]],18,.025,finishes.cloth)
    shape(pack,[[1.08,.028,.02,0,-.295],[1.12,.035,.026,0,-.3],[1.28,.035,.026,0,-.298],[1.31,.025,.018,0,-.29]],10,0,finishes.cloth)
    shape(steel,[[1.34,.012,.012,.115,-.235],[1.55,.008,.008,.12,-.245],[1.66,.004,.004,.122,-.25]],8,0,finishes.metal)
    shape(team,[[1.585,.007,.007,.122,-.25],[1.61,.007,.007,.122,-.25]],6,0,finishes.cloth)
    shape(band,[[1.612,.103,.113,0,-.008],[1.632,.109,.119,0,-.008],[1.654,.105,.115,0,-.008]],22,0,finishes.cloth)
    for(const s of [-1,1])
      shape(band,[[1.585,.022,.03,s*.099,.008],[1.63,.027,.034,s*.102,.008]],10,0,finishes.cloth)
    shape(steel,[[1.59,.014,.012,.125,-.028],[1.605,.012,.012,.132,-.008],[1.622,.012,.012,.116,.028]],6,0,finishes.metal)
  }
  for(const s of [-1,1]){
    const thigh=makeParts(),calf=makeParts()
    const sandals=shortSleeves&&textile!==0&&textile!==3
    const trouser=textile===5?0x544238:shortSleeves?0x56402e:0x393d43
    // Clear the folded fabric above the knee during a high uphill step.
    if(textile)thigh.profile(sandals?skin:trouser,[[-.468,.036,.038],[-.44,.05,.058],[-.407,.053,.061],[-.335,.05,.059],[-.252,.059,.067],[-.19,.051,.056],[-.15,.018,.02]],14)
    else thigh.profile(soldier?style.pants:0x56402e,[[-.478,.046,.054],[-.452,.055,.063],[-.41,.057,.068],[-.35,.053,.064],[-.24,.063,.076],[-.15,.077,.085],[-.08,.081,.094],[0,.076,.089]],14,.035)
    calf.profile(ranged?style.pants:skin,[[-.39,.034,.044],[-.29,.038,.045,0,-.008],[-.23,.047,.055,-s*.004,-.016],[-.16,.056,.064,-s*.005,-.019],[-.11,.055,.063,0,-.018],[-.064,.047,.054,0,-.008],[.023,.045,.053],[.05,.036,.039]])
    if(!sandals)calf.profile(soldier?style.boots:leather,[[-.4,.046,.054],[-.35,.044,.052],[-.29,.047,.056,0,-.01],[-.255,.051,.06,0,-.01]])
    if(!shortSleeves){
      calf.profile(trouser,[[-.32,.055,.06,0,-.013],[-.27,.065,.072,0,-.013],[-.17,.071,.082,0,-.016],[-.06,.062,.066],[.055,.052,.059]],16,.05,finishes.cloth)
      if(textile===5)for(let k=0;k<4;k++){
        const y=-.34+k*.04
        calf.profile(k%2?0x806344:0x71583e,[[y,.068,.078,0,-.012],[y+.044,.071,.081,0,-.012]],12,0,finishes.cloth)
      }
    }
    if(soldier&&(ranged||style.plated)){
      calf.profile(style.plated?0x64666a:style.boots,[[-.298,.062,.071,0,-.01],[-.119,.077,.081,0,-.012]])
    }
    if(level===0&&!sandals){
      for(const y of [-.34,-.31,-.27])calf.profile(0x604733,[[y,.053,.062,0,-.008],[y+.009,.054,.063,0,-.008]])
    }
    if(era===3)
      calf.profile(0x2d3535,[[-.335,.064,.073,0,-.012],[-.3,.078,.084,0,-.014],[-.19,.079,.085,0,-.018],[-.155,.062,.07,0,-.018]],14,0,finishes.cloth)
    if(level!==2&&!sandals){
      const pants=soldier?style.pants:shortSleeves?0x604733:trouser
      thigh.profile(pants,[[-.488,.022,.028],[-.471,.053,.062],[-.449,.059,.069],[-.434,.058,.068]])
      thigh.profile(leather,[[-.468,.056,.066],[-.459,.06,.069]],16)
    }
    const foot=makeParts()
    if(sandals){
      foot.profile(0x583d28,[[-.455,.054,.135,0,.05],[-.44,.056,.135,0,.05]],16)
      foot.profile(skin,[[-.442,.052,.13,0,.05],[-.425,.051,.126,0,.049],[-.404,.046,.09,0,.033],[-.378,.037,.053],[-.341,.034,.045]],16)
      foot.profile(leather,[[-.443,.055,.039,0,.103],[-.417,.053,.036,0,.103],[-.402,.006,.026,0,.091]],12)
      foot.profile(leather,[[-.365,.04,.055],[-.343,.04,.052]],12)
      for(const side of [-1,1])foot.profile(leather,[[-.441,.007,.012,side*.046,.09],[-.355,.008,.01,side*.037,.011]],6)
    }else foot.profile(0x35261b,[[-.455,.054,.135,0,.05],[-.434,.056,.135,0,.05],[-.419,.055,.128,-s*.002,.046],[-.404,.05,.106,-s*.004,.032],[-.383,.046,.078,0,.013],[-.347,.041,.048]],16)
    if(level===0&&!sandals)foot.profile(0x251e19,[[-.455,.055,.135,0,.05],[-.441,.058,.136,0,.05]],16)
    const boot=foot.finish()
    boot.geometry.translate(0,.38,0)
    boot.position.y=-.38
    const leg=thigh.finish(),shin=calf.finish()
    leg.position.set(s*.087,.89,0);shin.position.y=-.435;shin.add(boot);leg.add(shin);root.add(leg)
  }
  const body=torso.finish()
  if(fit)tailor(body.geometry,fit)
  body.geometry.translate(0,-.96,0)
  body.position.y=.96
  root.add(body)
  for(const s of [-1,1]){
    const arm=makeParts(),forearm=makeParts()
    // Match the two open rings at the elbow after upper-arm fitting.
    const width=fit?.[5]??1,elbow=[0,.038*width,.042*width]
    arm.profile(ranged?style.sleeve:skin,[[-.296,.038,.042],[-.27,.039,.042],[-.25,.04,.043],[-.199,.049,.054,0,.003],[-.15,.052,.054],[0,.053,.057]])
    arm.profile(soldier?style.sleeve:linen,[[-.199,.061,.067],[-.158,.058,.063],[-.108,.061,.068],[-.066,.067,.073],[-.027,.069,.074],[.004,.064,.07,-s*.005],[.023,.055,.061,-s*.013],[.041,.046,.049,-s*.026],[.057,.026,.034,-s*.049],[.062,0,0,-s*.069]],16,.047)
    arm.profile(team,[[-.201,.063,.069],[-.182,.062,.068]],16,.045)
    if(level===0){
      forearm.profile(skin,[[-.265,.029,.035],[-.182,.034,.038],[-.112,.043,.045,0,.004],[-.069,.046,.047,0,.004],[-.027,.04,.043],elbow])
      forearm.reuse(cachedPalm(skin,s,soldier?true:s>0&&tool?'tool':false))
      arm.profile(0x604733,[[-.204,.064,.07],[-.196,.064,.07]],16,.034)
    }else forearm.profile(skin,[[-.388,.027,.035],[-.323,.042,.054],[-.26,.032,.038],[-.092,.046,.048],elbow])
    forearm.profile(leather,[[-.265,.033,.039],[-.22,.036,.041]])
    if(!shortSleeves){
      const r=textile===7?.081:textile===9||textile===16?.071:.057
      arm.profile(linen,[[-.342,.057,.063],[-.27,.062,.065],[-.18,.068,.072]],16,.044,finishes.cloth)
      forearm.profile(linen,[[-.245,r,.055],[-.19,r+.007,.066],[-.1,.066,.071],[.035,.061,.064]],16,.058,finishes.cloth)
      forearm.profile(textile===6?0xbe964e:team,[[-.252,r+.006,.061],[-.228,r+.008,.064]],16,0,finishes.cloth)
    }
    if(ranged||soldier&&style.plated){
      forearm.profile(ranged?style.sleeve:0x66696c,[[-.27,.048,.052],[-.11,.064,.065],[.035,.051,.053]])
      if(style.futuristic||style.plated)arm.profile(style.futuristic?style.coat:0x7d7e76,
        [[-.109,.091,.096],[-.035,.096,.103],[.049,.077,.082],[.081,.013,.018]],16)
    }
    if(level===0&&!ranged&&!style.plated){
      for(const y of [-.26,-.228])forearm.profile(0x76604a,[[y,.037,.042],[y+.004,.038,.043]])
    }
    if(tool&&s>0)implement(forearm,tool,makeParts,level)
    const upper=arm.finish(),lower=forearm.finish()
    if(fit)upper.geometry.scale(fit[5],1,fit[5])
    upper.position.set(s*(soldier?.189:.178*(fit?.[6]??1)),.392,0);upper.rotation.z=s*.12
    lower.position.y=-.296;upper.add(lower);body.add(upper)
    if(soldier){
      const kit=makeParts()
      if(s>0)weapon(kit.profile,gear,unit,team)
      else if((unit==='royal-cuirassier'||unit==='imperial-cuirassier')||!shield(kit.profile,gear,team,level===0))continue
      else if(level===0)kit.add(shieldFace(gear,team),finishes.wood)
      const tool=kit.finish()
      tool.position.set(0,-.329,0);lower.add(tool)
      if(s>0&&gear==='bow')bowParts(tool,unit,makeParts)
    }
  }
  {
    const neck=new T.Bone()
    neck.name='archer-neck'
    neck.position.y=.49
    body.add(neck)
    for(const name of ['eyelids','gaze']){
      const bone=new T.Bone()
      bone.name=name
      neck.add(bone)
    }
  }
  root.updateMatrixWorld(true)
  root.evict=()=>people.delete(key)
  people.set(key,root)
  return root
}

const settings=new WeakMap()
// Optional external figures, see figure-assets.js. Workers never set this.
let library=null
export function useFigures(assets){library=assets}
// The textures carry neutral grey hair and light skin. Shared villagers and
// soldiers get the pigments of the procedural figures. Heroes and regional
// costumes already have their own skin and only need the game's warmer light.
const skins=[0xad7754,0xc58a63,0x935e40,0x70442f,0xdbab85,0xa46e46,0x603825,0xe3b48e,0xb47c55,0x865136,0xce946c,0x955d3f]
const hairs=[0x5d4434,0x74502f,0x44352b,0x3a2d27,0xb08759,0x7c6d62,0x40322b,0x9a5a3a,0x6b4b33,0x493830,0x80553f,0x93847a]
const light=new T.Color(0xdcb092),tone=new T.Color()
function tintsOf(spec,id){
  const own=/^(hero|costume)-/.test(id),face=spec.citizen?spec.face:spec.face*5
  const pigment=kernel.figure_feature(spec.heritage,face,1)
  if(own)tone.setRGB(.86,.76,.68)
  else{
    tone.set(skins[pigment])
    tone.setRGB(Math.min(1,tone.r/light.r),Math.min(1,tone.g/light.g),Math.min(1,tone.b/light.b))
  }
  return {skin:tone.getHex(),hair:hairs[own?0:pigment]}
}
// Bow and string move on their own, and citizens pick up tools for work.
function carriedParts(spec,level){
  if(spec.soldier&&spec.gear==='bow')return {
    piecesKey:'bow-'+spec.unit,material:surface,
    pieces:({parts,slots})=>{
      const found=[]
      parts[slots.geraet_l].traverse(p=>{if(p.isMesh)found.push({slot:parts.indexOf(p),geometry:p.geometry})})
      return found
    }
  }
  if(spec.tool)return {
    piecesKey:spec.tool+'-'+spec.face%6,material:surface,
    pieces:({slots})=>{
      const kit=sectionBuilder(level,0,0)
      implement(kit,spec.tool,()=>sectionBuilder(level,0,0),level)
      return [{slot:slots.unterarm_l,geometry:kit.finish().geometry}]
    }
  }
}
function show(root,state,level){
  const {spec}=state,model=library?.find(spec)
  state.version=library?.version
  if(!model){
    renderRig(root,template(spec,level),level,surface)
    return
  }
  state.external=true
  renderShell(root,template({...spec,tool:undefined},1),model,level,{team:spec.team,tints:tintsOf(spec,model.id),...carriedParts(spec,level)})
}
export function person(soldier,team,id,gear='spear',unit='',epoch=3,heritage=0){
  const citizen=!soldier&&unit!=='priest'&&unit!=='prophet'
  const textile=citizen?kernel.figure_textile(heritage,epoch):0
  const spec={soldier,team,face:id%(citizen?12:heritage?6:3),heritage,gear,unit,era:epochStyle(epoch),citizen,textile}
  const source=template(spec,1)
  const root=source.clone()
  if(citizen)root.scale.setScalar(fits[spec.face%6][0])
  const state={spec,level:1}
  settings.set(root,state)
  show(root,state,1)
  return root
}

export function detail(node,distance,lite=false){
  const rider=node.userData?.rider
  if(rider){
    node.userData.mount.userData.selectDetail(distance,lite)
    detail(rider,distance,lite)
    return
  }
  const state=settings.get(node)
  if(!state)return
  const level=kernel.figure_detail(state.level,distance,lite)
  // A model that arrived meanwhile replaces the procedural figure once.
  const late=library&&!state.external&&state.version!==library.version
  if(level===state.level&&!late)return
  show(node,state,level)
  state.level=level
}

// Called only in the worker. Drop the source before transferring its buffers.
export function bakeNear(spec){
  const source=template(spec,0)
  const data=rigData(source)
  source.evict()
  return data
}

// One in-flight variant per view. Recheck the live rig before accepting a
// result because the player can zoom, switch equipment or lose the unit.
export function nearQueue(start=()=>new Worker(new URL('./near-worker.bundle.js',import.meta.url),{type:'module'})){
  let candidate,key,limit,worker,busy=false,failed=false
  function reset(){
    candidate=null
    worker?.terminate()
    worker=null
    busy=false
  }
  function disable(){
    failed=true
    reset()
    console.warn('Figure preloading disabled, using synchronous detail')
  }
  return {
    begin(distance,lite){
      candidate=null
      if(busy||failed)return false
      limit=kernel.figure_prepare_radius_sq(distance,lite,preparedCount())
      return limit>0
    },
    consider(node,center){
      const d=node.position.distanceToSquared(center)
      if(d>=limit)return
      const root=node.userData.rider??node
      const pending=pendingNear(root)
      if(!pending)return
      candidate=root
      key=pending
      limit=d
    },
    schedule(){
      if(!candidate||busy||failed)return
      const root=candidate,variant=key,spec=settings.get(root).spec
      candidate=null
      const name=templateKey(spec,0)
      function store(source,data){
        if(!prepareRig(root,variant,source,data))return
        people.set(name,source)
      }
      const cached=people.get(name)
      if(cached){
        store(cached)
        return
      }
      try{
        const job=worker??=start()
        busy=true
        job.onerror=job.onmessageerror=()=>{if(job===worker)disable()}
        job.onmessage=({data})=>{
          if(job!==worker)return
          busy=false
          job.onmessage=null
          if(!people.has(name))store({userData:{variantKey:variant},evict:()=>people.delete(name)},data)
        }
        job.postMessage(spec)
      }catch{disable()}
    },
    reset
  }
}

// Analytic two-link solution in torso space. Target the grip and forward
// stock independently so neither hand leaves the gun when the barrel tilts.
const down=new T.Vector3(0,-1,0), xAxis=new T.Vector3(1,0,0)
const direction=new T.Vector3(), pole=new T.Vector3(), elbow=new T.Vector3()
const hand=new T.Vector3(), inverse=new T.Quaternion()
function aim(upper,side,tilt,recoil,height=.29,x=.095,z=.25){
  const along=side<0?.248:0
  hand.set(x,height-along*Math.sin(tilt),z+along*Math.cos(tilt)-recoil)
  pole.set(side*.41,-1,-.38)
  const fore=reach(upper)
  if(side>0){
    inverse.multiplyQuaternions(upper.quaternion,fore.quaternion).invert()
    fore.children[0].quaternion.setFromAxisAngle(xAxis,Math.PI/2+tilt).premultiply(inverse)
  }
}
function reach(upper){
  const fore=upper.children[0]
  direction.subVectors(hand,upper.position)
  const length=direction.length()
  direction.normalize()
  const proj=(.296**2-.329**2+length**2)/(2*length)
  pole.addScaledVector(direction,-pole.dot(direction)).normalize()
  elbow.copy(direction).multiplyScalar(proj).addScaledVector(pole,Math.sqrt(Math.max(0,.296**2-proj**2)))
  upper.quaternion.setFromUnitVectors(down,elbow.normalize())
  inverse.copy(upper.quaternion).invert()
  direction.subVectors(hand,upper.position).applyQuaternion(inverse).sub(fore.position).normalize()
  fore.quaternion.setFromUnitVectors(down,direction)
  return fore
}

// The launch timestamp belongs to the confirmed attack. A loop driven by
// wall time would throw extra spears when the rider merely pursues a target.
function mountedShot(body,unit,shot,ms,ready){
  const [left,right]=body.children
  const throwing=unit==='persian-cavalry'
  const duration=throwing?400:unit==='dragoon'?600:1000
  const phase=shot&&ms>=shot.time?(ms-shot.time)/(shot.cycle??duration):1
  const smooth=T.MathUtils.smoothstep
  if(!throwing){
    const kick=(1-smooth(phase,.035,.23))*smooth(phase,0,.035)
    const reset=smooth(phase,.1,.42)*(1-smooth(phase,.54,.88))
    const lower=ready?reset:smooth(phase,.13,.42)
    body.rotation.set(.022+lower*.047-.09*kick,0,0)
    // Sight down the right side of the horse, clearing the ear and mane.
    const tilt=-.073*kick-.97*lower-.02
    const height=.405-.144*lower
    aim(left,-1,tilt,kick*.067,height,.215,.19)
    aim(right,1,tilt,kick*.067,height,.215,.19)
    return
  }
  // Recover at the hip, draw behind the ear and cast over the right
  // shoulder. At release the projectile takes over from the grip mesh.
  const follow=1-smooth(phase,.14,.45)
  const extend=smooth(phase,0,.14)
  const cock=ready?smooth(phase,.51,.77)*(1-smooth(phase,.84,1)):0
  const forward=ready?smooth(phase,.84,1):0
  const cast=follow+forward
  body.rotation.set(.08*follow*extend,.19*cock-.12*cast,0)
  left.rotation.set(-.19,0,-.63)
  left.children[0].rotation.set(-1.24,0,0)
  inverse.multiplyQuaternions(left.quaternion,left.children[0].quaternion).invert()
  left.children[0].children[0].quaternion.setFromAxisAngle(vertical,-1.19)
    .multiply(shieldAngle).premultiply(inverse)
  hand.set(.376-.095*cast,.14+.466*cock+.456*cast-.225*follow*extend,
    .129-.396*cock+.356*cast+.071*follow*extend)
  pole.set(1,-.38,-.3)
  const fore=reach(right),tool=fore.children[0]
  inverse.multiplyQuaternions(right.quaternion,fore.quaternion).invert()
  tool.quaternion.setFromAxisAngle(xAxis,.37+.91*cock+1.11*cast).premultiply(inverse)
  tool.scale.setScalar(phase<.48?.0001:1)
}

const vertical=new T.Vector3(0,1,0),shieldAngle=new T.Quaternion().setFromAxisAngle(xAxis,1.42)
function drawBow(body,state,phase,aiming,side){
  const draw=kernel.bow_draw(phase,aiming)
  const nocked=!!kernel.bow_nocked(phase,aiming)
  // Fingers stay near the cheek through the release while the string snaps back.
  const extension=phase<.34?1-T.MathUtils.smoothstep(phase,.14,.34):draw
  const yaw=-.86*extension
  // Shoot across the saddle so the lower limb clears the horse's neck.
  body.rotation.set(0,yaw+side,0)
  if(state.draw===draw&&state.extension===extension&&state.nocked===nocked)return
  Object.assign(state,{draw,extension,nocked})
  const x=.16-.12*extension,y=.24+.28*extension,z=.42+.315*extension
  const [pull,hold,neck]=body.children
  neck.rotation.y=-yaw
  hand.set(x,y,z).applyAxisAngle(vertical,-yaw)
  pole.set(.45,-1,-.25)
  const fore=reach(hold),grip=fore.children[0]
  inverse.multiplyQuaternions(hold.quaternion,fore.quaternion).invert()
  grip.quaternion.setFromAxisAngle(vertical,-yaw).premultiply(inverse)
  const {half,brace}=grip.userData
  const [wood,bottom,top,arrow]=grip.children
  const depth=brace+(.60-brace)*draw
  const tip=brace+.11*draw
  const span=kernel.bow_half_span(half,depth-tip)
  wood.scale.set(1,span/half,tip/brace)
  bottom.position.z=top.position.z=arrow.position.z=-depth
  bottom.rotation.x=Math.atan2(depth-tip,-span)
  top.rotation.x=Math.atan2(depth-tip,span)
  // A tiny positive scale avoids singular skin transforms during release.
  arrow.scale.setScalar(nocked?1:.0001)
  if(nocked||extension>0){
    hand.set(x,y,z-brace-(.60-brace)*extension).applyAxisAngle(vertical,-yaw)
    pole.set(-1,-.65+.95*extension,-.82)
  }else{
    hand.set(-.25,-.10,.19)
    pole.set(-.45,-1,-.5)
  }
  reach(pull)
}

export function pose(node,e,ms,moving,ground,shot=node.userData.shotCycle??node.userData.shot){
  windTime.value=ms*.001
  const rider=node.userData?.rider
  if(rider){
    pose(rider,e,ms,rider.userData.mountedShooter&&moving,undefined,shot)
    if(node.userData.seat?.seated){
      const [left,right]=rider.children
      left.position.set(-.2,.88,0)
      left.rotation.set(-.35,0,-.55)
      right.position.set(.2,.88,0)
      right.rotation.set(-.35,0,.55)
      left.children[0].rotation.x=1.05
      right.children[0].rotation.x=1.05
    }
    node.userData.poseMount?.(node,e,ms,moving,ground)
    return
  }
  const body=node.children[2]
  const state=settings.get(node)
  if(state.external)dressImported(node.children.find(n=>n.isSkinnedMesh))
  // The interpolator can be within its 2 cm stop tolerance for part of a
  // server tick. Keep the planted foot until the next movement sample.
  if(moving&&e.order?.type==='move')state.walkTime=ms
  else if(!moving&&e.order?.type==='move'&&!e.order.target&&
    ms>=state.walkTime&&ms-state.walkTime<=120)moving=true
  else state.walkTime=undefined
  const phase=gait(node,e,ms,moving,state,ground)
  const firing=(e.order?.type==='attack'||e.order?.engage&&e.order.target)&&!moving
  const {gear,ranged}=node.userData
  const strike=firing?Math.max(0,Math.sin(ms*.00628))**5:0
  const labor=!moving&&!e.order?.returning&&['gather','build','repair'].includes(e.order?.type)
  if(state.level===0){
    const [lids,eyes]=body.children[2].children
    const blink=kernel.figure_blink(e.id,ms)
    lids.position.set(0,-.0092*blink,.0013*blink)
    const gaze=firing||labor?0:kernel.figure_gaze(e.id,ms)*(moving?.35:1)
    eyes.position.set(gaze*(1-blink),0,-.005*blink**6)
  }
  if(node.userData.mountedShooter){
    mountedShot(body,state.spec.unit,shot,ms,firing)
    return
  }
  const neck=body.children[2]
  if(gear==='bow'){
    const phase=shot?Math.max(0,ms-shot.time)/(shot.cycle??400):1
    drawBow(body,state,phase,!!firing,node.userData.shootAngle??0)
    // Keep the eye on target throughout the draw, even when drawBow
    // reuses the previous arm pose during a hold.
    if(node.userData.shootAngle===undefined){
      if(!firing&&phase>=1)body.rotation.x=state.lean
      neck.rotation.set(firing||phase<1?0:state.nod,firing||phase<1?-body.rotation.y:state.look,0)
    }
    return
  }
  const tool=labor&&!gear?(e.order.type!=='gather'?'hammer':e.resource==='wood'?'axe':
    ['stone','iron','gold'].includes(e.resource)?'pick':undefined):undefined
  if(state.spec.tool!==tool){
    state.spec.tool=tool
    show(node,state,state.level)
  }
  const bend=labor?.23+.21*Math.cos(ms*.007):strike*.17
  body.rotation.x=(ranged?-.035*strike:bend)+state.lean
  if(neck)neck.rotation.set(state.nod-state.lean*.72,
    moving?-.72*body.rotation.y:state.look,-.62*body.rotation.z)
  // The grip is solved in torso space. Breathing, facing, and detail
  // changes move the rig but leave these local joint rotations intact.
  if(ranged){
    const tilt=firing?(gear==='mortar'?-.48:-.06*strike):.34+(moving?.052*Math.sin(phase):0)
    if(state.tilt!==tilt||state.strike!==strike){
      aim(body.children[0],-1,tilt,strike*.061)
      aim(body.children[1],1,tilt,strike*.061)
      state.tilt=tilt
      state.strike=strike
    }
    return
  }
  for(let i=0;i<2;i++){
    const s=i?1:-1,step=moving?s*Math.sin(phase):0
    const arm=body.children[i],fore=arm.children[0]
    arm.rotation.x=-step*(gear?.27:.34)-(labor?bend*1.6:.08)-strike*.48+s*state.relax*.56
    // Flex the elbow a little after the upper arm starts its forward swing.
    fore.rotation.x=gear?-1.5:moving?-.32-.14*s*Math.sin(phase-.42):-.16-bend-s*state.relax
    if(state.spec.citizen&&!moving&&!labor&&!firing){
      // A relaxed hand drifts in towards the belt for a short pause.
      const clock=ms*.001+(e.id??0)*2.35
      const pause=Math.max(0,Math.sin(.57*clock+s*1.52))**6
      arm.rotation.x+=.165+.07*Math.sin(clock*.81+s)+.12*pause
      arm.rotation.z=s*(.12+.05*pause)
      fore.rotation.x-=.19+.83*pause
      fore.rotation.z=-s*(.07+.37*pause)
    }else if(state.spec.citizen){
      arm.rotation.z=s*.12
      fore.rotation.z=0
    }
    if(tool&&i){
      const swing=(1+Math.cos(ms*.007))*.5
      arm.rotation.x=-1.05+.95*swing
      fore.rotation.x=-1.56+1.4*swing
    }
    if(fore.children.length){
      const tool=fore.children[0]
      const polearm=gear==='spear'||gear==='pike'||gear==='halberd'
      // Keep the 1.035 m butt above the ground as the hand drops during
      // gait and combat. Tilt around the palm without moving the grip.
      const carry=moving?.6:firing?.33:0
      const swing=gear==='javelin'?strike*1.65:polearm?carry+(1.45-carry)*strike:-.45+strike*2.12
      tool.rotation.x=-fore.rotation.x-arm.rotation.x-bend+(i?swing:Math.PI/2)
    }
  }
}
