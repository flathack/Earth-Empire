import {hasRiver,worldSize} from './terrain-rules.js'

// The eight choices come from the reference menus. Spacing, rank widths
// and ring capacity are river-scenario tuning (docs/recherche/bewegung.md).
export const formations=['short','long','loose','staggered','deep','shallow','circle','outward']
const gap=1.7

function ranks(count,kind,bridge){
  const step=kind==='loose'?2.2:gap
  const wide=kind==='long'||kind==='staggered'
  const columns=Math.min(bridge?6:count,Math.ceil(Math.sqrt(count*(wide?2:1))))
  const slots=[]
  for(let row=0;slots.length<count;row++){
    const width=kind==='deep'?1+row:kind==='shallow'?1+2*row:columns
    const n=Math.min(width,count-slots.length)
    // Keep an incomplete bridge rank in the same lanes as the full ranks.
    const offset=bridge?Math.floor((columns-n)/2)-(columns-1)/2:
      -(n-1)/2+(kind==='staggered'&&row%2 ? 0.5 : 0)
    for(let i=0;i<n;i++)slots.push({x:(i+offset)*step,z:-row*step})
  }
  const midX=(Math.min(...slots.map(s=>s.x))+Math.max(...slots.map(s=>s.x)))/2
  const midZ=slots.at(-1).z/2
  for(const s of slots){s.x-=midX;s.z-=midZ}
  return slots
}

function rings(count,outward){
  // Add roughly 2π seats per extra ring. The chord, not the arc length,
  // sets the minimum separation between neighbours on a small circle.
  const total=Math.ceil(count/44)
  const base=Math.floor(count/total)-3*(total-1)
  const slots=[]
  let radius=0
  for(let i=0;i<total;i++){
    const n=base+6*i+(i>=total-count%total?1:0)
    radius=Math.max(radius+(i?gap:0),gap/(2*Math.sin(Math.PI/n)))
    for(let j=0;j<n;j++){
      const a=2*Math.PI*j/n
      slots.push({x:radius*Math.sin(a),z:radius*Math.cos(a),angle:outward?a:0})
    }
  }
  return slots
}

// 0 faces +Z. Positive angles turn towards +X. Translate the whole shape
// to fit its bank, never clamp individual slots into each other.
export function layout(count,x,z,kind='short',heading=0,settings){
  if(!Number.isInteger(count)||count<0||count>200)throw new RangeError('formation count')
  if(!count)return []
  if(count===1)return [{x,z,facing:heading}]
  const half=worldSize(settings)/2,river=hasRiver(settings),bridge=river&&Math.abs(z)<4
  const slots=bridge?ranks(count,'short',true):
    kind==='circle'||kind==='outward'?rings(count,kind==='outward'):ranks(count,kind,false)
  const sin=bridge?0:Math.sin(heading),cos=bridge?1:Math.cos(heading)
  const edge=bridge?4.95:half
  let left=-Infinity,right=Infinity,low=-Infinity,high=Infinity
  for(const s of slots){
    const dx=s.x*cos+s.z*sin,dz=s.z*cos-s.x*sin
    s.x=dx;s.z=dz
    left=Math.max(left,-edge-dx)
    right=Math.min(right,edge-dx)
    low=Math.max(low,(river&&z>=4?4:-half)-dz)
    high=Math.min(high,(river&&z<=-4?-4:half)-dz)
  }
  // Leave room for rounding on the final addition (e.g. 3.9999999999999996
  // would be flagged as water by the server's strict river boundary).
  const margin=1e-10
  x=Math.max(left+margin,Math.min(right-margin,x))
  z=Math.max(low+margin,Math.min(high-margin,z))
  return slots.map(s=>({x:x+s.x,z:z+s.z,facing:heading+(s.angle??0)}))
}
