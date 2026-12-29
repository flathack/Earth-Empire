import * as T from 'three'
import {position} from './scene.js'

export async function setup(canvas,batches,gpu){
  const Renderer=gpu?(await import(new URL('three.webgpu.js',import.meta.resolve('three')))).WebGPURenderer:T.WebGLRenderer
  const r=new Renderer({canvas,antialias:false})
  if(gpu){
    await r.init()
    if(!r.backend.isWebGPUBackend)throw Error('WebGPU unavailable, fallback excluded')
  }
  r.shadowMap.enabled=true
  r.shadowMap.type=T.BasicShadowMap
  const camera=new T.PerspectiveCamera(42,canvas.width/canvas.height,.1,360)
  const scene=new T.Scene()
  scene.background=new T.Color(0xdce6e6)
  const sun=new T.DirectionalLight(0xffe6bd,3.2)
  sun.position.set(-34,46,22)
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  Object.assign(sun.shadow.camera,{left:-36,right:36,top:36,bottom:-36,near:1,far:150})
  sun.shadow.normalBias=.035
  sun.shadow.bias=-.0002
  scene.add(sun,new T.HemisphereLight(0xf1f6ff,0xa69578,1.45))
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.89,side:T.DoubleSide})
  const meshes=batches.map(b=>{
    const mesh=new T.InstancedMesh(b.geo,material,b.poses.length)
    mesh.instanceMatrix.array.set(b.matrices)
    mesh.frustumCulled=false
    mesh.castShadow=mesh.receiveShadow=true
    scene.add(mesh)
    return mesh
  })
  return {
    device:gpu?r.backend.device:null,
    dispose:()=>r.dispose(),
    render(a){
      camera.position.set(...position(batches,a))
      camera.lookAt(0,0,0)
      meshes[2].instanceMatrix.array.set(batches[2].matrices)
      meshes[2].instanceMatrix.needsUpdate=true
      r.render(scene,camera)
    },
    finish:()=>gpu?r.backend.device.queue.onSubmittedWorkDone():r.getContext().finish()
  }
}
