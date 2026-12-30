import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// The nock is the local origin. Supply a separate copy to the skinned rig
// and to the flight pool, which rotates the shaft around its centre.
export function arrowGeometry(){
  const parts=[]
  function add(shape,colour){
    const c=new T.Color(colour),rgb=new Float32Array(shape.attributes.position.count*3)
    for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i)
    shape.setAttribute('color',new T.BufferAttribute(rgb,3))
    parts.push(shape)
  }
  add(new T.CylinderGeometry(.008,.009,.675,7).translate(0,.3375,0),0x795b43)
  add(new T.ConeGeometry(.022,.068,6).scale(1,1,.45).translate(0,.689,0),0x586069)
  for(let i=0;i<3;i++){
    const vane=new T.BoxGeometry(.003,.084,.019).translate(0,.061,.016)
    const p=vane.attributes.position
    for(let j=0;j<p.count;j++)if(p.getZ(j)>.02)p.setY(j,p.getY(j)-.016)
    add(vane.rotateY(i*Math.PI*2/3),0xe4dbba)
  }
  return mergeGeometries(parts).deleteAttribute('uv')
}
