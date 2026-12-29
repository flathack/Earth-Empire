import init,{Renderer} from './output/wasm/earth_bench.js'
import {position} from './scene.js'

// Reuse the exact vertex data and transforms of the JS backends. Only the
// moving instance matrices and camera position cross into WASM per frame.
export async function setup(canvas,batches,gpu){
  await init()
  const renderer=await Renderer.create(canvas,gpu)
  for(const {geo,matrices} of batches){
    const {position,normal,color}=geo.attributes
    const vertices=new Float32Array(position.count*9)
    for(let i=0;i<position.count;i++){
      for(const [j,attr] of [position,normal,color].entries()){
        vertices[i*9+j*3]=attr.getX(i)
        vertices[i*9+j*3+1]=attr.getY(i)
        vertices[i*9+j*3+2]=attr.getZ(i)
      }
    }
    renderer.add(vertices,matrices)
  }
  return {
    backend:renderer.adapter(),
    render(a){renderer.render(...position(batches,a),batches[2].matrices)},
    finish:()=>gpu?renderer.finish():canvas.getContext('webgl2').finish(),
    dispose:()=>renderer.free()
  }
}
