import * as T from 'three'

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
export function occlusion(){
  const blockers=new Map(),variants=new WeakMap(),original=new WeakMap()
  const frustum=new T.Frustum(),projection=new T.Matrix4(),point=new T.Vector3()
  const line=new T.Line3(),nearest=new T.Vector3(),probe=new T.Raycaster(),hits=[]
  const targets=[]
  let count=0
  let mode='auto'
  function fade(node,state,on){
    if(on===state.faded)return
    state.faded=on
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
          shader.fragmentShader=shader.fragmentShader.replace('void main() {',`void main() {
            if(mod(floor(gl_FragCoord.x)+2.0*floor(gl_FragCoord.y), 5.0)>0.5) discard;`)
        }
        mat.addEventListener('dispose',()=>{copy.dispose();variants.delete(mat)})
        variants.set(mat,copy)
        original.set(copy,mat)
      }
      mesh.material=variants.get(mat)
    })
  }
  function obscures(node,state,camera){
    // Refit visible parts for building phases and roof detail levels.
    if(!frustum.intersectsSphere(state.outer))return false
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
    const {center,radius}=state.sphere
    line.start.copy(camera.position)
    for(let i=0;i<count;i++){
      line.end.copy(targets[i])
      if(line.closestPointToPoint(center,true,nearest).distanceToSquared(center)>radius*radius)continue
      probe.far=line.distance()
      probe.set(line.start,line.delta(probe.ray.direction).normalize())
      if(!probe.ray.intersectsBox(box))continue
      hits.length=0
      for(const mesh of state.parts){
        mesh.raycast(probe,hits)
        if(hits.length)return true
      }
    }
    return false
  }
  function update(camera,nodes){
    count=0
    if(mode==='auto'){
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      for(const node of nodes.values()){
        if(!node.parent||!mobile.has(node.userData.type))continue
        point.copy(node.position);point.y+=1.05
        if(!frustum.containsPoint(point))continue
        const i=count++
        targets[i]??=new T.Vector3()
        targets[i].copy(point)
      }
    }
    for(const [node,state] of blockers)
      fade(node,state,mode==='clear'||!!(count&&obscures(node,state,camera)))
  }
  function pick(hits,limit){
    let front
    for(const {object,distance} of hits){
      if(distance>limit)break
      if(!object.visible&&!object.isSkinnedMesh)continue
      let root=object
      while(root&&!root.userData.id)root=root.parent
      if(!root)continue
      front??=root
      if(mobile.has(root.userData.type))return root
      if(!blockers.get(root)?.faded)break
    }
    return front
  }
  return {update,pick,setMode:value=>{mode=value},
    add:node=>blockers.set(node,{parts:[],faded:false,outer:new T.Sphere(node.position,10),
      sphere:new T.Sphere(),box:new T.Box3(),part:new T.Box3()}),
    remove:node=>blockers.delete(node)}
}
