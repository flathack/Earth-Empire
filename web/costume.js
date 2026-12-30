import {northCuts} from './north-cuts.js'
import {eastCuts} from './east-cuts.js'
import {southCuts} from './south-cuts.js'
import {BufferGeometry,Color,Float32BufferAttribute,MathUtils} from 'three'
import {finishes} from './garment.js'

// Shape the complete clothed torso together so belts, pouches and borders
// remain on the cloth. Head and hand geometry retain their own proportions.
export function tailor(geometry,fit){
  const p=geometry.attributes.position
  const {lerp,smoothstep}=MathUtils
  const [,hips,waist,chest,depth]=fit
  for(let i=0;i<p.count;i++){
    const y=p.getY(i)
    if(y>=1.48)continue
    const width=lerp(lerp(hips,waist,smoothstep(y,.82,1.02)),chest,smoothstep(y,1.04,1.32))
    const neck=smoothstep(y,1.38,1.48)
    p.setX(i,p.getX(i)*lerp(width,1,neck))
    p.setZ(i,p.getZ(i)*lerp(depth,1,neck))
  }
  geometry.computeVertexNormals()
}

// Original working garments. Period references and limitations in docs/figuren.md.
export function dress(shape,pattern,id,team,linen,level,add){
  const cloth=finishes.cloth, bronze=finishes.metal
  const female=id===3||id===4
  const hem=female?.481:.535
  const stripe=(color,y,w,r,d)=>shape(color,[[y,r,d],[y+w,r-.002,d-.001]],24,.032,cloth)
  const ochre=0xad733c, madder=0x8c3325, flax=0xdbc699
  if(pattern>=4){
    wovenCoat(add,pattern,linen,team,level,female)
    cuts[pattern]?.accessories?.({shape,level,team,female,linen,finishes})
    if(pattern===5&&female)for(const side of [-1,1])
      shape(0xb58947,[[1.31,.009,.006,side*.1,.14],[1.339,.02,.012,side*.1,.133],[1.364,.009,.007,side*.1,.126]],12,0,bronze)
    if(pattern===8){
      for(const s of [-1,1])shape(0x743c42,[[1.046,.012,.008,-.064+s*.04,.133],[1.132,.013,.012,-.069+s*.018,.16],[1.189,.012,.009,-.078,.155]],8,0,cloth)
    }
  }else if(pattern===1){
    // Pleated linen with a narrow coloured woven selvedge.
    shape(linen,[[hem,.235,.175],[hem+.06,.23,.17],[.73,.218,.165],[.83,.21,.157],[.90,.202,.16],[.963,.18,.132],[1,.17,.126]],32,.073,cloth)
    stripe(team,hem+.018,.015,.243,.184)
    stripe(ochre,hem+.04,.006,.241,.182)
    shape(flax,[[.961,.186,.143],[.987,.184,.141],[1.041,.175,.132]],24,.043,cloth)
    stripe(team,1.006,.015,.185,.142)
    shape(ochre,[[1.421,.159,.112],[1.447,.101,.091],[1.451,.071,.074]],24,0,cloth)
  }else if(pattern===2){
    // Shoulder fastenings and a folded overfall above the girdle.
    shape(linen,[[hem,.242,.18],[.69,.226,.173],[.827,.209,.154],[.905,.193,.147],[1.056,.186,.141]],30,.064,cloth)
    stripe(madder,hem+.018,.034,.25,.19)
    stripe(flax,hem+.031,.007,.251,.191)
    shape(linen,[[1.025,.17,.13],[1.043,.193,.145],[1.116,.189,.144],[1.25,.209,.154],[1.36,.213,.141],[1.427,.161,.101],[1.446,.07,.07]],26,.059,cloth)
    stripe(0x71442b,.976,.052,.208,.164)
    stripe(team,1.052,.021,.201,.154)
    for(const s of [-1,1])shape(0xb18846,[[1.387,.009,.009,s*.137,.093],[1.404,.021,.013,s*.137,.093],[1.42,.009,.009,s*.137,.086]],12,0,bronze)
  }else if(pattern===3){
    // Broad woven panel, two diagonal bands and a contrasting edge.
    shape(linen,[[.545,.238,.172],[.73,.225,.172],[.839,.215,.165],[.922,.199,.156],[1.03,.187,.142],[1.27,.207,.15],[1.377,.215,.139],[1.422,.175,.113],[1.45,.07,.075]],24,.027,cloth)
    stripe(madder,.552,.057,.243,.18)
    stripe(flax,.571,.011,.245,.182)
    stripe(team,1.008,.038,.195,.151)
    for(const s of [-1,1]){
      const rows=[]
      for(let i=0;i<=10;i++){
        const t=i/10
        rows.push([1.192+.215*t,.027,.014,s*.15*t,.153-.069*t*t])
      }
      shape(madder,rows,8,0,cloth)
    }
    if(level===0)for(let i=-4;i<=4;i++){
      const x=i*.037,z=.179*Math.sqrt(1-(x/.236)**2)
      shape(i%2?flax:0x493729,[[.619,.019,.008,x,z],[.654,.019,.008,x,z]],6,0,cloth)
    }
  }
}

