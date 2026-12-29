import * as T from 'three'

// A ring and a triangular facing marker for each destination, in two draws.
export function marchView(scene,height=()=>0){
  const arrows=new T.BufferGeometry()
  arrows.setAttribute('position',new T.Float32BufferAttribute([-.23,0,.5, .23,0,.5, 0,0,.92],3))
  const material=new T.MeshBasicMaterial({color:0xffe6a1,side:T.DoubleSide,depthTest:false,toneMapped:false,
    transparent:true,opacity:.91,depthWrite:false})
  const meshes=[new T.RingGeometry(.35,.43,24).rotateX(-Math.PI/2),arrows].map(shape=>{
    const mesh=new T.InstancedMesh(shape,material,200)
    mesh.frustumCulled=false
    mesh.renderOrder=10
    mesh.visible=false
    scene.add(mesh)
    return mesh
  })
  const matrix=new T.Matrix4()
  return (slots=[])=>{
    for(const mesh of meshes){
      mesh.count=Math.min(slots.length,200)
      mesh.visible=mesh.count>0
      for(let i=0;i<mesh.count;i++){
        const {x,z,facing}=slots[i]
        mesh.setMatrixAt(i,matrix.makeRotationY(facing).setPosition(x,.17+height(x,z),z))
      }
      mesh.instanceMatrix.needsUpdate=true
    }
  }
}
