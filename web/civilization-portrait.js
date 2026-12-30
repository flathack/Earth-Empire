import * as T from 'three'
import {person,detail,pose} from './people.js'
import {releaseRig} from './rig.js'
import {kernel} from './kernel.js'
import {surface} from './garment.js'

// The world decorates its materials with a player visibility mask on the
// first sync. Keep the original fabric shader independent of that mask.
const studio=surface.clone()
studio.onBeforeCompile=surface.onBeforeCompile

export const wardrobe=choice=>choice?.preset?kernel.civ_wardrobe(choice.profile==='AoC',choice.preset):0

// A still frame on the shared renderer. Never replace the game canvas or
// keep extra WebGL contexts, render loops or skeletons for the dialog.
export function portrait(renderer,canvas,choice,team,epoch,group=0){
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(29,canvas.width/canvas.height,.1,12)
  camera.position.set(0,1.26,4.52)
  camera.lookAt(0,.92,0)
  const key=new T.DirectionalLight(0xffe6c6,2.1)
  key.position.set(-3,4,4)
  const rim=new T.DirectionalLight(0xffdaa1,2.3)
  rim.position.set(2,3,-4)
  scene.add(key,rim,new T.HemisphereLight(0xe4efff,0xb79b80,1.22))
  const {width,height}=canvas
  const target=new T.WebGLRenderTarget(width,height,{samples:4,colorSpace:T.SRGBColorSpace})
  const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha()
  const actors=[]
  try{
    const ids=[[1,3,5],[4,0,2],[7,9,11],[10,6,8]][group]
    for(const [i,id] of ids.entries()){
      const actor=person(false,team,id,'spear','villager',epoch,wardrobe(choice))
      actors.push(actor)
      actor.position.set((i-1)*.706,0,i===1?.26:0)
      actor.rotation.y=(1-i)*.49
      scene.add(actor)
      detail(actor,4)
      pose(actor,{id,type:'villager'},1430,false)
      actor.getObjectByName('figure').material=studio
    }
    renderer.setRenderTarget(target)
    renderer.setClearAlpha(0)
    renderer.render(scene,camera)
    const bytes=new Uint8Array(width*height*4)
    renderer.readRenderTargetPixels(target,0,0,width,height,bytes)
    const ctx=canvas.getContext('2d')
    const image=ctx.createImageData(width,height)
    const stride=width*4
    for(let i=0;i<height;i++)
      image.data.set(bytes.subarray(i*stride,(i+1)*stride),(height-1-i)*stride)
    ctx.putImageData(image,0,0)
  }finally{
    renderer.setRenderTarget(previous)
    renderer.setClearAlpha(alpha)
    target.dispose()
    actors.forEach(releaseRig)
  }
}
