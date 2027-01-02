import * as T from 'three'
import {kernel,floatView} from './kernel.js'
import {worldSize} from './terrain-rules.js'

// Landmarks of terrain revision 7. Rust owns their shape and the paths
// around them. The client only adds surfaces, water, lava and smoke.
export const MOUNTAIN=0,VOLCANO=1,MESA=2
const ROW=12,WALL=3.5
export function landmarks(settings){
  worldSize(settings)
  const count=kernel.terrain_features()
  const rows=floatView(kernel.terrain_feature_ptr(),ROW*count).slice()
  return Array.from({length:count},(_,i)=>{
    const [shape,x,z,reach,radius,rise,top,first,second,px,pz,fall]=rows.subarray(ROW*i,ROW*(i+1))
    return {index:i,shape,x,z,reach,radius,rise,top,ramps:[first,second],
      fall:Number.isNaN(fall)?null:{angle:fall,edge:kernel.terrain_feature_edge(i,fall),x:px,z:pz}}
  })
}

// Replace the coarse cells under a landmark with a finer mesh. Its border
// lies on the coarse edges, so there are no gaps and no overlapping faces.
export function refine(bed,n,cell,list,lite,height,paint){
  const half=bed.parameters.widthSegments/2,stride=n+1,owner=new Int16Array(n*n).fill(-1)
  const source=bed.attributes,patches=[]
  const inner=(n-32)/2
  for(const f of list){
    // Smooth slopes need fewer samples than a rock wall.
    const parts=f.shape===MESA?(lite?2:cell>5?4:3):lite?1:2
    if(parts===1)continue
    const reach=f.reach+cell,slot=patches.length
    const range=v=>[Math.max(half-inner,Math.floor((v-reach)/cell)+half),Math.min(half+inner,Math.ceil((v+reach)/cell)+half)]
    const [i0,i1]=range(f.x),[j0,j1]=range(f.z)
    for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++){
      const u=(i-half+.5)*cell-f.x,v=(j-half+.5)*cell-f.z
      if(owner[j*n+i]<0&&Math.hypot(u,v)<reach)owner[j*n+i]=slot
    }
    patches.push({feature:f,parts,i0,i1,j0,j1})
  }
  if(!patches.length)return {patches,groundAt:null}
  const index=bed.index.array,kept=[]
  for(let k=0;k<n*n;k++)if(owner[k]<0)for(let j=0;j<6;j++)kept.push(index[6*k+j])
  bed.setIndex(kept)
  const names=Object.keys(source).filter(name=>name!=='uv')
  for(const [slot,p] of patches.entries()){
    const {parts,i0,i1,j0,j1}=p,w=(i1-i0)*parts+1,d=(j1-j0)*parts+1
    const at=new Int32Array(w*d).fill(-1),heights=new Float32Array(w*d),data=Object.fromEntries(names.map(name=>[name,[]])),edge=[]
    const mine=(i,j)=>i>=i0&&i<i1&&j>=j0&&j<j1&&owner[j*n+i]===slot
    let count=0
    for(let r=0;r<d;r++)for(let q=0;q<w;q++){
      const ci=i0+Math.floor(q/parts),cj=j0+Math.floor(r/parts),a=q%parts,b=r%parts
      const cells=[[ci,cj]]
      if(!a)cells.push([ci-1,cj])
      if(!b)cells.push([ci,cj-1])
      if(!a&&!b)cells.push([ci-1,cj-1])
      const inside=cells.filter(([i,j])=>mine(i,j)).length
      if(!inside)continue
      const k=r*w+q
      at[k]=count++
      if(inside<cells.length){
        // Interpolate every attribute along the coarse edge.
        const from=cj*stride+ci,to=a?from+1:b?from+stride:from,t=(a||b)/parts
        for(const name of names){
          const attribute=source[name]
          for(let c=0;c<attribute.itemSize;c++)
            data[name].push(attribute.array[from*attribute.itemSize+c]*(1-t)+attribute.array[to*attribute.itemSize+c]*t)
        }
        edge.push(at[k])
        heights[k]=data.position.at(-2)
        continue
      }
      const x=(ci-half+a/parts)*cell,z=(cj-half+b/parts)*cell,y=height(x,z)
      heights[k]=y
      data.position.push(x,y,z)
      data.normal.push(0,1,0)
      paint(x,z,y,data.color,data.terrainZone)
    }
    const faces=[]
    for(let r=0;r<d-1;r++)for(let q=0;q<w-1;q++){
      if(!mine(i0+Math.floor(q/parts),j0+Math.floor(r/parts)))continue
      const k=r*w+q,a=at[k],b=at[k+w],c=at[k+w+1],e=at[k+1]
      faces.push(a,b,e,b,c,e)
    }
    const geometry=new T.BufferGeometry()
    for(const name of names)geometry.setAttribute(name,new T.Float32BufferAttribute(data[name],source[name].itemSize))
    geometry.setIndex(faces)
    const border=edge.map(i=>data.normal.slice(3*i,3*i+3))
    geometry.computeVertexNormals()
    edge.forEach((i,k)=>geometry.attributes.normal.setXYZ(i,...border[k]))
    Object.assign(p,{geometry,heights,w})
  }
  function groundAt(x,z){
    const i=Math.floor(x/cell)+half,j=Math.floor(z/cell)+half
    if(i<0||j<0||i>=n||j>=n||owner[j*n+i]<0)return null
    const {parts,i0,j0,w,heights}=patches[owner[j*n+i]]
    const u=(x/cell+half-i0)*parts,v=(z/cell+half-j0)*parts
    const q=Math.floor(u),r=Math.floor(v),k=r*w+q
    return kernel.ground_triangle(u-q,v-r,heights[k],heights[k+1],heights[k+w],heights[k+w+1])
  }
  return {patches,groundAt}
}

