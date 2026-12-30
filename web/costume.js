import {MathUtils} from 'three'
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
export function dress(shape,pattern,id,team,linen,level){
  const cloth=finishes.cloth, bronze=finishes.metal
  const female=id===3||id===4
  const hem=female?.481:.535
  const stripe=(color,y,w,r,d)=>shape(color,[[y,r,d],[y+w,r-.002,d-.001]],24,.032,cloth)
  const ochre=0xad733c, madder=0x8c3325, flax=0xdbc699
  if(pattern===1){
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
