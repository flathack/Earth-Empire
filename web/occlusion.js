import {obstructs} from './obstruction.js'
import * as T from 'three'
import {kernel} from './kernel.js'

const mobile=new Set(['soldier','villager','priest','prophet','boat'])
export function sightButton(button,lang,change){
  const modes=['auto','clear','solid']
  const names=lang==='de'?['Automatisch','Durchsichtig','Blickdicht']:['Automatic','Transparent','Opaque']
  let index=0
  function display(){
    button.dataset.mode=modes[index]
    const next=names[(index+1)%3]
    button.title=lang==='de'?
      `Gebäude und Bäume · ${names[index]} → ${next}`:
      `Buildings and trees · ${names[index]} → ${next}`
    button.setAttribute('aria-label',button.title)
    change(modes[index])
  }
  button.onclick=()=>{index=(index+1)%3;display()}
  display()
}

// Only work with the entities already admitted to the scene. The camera
// segment ends at the unit, so buildings beyond it stay solid.
export function occlusion(onTreeChange){
  const blockers=new Map(),buildings=new Map(),treeGrid=new Map(),faded=new Map()
  const variants=new WeakMap(),original=new WeakMap()
  const frustum=new T.Frustum(),projection=new T.Matrix4(),point=new T.Vector3()
  const line=new T.Line3(),probe=new T.Raycaster()
  const targets=[]
  const CELL=64,OUTER=10
  let maxTreeTopY=-Infinity,stamp=0,allClear=false
  const cellKey=(cx,cz)=>((cx+32768)<<16)|(cz+32768)
  const width=kernel.cutaway_width(),height=kernel.cutaway_height()
  // Keep the uploaded pixels independent of WASM memory growth and other views.
  const pixels=new Float32Array(width*height)
  const mask=new T.DataTexture(pixels,width,height,T.RedFormat,T.FloatType)
  mask.needsUpdate=true
  const screen=new T.Vector2(1,1),clip=new T.Vector4()
  const clearAll={value:false}
  function stampTargets(camera){
    const address=kernel.cutaway_clear()
    const scale=camera.projectionMatrix.elements
    for(let i=0;i<count;i++){
      const target=targets[i]
      clip.set(target.x,target.y,target.z,1).applyMatrix4(projection)
      const depth=clip.w
      kernel.cutaway_stamp(clip.x/depth,clip.y/depth,depth,scale[0]/depth,scale[5]/depth)
    }
    pixels.set(new Float32Array(kernel.memory.buffer,address,pixels.length))
    mask.needsUpdate=true
  }
  function insideWindow(hit){
    clip.set(hit.x,hit.y,hit.z,1).applyMatrix4(projection)
    const col=Math.floor((clip.x/clip.w+1)*width/2)
    const row=Math.floor((clip.y/clip.w+1)*height/2)
    return col>=0&&col<width&&row>=0&&row<height&&pixels[row*width+col]>clip.w
  }
  let count=0
  let mode='auto'
  function fade(node,state,on){
    if(on===state.faded)return
    state.faded=on
    if(on)faded.set(node,state)
    else faded.delete(node)
    if(node.userData.type==='tree')onTreeChange?.()
    node.traverse(mesh=>{
      if(!mesh.isMesh||mesh===node.children.at(-1))return // selection ring
      const mat=mesh.material
      if(!on){mesh.material=original.get(mat)??mat;return}
      if(!variants.has(mat)){
        const copy=mat.clone()
        // Preserve the fog shader. A shared screen mask cuts through all
        // layers of a canopy without accumulating opacity or sorting faces.
        const key=mat.customProgramCacheKey()
        copy.customProgramCacheKey=()=>key+'-cutaway'
        copy.onBeforeCompile=(shader,renderer)=>{
          mat.onBeforeCompile(shader,renderer)
          shader.uniforms.cutawayDepth={value:mask}
          shader.uniforms.cutawayScreen={value:screen}
          shader.uniforms.cutawayAll=clearAll
          shader.fragmentShader=`uniform highp sampler2D cutawayDepth;
            uniform vec2 cutawayScreen;
            uniform bool cutawayAll;
            float cutawaySample(vec2 uv) {
              return texture2D(cutawayDepth,uv).r*gl_FragCoord.w>1.0 ? 1.0 : 0.0;
            }
            // Interpolate coverage after comparing depths. Interpolating the
            // depths themselves would open holes behind a nearer unit.
            float cutawayCoverage() {
              vec2 size=vec2(textureSize(cutawayDepth,0));
              vec2 p=gl_FragCoord.xy*size/cutawayScreen-0.5;
              vec2 f=fract(p);
              vec2 a=(floor(p)+0.5)/size;
              vec2 b=a+1.0/size;
              return mix(mix(cutawaySample(a),cutawaySample(vec2(b.x,a.y)),f.x),
                         mix(cutawaySample(vec2(a.x,b.y)),cutawaySample(b),f.x),f.y);
            }
          `+shader.fragmentShader.replace('void main() {',`void main() {
            float coverage=cutawayAll ? 1.0 : cutawayCoverage();
            float pattern=mod(floor(gl_FragCoord.x)+2.0*floor(gl_FragCoord.y),5.0);
            if(pattern>4.5-4.0*coverage) discard;`)
        }
        mat.addEventListener('dispose',()=>{copy.dispose();variants.delete(mat)})
        variants.set(mat,copy)
        original.set(copy,mat)
      }
      mesh.material=variants.get(mat)
    })
  }
  // These scratch buffers are borrowed only during this synchronous update.
  let candidates
  function uploadRays(eye){
    const address=kernel.cutaway_rays(count)
    const ends=new Float64Array(kernel.memory.buffer,address,count*3)
    for(let i=0;i<count;i++){
      const target=targets[i]
      ends[3*i]=target.x-eye.x
      ends[3*i+1]=target.y-eye.y
      ends[3*i+2]=target.z-eye.z
    }
    candidates=new Uint32Array(kernel.memory.buffer,kernel.cutaway_hits(),count)
  }
  function shortlist({center,radius},eye,first){
    return kernel.cutaway_candidates(center.x-eye.x,center.y-eye.y,center.z-eye.z,radius,first)
  }
  function obscures(node,state,camera){
    // Refit visible parts for building phases and roof detail levels.
    if(!frustum.intersectsSphere(state.outer))return false
    // A mature tree fits inside the existing ten metre sphere, for
    // either LOD. Reject clear sight lines before refitting both meshes.
    if(node.userData.type==='tree'&&!shortlist(state.outer,camera.position,true))return false
    const box=state.box.makeEmpty()
    state.parts.length=0
    node.updateWorldMatrix(true,true)
    node.traverseVisible(mesh=>{
      if(!mesh.isMesh||mesh===node.children.at(-1))return
      state.parts.push(mesh)
      if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
      box.union(state.part.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld))
    })
    if(box.isEmpty())return false
    box.getBoundingSphere(state.sphere)
    line.start.copy(camera.position)
    const n=shortlist(state.sphere,camera.position,false)
    for(let i=0;i<n;i++){
      line.end.copy(targets[candidates[i]])
      probe.far=line.distance()
      probe.set(line.start,line.delta(probe.ray.direction).normalize())
      if(!probe.ray.intersectsBox(box))continue
      for(const mesh of state.parts)if(obstructs(mesh,probe))return true
    }
    return false
  }
  function update(camera,nodes,renderer){
    clearAll.value=mode==='clear'
    renderer?.getDrawingBufferSize(screen)
    if(mode==='clear'){
      if(!allClear){
        for(const [node,state] of blockers)fade(node,state,true)
        allClear=true
      }
      return
    }
    allClear=false
    count=0
    if(mode==='auto'){
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      for(const node of nodes.values()){
        if(!node.parent||!node.visible||!mobile.has(node.userData.type))continue
        point.copy(node.position);point.y+=1.05
        if(!frustum.containsPoint(point))continue
        const i=count++
        targets[i]??=new T.Vector3()
        targets[i].copy(point)
      }
    }
    if(!count||!blockers.size){
      if(faded.size)for(const [node,state] of [...faded])fade(node,state,false)
      return
    }
    stamp++
    const eye=camera.position
    uploadRays(eye)
    for(const [node,state] of buildings){
      if(obscures(node,state,camera)){
        state.hit=stamp
        fade(node,state,true)
      }
    }
    if(treeGrid.size){
      const ex=eye.x,ey=eye.y,ez=eye.z
      for(let i=0;i<count;i++){
        const tgt=targets[i]
        let t0=0
        if(ey>maxTreeTopY){
          if(tgt.y>maxTreeTopY)continue
          const dy=ey-tgt.y
          if(dy>1e-6)t0=Math.max(0,(ey-maxTreeTopY)/dy-1e-4)
        }
        const ax=ex+(tgt.x-ex)*t0,az=ez+(tgt.z-ez)*t0
        const bx=tgt.x,bz=tgt.z
        const dx=bx-ax,dz=bz-az
        const segLen=Math.hypot(dx,dz)
        const steps=Math.max(1,Math.ceil(segLen/32))
        const pad=OUTER+segLen/(2*steps)
        for(let s=0;s<=steps;s++){
          const f=s/steps
          const px=ax+dx*f,pz=az+dz*f
          const minCx=Math.floor((px-pad)/CELL),maxCx=Math.floor((px+pad)/CELL)
          const minCz=Math.floor((pz-pad)/CELL),maxCz=Math.floor((pz+pad)/CELL)
          for(let cx=minCx;cx<=maxCx;cx++){
            for(let cz=minCz;cz<=maxCz;cz++){
              const cell=treeGrid.get(cellKey(cx,cz))
              if(!cell||cell.stamp===stamp)continue
              cell.stamp=stamp
              for(const entry of cell.items){
                const [node,state]=entry
                if(obscures(node,state,camera)){
                  state.hit=stamp
                  fade(node,state,true)
                }
              }
            }
          }
        }
      }
    }
    if(faded.size){
      for(const [node,state] of [...faded]){
        if(state.hit!==stamp)fade(node,state,false)
      }
      if(faded.size)stampTargets(camera)
    }
  }
  function pick(hits,limit){
    let front
    for(const {object,distance,point} of hits){
      if(distance>limit)break
      if(!object.visible&&!object.isSkinnedMesh)continue
      let root=object
      while(root&&!root.userData.id)root=root.parent
      if(!root)continue
      front??=root
      if(mobile.has(root.userData.type))return root
      if(!blockers.get(root)?.faded||mode==='auto'&&point&&!insideWindow(point))break
    }
    return front
  }
  function add(node){
    const state={parts:[],faded:false,hit:0,outer:new T.Sphere(node.position,OUTER),
      sphere:new T.Sphere(),box:new T.Box3(),part:new T.Box3(),cellKey:null}
    blockers.set(node,state)
    if(node.userData.type==='tree'){
      const key=cellKey(Math.floor(node.position.x/CELL),Math.floor(node.position.z/CELL))
      state.cellKey=key
      let cell=treeGrid.get(key)
      if(!cell){cell={stamp:0,items:[]};treeGrid.set(key,cell)}
      cell.items.push([node,state])
      if(node.position.y+OUTER>maxTreeTopY)maxTreeTopY=node.position.y+OUTER
    }else{
      buildings.set(node,state)
    }
    if(allClear)fade(node,state,true)
  }
  function remove(node){
    const state=blockers.get(node)
    if(!state)return
    blockers.delete(node)
    faded.delete(node)
    if(state.cellKey!==null){
      const cell=treeGrid.get(state.cellKey)
      if(cell){
        const idx=cell.items.findIndex(entry=>entry[0]===node)
        if(idx>=0){
          cell.items[idx]=cell.items[cell.items.length-1]
          cell.items.pop()
        }
        if(!cell.items.length)treeGrid.delete(state.cellKey)
      }
    }else{
      buildings.delete(node)
    }
  }
  return {update,pick,setMode:value=>{mode=value},add,remove}
}
