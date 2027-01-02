import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js'

// Buildings, people and units load at the same time. They share one transcoder
// and its workers, which are released as soon as the last caller is done.
const active=new Map()
export function textureLoader(renderer){
  let entry=active.get(renderer)
  if(!entry){
    const loader=new KTX2Loader().setTranscoderPath('/vendor/three/examples/jsm/libs/basis/').detectSupport(renderer)
    active.set(renderer,entry={loader,users:0})
  }
  entry.users++
  let open=true
  return {loader:entry.loader,release(){
    if(!open)return
    open=false
    if(--entry.users)return
    active.delete(renderer)
    entry.loader.dispose()
  }}
}
