import {position} from './scene.js'
export async function setup(canvas,batches,gpu){
  const B=window.BABYLON
  const engine=gpu?new B.WebGPUEngine(canvas,{antialias:false}):new B.Engine(canvas,false)
  if(gpu)await engine.initAsync()
  else if(engine.webGLVersion!==2)throw Error('WebGL2 required')
  const s=new B.Scene(engine)
  s.useRightHandedSystem=true
  s.clearColor=B.Color4.FromHexString('#dce6e6ff')
  const v=B.Vector3, rgb=B.Color3.FromHexString
  const camera=new B.FreeCamera('camera',new v(0,31,35),s)
  camera.minZ=.1
  camera.maxZ=360
  camera.fov=42*Math.PI/180
  const sun=new B.DirectionalLight('sun',new v(34,-46,-22).normalize(),s)
  sun.position=new v(-34,46,22)
  sun.diffuse=rgb('#ffe6bd').toLinearSpace()
  sun.intensity=3.2
  sun.shadowMinZ=1
  sun.shadowMaxZ=150
  sun.shadowFrustumSize=72
  const sky=new B.HemisphericLight('sky',v.Up(),s)
  sky.diffuse=rgb('#f1f6ff').toLinearSpace()
  sky.groundColor=rgb('#a69578').toLinearSpace()
  sky.intensity=1.45
  const shadows=new B.ShadowGenerator(1024,sun)
  shadows.normalBias=.035
  shadows.bias=.00075
  const material=new B.PBRMaterial('paint',s)
  material.roughness=.89
  material.metallic=0
  material.backFaceCulling=false
  material.twoSidedLighting=false
  const meshes=batches.map((b,i)=>{
    const mesh=new B.Mesh('mesh'+i,s)
    const data=new B.VertexData()
    const {position,normal,color}=b.geo.attributes
    data.positions=position.array
    data.normals=normal.array
    data.indices=Uint32Array.from({length:position.count},(_,j)=>j)
    data.colors=new Float32Array(position.count*4)
    for(let j=0;j<position.count;j++)
      data.colors.set([color.getX(j),color.getY(j),color.getZ(j),1],4*j)
    data.applyToMesh(mesh)
    mesh.material=material
    mesh.receiveShadows=true
    mesh.alwaysSelectAsActiveMesh=true
    mesh.thinInstanceSetBuffer('matrix',b.matrices,16,!b.moving)
    shadows.addShadowCaster(mesh)
    return mesh
  })
  await s.whenReadyAsync()
  return {
    render(a){
      camera.position.set(...position(batches,a))
      camera.setTarget(v.Zero())
      meshes[2].thinInstanceBufferUpdated('matrix')
      engine.beginFrame()
      s.render()
      engine.endFrame()
    },
    finish:()=>gpu?engine._device.queue.onSubmittedWorkDone():canvas.getContext('webgl2').finish()
  }
}