// World-aligned billboards in a mesh whose instances only move and scale.
const faceCamera='transformed=vec3(transformed.xy*puffSize,0.)*mat3(modelViewMatrix)/length(modelViewMatrix[0].xyz);'
function puffs(count,colour,opacity,clock,glow=false){
  const geometry=new T.PlaneGeometry(2,2),phase=new Float32Array(count*2)
  for(let i=0;i<count;i++){phase[2*i]=i/count;phase[2*i+1]=(i*.618)%1}
  geometry.setAttribute('phase',new T.InstancedBufferAttribute(phase,2))
  const material=new T.MeshBasicMaterial({color:colour,transparent:true,depthWrite:false,opacity,
    blending:glow?T.AdditiveBlending:T.NormalBlending})
  return {geometry,material,clock}
}
function plume({geometry,material,clock},key,travel,coverage){
  material.customProgramCacheKey=()=>'landmark-'+key
  material.onBeforeCompile=shader=>{
    shader.uniforms.elapsed=clock
    shader.vertexShader='attribute vec2 phase; uniform float elapsed; varying vec2 puffUV; varying float puffAge;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        puffUV=position.xy;
        float puffSize=1.;
        ${travel}
        vec3 drift=vec3(path);
        ${faceCamera}
        transformed+=drift;`)
    shader.fragmentShader='varying vec2 puffUV; varying float puffAge;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        float puffEdge=1.-smoothstep(.15,1.,length(puffUV));
        ${coverage}
        diffuseColor.a*=puffEdge*puffEdge;`)
  }
}

function instances(part,places){
  const mesh=new T.InstancedMesh(part.geometry,part.material,places.length),pose=new T.Object3D()
  places.forEach(([x,y,z],i)=>{
    pose.position.set(x,y,z)
    pose.updateMatrix()
    mesh.setMatrixAt(i,pose.matrix)
  })
  mesh.computeBoundingSphere()
  mesh.boundingSphere.radius+=60
  mesh.renderOrder=3
  return mesh
}

