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
  const blockers=new Map(),variants=new WeakMap(),original=new WeakMap()
  const frustum=new T.Frustum(),projection=new T.Matrix4(),point=new T.Vector3()
  const line=new T.Line3(),probe=new T.Raycaster()
  const targets=[]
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
    if(count&&blockers.size)uploadRays(camera.position)
    let masked=false
    for(const [node,state] of blockers){
      fade(node,state,mode==='clear'||!!(count&&obscures(node,state,camera)))
      masked||=state.faded
    }
    if(masked&&mode==='auto')stampTargets(camera)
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
  return {update,pick,setMode:value=>{mode=value},
    add:node=>blockers.set(node,{parts:[],faded:false,outer:new T.Sphere(node.position,10),
      sphere:new T.Sphere(),box:new T.Box3(),part:new T.Box3()}),
    remove:node=>blockers.delete(node)}
}