// A panel follows the same curved, pleated surface as the coat underneath.
// Shared coordinates keep trim attached during shoulder and hip blending.
function wovenCoat(add,pattern,linen,team,level,female){
  const roman=pattern===4,norse=pattern===5,mongol=pattern===6
  const japan=pattern===7,korea=pattern===8,ming=pattern===9
  const cut=cuts[pattern]
  const hem=cut?.hem??(roman?.522:norse&&!female?.579:korea?.45:.49)
  const waist=korea?1.12:japan?1.027:.982
  const width=roman?.025:mongol?.128:japan?.154:korea?.042:.06
  const flare=cut?.flare??(korea?.268:japan?.226:.245)
  const rings=[
    [hem,flare,.181],[.708,.231,.173],[.822,.218,.16],[.904,.206,.155],
    [waist,.18,.137],[waist+width,.186,.142],[1.215,.201,.153],
    [1.32,.212,.149],[1.382,.205,.135],[1.42,.162,.109],[1.448,.071,.074]]
  const xyz=[],rgb=[],indices=[]
  const colors=new Map()
  function panel(low,high,left,right,dye,n,m,lift=0){
    const base=xyz.length/3
    let row=0
    const heights=new Set(Array.from({length:m+1},(_,j)=>MathUtils.lerp(low,high,j/m)))
    for(const [y] of rings)if(y>low&&y<high)heights.add(y)
    for(const [j,y] of [...heights].sort((a,b)=>a-b).entries()){
      while(row<rings.length-2&&y>rings[row+1][0])row++
      const [a,rx,rz]=rings[row],[b,sx,sz]=rings[row+1]
      const r=MathUtils.lerp(rx,sx,(y-a)/(b-a)),d=MathUtils.lerp(rz,sz,(y-a)/(b-a))
      for(let i=0;i<=n;i++){
        const angle=MathUtils.lerp(left(y),right(y),i/n)
        const folds=Math.sin(angle*14+2*y+.44*Math.sin(8*y+angle*3))+.44*Math.sin(angle*23-4*y)
        const pinch=Math.exp(-((y-waist)**2)/.012)
        const pleat=(cut?.pleat??(mongol?.007:.004))*folds*(1.15-pinch)+.004*pinch*Math.sin(y*121+folds)
          +.003*Math.sin(57*y+3*Math.sin(angle*3)+folds*.4)*Math.exp(-((y-waist-width-.06)**2)/.022)
        // Distant panels use fewer segments and need more clearance.
        const clearance=cut&&lift<=.009&&n>4?lift*(level===0?.54:.86):lift
        const extra=pleat+clearance+(cut?.drape?.(y,angle)??0)
        xyz.push((r+extra)*Math.sin(angle),y,(d+extra)*Math.cos(angle))
        const tint=dye(y,angle)
        if(!colors.has(tint))colors.set(tint,new Color(tint))
        const c=colors.get(tint),light=1+pleat*14
        rgb.push(light*c.r,light*c.g,light*c.b)
        if(j&&i){
          const k=base+j*(n+1)+i
          indices.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
        }
      }
    }
  }
  const n=[72,32,16][level],m=[44,24,16][level]
  const band=(y,h,color,lift=.009)=>panel(y,y+h,()=>-Math.PI,()=>Math.PI,()=>color,n,3,lift)
  const strip=(y,end,angle,w,color,lift=.009)=>panel(y,end,t=>angle(t)-w,t=>angle(t)+w,()=>color,4,Math.ceil(m*(end-y)),lift)
  const dark=0x43332a,cream=0xe0d4b8,gold=0xc39c56
  const base=(y,a)=>cut?.color?.(y,a,linen)??(korea&&y<waist?0x464559:linen)
  // Weave the team stripe into the bottom edge without an extra shell.
  if(cut){
    panel(hem,hem+.019,()=>-Math.PI,()=>Math.PI,()=>team,n,1)
    panel(hem+.019,1.448,()=>-Math.PI,()=>Math.PI,base,n,m)
  }else{
    panel(hem,1.448,()=>-Math.PI,()=>Math.PI,base,n,m)
    band(hem+.012,.018,team)
  }
  if(cut){
    cut.trim({band,strip,hem,waist,team,cream,gold,dark,level})
  }else if(roman){
    for(const s of [-1,1])strip(hem+.036,1.425,()=>s*.53,.069,0x853541)
    band(waist,width,dark,.016)
  }else if(norse){
    band(waist,width,dark)
    band(1.396,.026,0xb9925c,.004)
    if(female)for(const s of [-1,1])strip(1.337,1.435,()=>s*.54,.093,dark)
    else band(hem+.042,.032,0x937955)
  }else if(mongol){
    band(waist,width,0x51352c)
    for(const y of [waist+.007,waist+.105,1.396])band(y,.014,gold,y>1.3?.004:.014)
    strip(waist+width,1.419,y=>-.81+1.6*(y-1.11),.052,gold)
  }else if(japan||korea){
    const cross=y=>3.55*(y-1.318)
    strip(1.318,1.447,y=>-cross(y),.098,cream)
    strip(waist+width,1.447,cross,.108,cream,.014)
    band(waist,width,japan?0xad7742:0x713b40,.019)
    if(japan)band(waist+.063,.017,team,.024)
  }else if(ming){
    band(waist,width,0x312d29)
    band(1.402,.028,0x2d353d)
    strip(1.154,1.336,()=>0,.48,0x393a42)
    for(const y of [1.157,1.319])strip(y,y+.013,()=>0,.47,gold,.014)
    for(const s of [-1,1])strip(1.16,1.331,()=>s*.444,.032,gold,.014)
    for(const s of [-1,1])strip(1.19,1.299,y=>s*(.28-Math.abs(y-1.245)*5),.041,team,.015)
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(xyz,3))
  geo.setAttribute('color',new Float32BufferAttribute(rgb,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  add(geo,finishes.cloth)
}

// The model is shared across ages. Each cut controls the hem, flare and
// pleating as well as the woven colours. References in docs/gewaender.md.
const red=0x9b3630,blue=0x294965,green=0x32594d,purple=0x653458
const checks=(y,a)=>Math.floor(12*y)+Math.floor(12*a/Math.PI)
export const cuts={
  ...northCuts,...eastCuts,...southCuts,
  10:{ // Maya
    hem:.452,flare:.262,
    color:(y,a,c)=>y<.981?blue:y>1.18&&y<1.38&&checks(y,a)%2===0?0xc88243:c,
    trim({band,waist,cream}){
      band(waist,.065,red)
      for(const y of [.612,1.133,1.392])band(y,.021,cream)
    }
  },
  11:{ // Aztec shoulder wrap
    hem:.557,flare:.239,
    drape:(y,a)=>.012*Math.sin(16*y+4*Math.sin(a))**2*Math.max(0,y-.9),
    color:(y,a,c)=>y>1.025+.29*Math.sin(a)?0x477470:c,
    trim({strip,band,cream}){
      strip(.81,1.431,y=>2.79*(y-1.026),.089,cream,.014)
      band(.644,.041,green)
    }
  },
  12:{ // Zapotec
    hem:.482,flare:.256,
    color:(y,a,c)=>y<.899?0x60303a:c,
    trim({band,strip,cream,gold}){
      for(const s of [-1,1]){
        strip(.943,1.415,()=>s*.48,.064,gold)
        strip(.943,1.415,()=>s*.65,.024,cream)
      }
      band(.913,.042,cream)
      band(1.379,.023,gold,.013)
    }
  },
  13:{ // Asante-Akan strip weave
    hem:.437,flare:.25,
    color:(y,a,c)=>{
      const section=Math.floor(9*a/Math.PI)
      if(section%3===0)return green
      if(Math.floor(16*y+section/2)%3===0)return section%2?red:blue
      return c
    },
    trim({band,strip,dark,gold}){
      for(const y of [.527,.785,1.04,1.302])band(y,.017,dark)
      strip(.979,1.426,y=>2.9*(y-1.215),.081,gold,.014)
    }
  },
  14:{ // Ethiopian wrap
    hem:.428,flare:.258,pleat:.006,
    trim({strip,band,cream}){
      for(const y of [.507,1.371]){
        band(y,.035,green)
        band(y+.034,.011,red)
      }
      const edge=y=>2.15*(1.106-y)
      strip(.605,1.423,edge,.205,cream,.015)
      strip(.606,1.423,edge,.058,green,.02)
    }
  },
  15:{ // Meroitic cotton
    hem:.516,flare:.244,
    trim({band,strip,waist}){
      for(const y of [.578,.625,1.396])band(y,.023,blue)
      band(waist,.061,blue)
      strip(waist+.061,1.402,()=>0,.063,blue)
    }
  },
  16:{ // Achaemenid pleats
    hem:.468,flare:.269,pleat:.008,
    drape:(y,a)=>y<.98?.012*(.98-y)*Math.cos(22*a):0,
    trim({band,waist,gold,dark}){
      band(waist,.115,dark)
      for(const y of [.539,waist+.008,waist+.089,1.394])band(y,.014,gold,.016)
    }
  },
  17:{ // Scythian coat
    hem:.63,flare:.241,
    color:(y,a,c)=>y>1.05&&checks(y,a)%3===0?0x845d43:c,
    trim({band,strip,waist,dark,gold}){
      for(const side of [-1,1])strip(.668,1.431,y=>side*(.064+Math.max(0,y-1.24)*2.1),.039,gold)
      band(waist,.057,dark,.018)
    }
  },
  18:{ // Sumerian fleece
    hem:.454,flare:.271,
    drape:(y,a)=>y<.983?.015*Math.abs(Math.sin(16*a+3*y))*Math.sin(24*(y-.456))**2:0,
    color:(y,a,c)=>y<.975?0xdfd1ac:c,
    trim({band,waist,dark,level}){
      band(waist,.043,dark)
      if(level<2)for(let i=0;i<4;i++)band(.54+i*.13,.023,0xb19875)
    }
  },
  19:{ // Minoan waist panel
    hem:.586,flare:.244,
    color:(y,a,c)=>y<.978?blue:c,
    trim({band,strip,waist,gold,cream}){
      strip(.623,waist,()=>0,.34,cream)
      for(const side of [-1,1])strip(.623,waist,()=>side*.26,.044,red,.015)
      band(waist,.082,gold)
      band(waist+.028,.025,red,.014)
    }
  },
  20:{ // Phoenician dye borders
    hem:.507,flare:.241,
    trim({band,strip,waist,cream}){
      band(.565,.08,purple)
      band(.592,.013,cream,.015)
      strip(.645,1.42,()=>-.58,.12,purple)
      band(waist,.043,purple,.018)
    }
  },
  21:{ // Babylonian drape over the working tunic
    hem:.446,flare:.253,pleat:.006,
    color:(y,a,c)=>y>1.13-.27*Math.sin(a)?0xbe9d6d:c,
    trim({band,strip,gold,dark}){
      const edge=y=>3.16*(1.135-y)
      strip(.813,1.428,edge,.124,dark)
      strip(.814,1.428,edge,.052,gold,.016)
      for(const y of [.532,.592])band(y,.022,gold)
    }
  }
}