// Falling water. U crosses the sheet, V counts seconds of free fall.
function fallMaterial(grain,clock,frozen){
  const material=new T.MeshStandardMaterial({color:frozen?0xa9cfe4:0xd9eef3,transparent:true,depthWrite:false,
    side:T.DoubleSide,roughness:frozen?.22:.5})
  material.customProgramCacheKey=()=>'waterfall'+(frozen?'-frozen':'')
  material.onBeforeCompile=shader=>{
    shader.uniforms.grain={value:grain}
    shader.uniforms.elapsed=clock
    shader.vertexShader='varying vec2 sheet;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsheet=uv;')
    shader.fragmentShader='varying vec2 sheet; uniform sampler2D grain; uniform float elapsed;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        float pace=elapsed*${frozen?'.03':'.62'};
        float threads=texture2D(grain,vec2(sheet.x*.83,sheet.y*.075-pace*.14)).r;
        float drops=texture2D(grain,vec2(sheet.x*1.9+.3,sheet.y*.21-pace*.37)).g;
        float body=smoothstep(.28,.66,.62*threads+.5*drops);
        float side=smoothstep(0.,.16,sheet.x)*smoothstep(1.,.84,sheet.x);
        diffuseColor.rgb*=.62+.62*body;
        diffuseColor.a=side*mix(${frozen?'.78':'.42'},1.,body)*smoothstep(0.,.05,sheet.y);
      `)
  }
  return material
}
function poolMaterial(grain,clock,frozen,round){
  const material=new T.MeshStandardMaterial({color:frozen?0x8fb9cc:0x2f6d70,transparent:true,roughness:frozen?.35:.24})
  material.customProgramCacheKey=()=>'landmark-pool'+(frozen?'-frozen':'')+(round?'-round':'')
  material.onBeforeCompile=shader=>{
    shader.uniforms.grain={value:grain}
    shader.uniforms.elapsed=clock
    shader.vertexShader='varying vec2 poolUV; varying vec2 poolLocal;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\npoolLocal=uv;poolUV=position.xz;')
    shader.fragmentShader='varying vec2 poolUV; varying vec2 poolLocal; uniform sampler2D grain; uniform float elapsed;\n'+shader.fragmentShader
      .replace('#include <normal_fragment_maps>',`
        vec2 ripple=texture2D(grain,poolUV*.11+elapsed*vec2(.021,-.034)).rg+texture2D(grain,poolUV*.27-elapsed*vec2(.03,.017)).gr-1.;
        // Rings run outwards from the point where the water lands.
        float away=length(poolLocal);
        ripple+=.35*normalize(poolLocal+.001)*sin(away*9.-elapsed*5.)*exp(-away*.45);
        normal=normalize(normal+mat3(viewMatrix)*vec3(ripple.x,0.,ripple.y)*${frozen?'.05':'.34'});
        float foam=exp(-away*.62)*smoothstep(.25,.62,.5+ripple.x*.7+ripple.y*.5+.3*exp(-away*.5));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.94,.95),foam);
        diffuseColor.a=mix(${frozen?'.93':'.8'},1.,foam);
        ${round?`// No hollow cuts the shore on a globe. Draw an uneven one.
        float bay=atan(poolUV.y,poolUV.x),shore=length(poolUV)*(1.05+.1*sin(bay*3.+1.)+.06*sin(bay*5.+ripple.x)+.03*sin(bay*11.));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.16,.10),.7*smoothstep(8.2,9.8,shore));
        diffuseColor.a*=1.-smoothstep(9.4,11.,shore);`:''}
      `)
  }
  return material
}

function ribbon(rows){
  // Each row is [centre, half width vector, v]. Seven columns bulge outwards.
  const xyz=[],uv=[],index=[],columns=6
  rows.forEach(([centre,across,out,v],i)=>{
    for(let j=0;j<=columns;j++){
      const u=j/columns,s=2*u-1,bulge=.35*(1-s*s)
      xyz.push(centre.x+across.x*s+out.x*bulge,centre.y+out.y*bulge,centre.z+across.z*s+out.z*bulge)
      uv.push(u,v)
      if(i&&j){
        const k=i*(columns+1)+j
        index.push(k-columns-2,k-1,k-columns-1,k-columns-1,k-1,k)
      }
    }
  })
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

const mistRise=`
  puffAge=fract(elapsed*.23+phase.x);
  float turn=phase.y*6.283;
  puffSize=.7+2.3*puffAge;
  vec3 path=vec3(cos(turn)*(.6+2.6*puffAge),.2+3.1*puffAge,sin(turn)*(.6+2.6*puffAge));`
const smokeRise=`
  puffAge=fract(elapsed*.021+phase.x);
  float turn=phase.y*6.283+elapsed*.05;
  puffSize=3.4+15.*puffAge;
  vec3 path=vec3(cos(turn)*(2.+4.*puffAge)+24.*puffAge*puffAge,1.+44.*puffAge,sin(turn)*(2.+4.*puffAge)+9.*puffAge*puffAge);`
const sparkRise=`
  puffAge=fract(elapsed*.27+phase.x);
  float turn=phase.y*39.;
  puffSize=.17*(1.-.6*puffAge);
  float throwing=5.+6.*fract(phase.y*7.);
  vec3 path=vec3(cos(turn)*throwing*puffAge,26.*puffAge*(1.15-puffAge)*(.5+.5*phase.y)+1.,sin(turn)*throwing*puffAge);`

// Lava, smoke, waterfalls, pools and icicles, all animated by one clock.
export function dressLandmarks(scene,list,{climate,height,grain,clock,lite}){
  const frozen=climate===1,random=draw(list.length+climate*17)
  const falls=list.filter(f=>f.fall),peaks=list.filter(f=>f.shape===VOLCANO)
  const added=[]
  const add=mesh=>{scene.add(mesh);added.push(mesh);return mesh}
  if(falls.length){
    const sheet=fallMaterial(grain,clock,frozen),water=poolMaterial(grain,clock,frozen,!!falls[0].edgeAt),mist=[],ice=[]
    for(const f of falls){
      const {angle,edge,x:px,z:pz}=f.fall,c=Math.cos(angle),s=Math.sin(angle)
      const bed=height(px,pz),level=f.edgeAt?.14:Math.min(bed+.75,...Array.from({length:12},(_,i)=>height(px+11.5*Math.cos(i*Math.PI/6),pz+11.5*Math.sin(i*Math.PI/6))-.16))
      const point=(d,y)=>new T.Vector3(f.x+c*d,y,f.z+s*d)
      const lip=edge-1.2,crown=height(f.x+c*lip,f.z+s*lip)+.3
      const brook=[]
      for(let d=2;d<=lip;d+=1.5){
        const p=point(d,height(f.x+c*d,f.z+s*d)+.27),w=.5+1.1*Math.min(1,d/12)
        brook.push([p,new T.Vector3(-s*w,0,c*w),new T.Vector3(),d*.55])
      }
      brook.push([point(lip,crown),new T.Vector3(-s*1.6,0,c*1.6),new T.Vector3(),lip*.55])
      const stream=new T.Mesh(ribbon(brook),sheet)
      stream.receiveShadow=true
      stream.name='brook'
      add(stream)
      for(const depth of lite?[0]:[0,.55]){
        const rows=[],flight=WALL+4.1-depth
        for(let i=0;i<=14;i++){
          const t=i/14,w=(1.6+1.3*t)*(1-.18*depth)
          rows.push([point(lip+flight*t,crown-(crown-level)*t*t),new T.Vector3(-s*w,0,c*w),
            new T.Vector3(c*(1-.5*t),.6,s*(1-.5*t)),lip*.55+depth*3+4*t])
        }
        const fall=new T.Mesh(ribbon(rows),sheet)
        fall.name='waterfall'
        fall.receiveShadow=true
        fall.renderOrder=2
        add(fall)
      }
      const shape=new T.CircleGeometry(11.5,40).rotateX(-Math.PI/2),landing=point(lip+WALL+4.1,level)
      const pool=new T.Mesh(shape,water),uv=shape.attributes.uv,at=shape.attributes.position
      for(let i=0;i<uv.count;i++)uv.setXY(i,px+at.getX(i)-landing.x,pz+at.getZ(i)-landing.z)
      pool.position.set(px,level,pz)
      pool.receiveShadow=true
      pool.renderOrder=1
      pool.name='waterfall-pool'
      add(pool)
      if(!frozen)for(let i=0;i<(lite?6:16);i++)mist.push([landing.x,landing.y,landing.z])
      else for(let i=0;i<54;i++){
        const side=(i-26.5)*.42+random()*.3,a=angle+side/edge,d=(f.edgeAt?.(a)??kernel.terrain_feature_edge(f.index,a))+.35
        ice.push([f.x+Math.cos(a)*d,f.top-.1-.2*random(),f.z+Math.sin(a)*d,.16+.3*random(),(1.2+4.8*random())*Math.max(.3,1-Math.abs(side)/13)])
      }
    }
    if(mist.length){
      const part=puffs(mist.length,0xe8f4f4,.34,clock)
      plume(part,'mist',mistRise,'diffuseColor.a*=sin(puffAge*3.1416);')
      add(instances(part,mist)).name='waterfall-mist'
    }
    if(ice.length){
      const spike=new T.ConeGeometry(1,1,7).rotateX(Math.PI).translate(0,-.5,0)
      const mesh=new T.InstancedMesh(spike,new T.MeshStandardMaterial({color:0xb9dcec,roughness:.18,metalness:.05}),ice.length)
      const pose=new T.Object3D()
      ice.forEach(([x,y,z,r,l],i)=>{
        pose.position.set(x,y,z);pose.scale.set(r,l,r);pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix)
      })
      mesh.castShadow=mesh.receiveShadow=true
      mesh.name='icicles'
      add(mesh)
    }
  }
  if(peaks.length){
    const lava=new T.MeshBasicMaterial({color:0xffffff})
    lava.customProgramCacheKey=()=>'lava-lake'
    lava.onBeforeCompile=shader=>{
      shader.uniforms.grain={value:grain}
      shader.uniforms.elapsed=clock
      shader.vertexShader='varying vec2 lakeUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nlakeUV=position.xz;')
      shader.fragmentShader='varying vec2 lakeUV; uniform sampler2D grain; uniform float elapsed;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',`
          vec2 swirl=texture2D(grain,lakeUV*.021+elapsed*vec2(.004,-.003)).rg-.5;
          float crust=texture2D(grain,lakeUV*.05+swirl*.6-elapsed*.005).r;
          float heat=smoothstep(.62,.36,crust)*(.8+.2*sin(elapsed*1.4+crust*21.));
          diffuseColor.rgb=mix(vec3(.17,.02,.008),vec3(1.9,.52,.06),heat)+vec3(1.1,.9,.3)*pow(heat,6.);
        `)
    }
    const smoke=[],sparks=[]
    for(const f of peaks){
      const level=height(f.x,f.z)+2.2
      const lake=new T.Mesh(new T.CircleGeometry(12,40).rotateX(-Math.PI/2),lava)
      lake.position.set(f.x,level,f.z)
      lake.name='lava-lake'
      add(lake)
      for(let i=0;i<(lite?10:30);i++)smoke.push([f.x,level+3,f.z])
      for(let i=0;i<(lite?0:22);i++)sparks.push([f.x,level,f.z])
    }
    const part=puffs(smoke.length,0x5b544f,.27,clock)
    plume(part,'smoke',smokeRise,`
      diffuseColor.rgb=mix(vec3(.62,.25,.1),diffuseColor.rgb,smoothstep(.0,.14,puffAge));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.45,.44,.43),puffAge);
      diffuseColor.a*=smoothstep(0.,.07,puffAge)*(1.-puffAge);`)
    add(instances(part,smoke)).name='volcano-smoke'
    if(sparks.length){
      const glow=puffs(sparks.length,0xff8a2a,1,clock,true)
      plume(glow,'sparks',sparkRise,'diffuseColor.a*=1.-puffAge;')
      add(instances(glow,sparks)).name='volcano-sparks'
    }
  }
  return added
}

function draw(seed){
  let state=seed*7919+13
  return ()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
}
