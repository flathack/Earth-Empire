import * as T from 'three'
import {kernel} from './kernel.js'

export function surfaceLayers(ptr){
  const side=256,size=side*side*4
  function layer(i){
    // Detach from the WASM heap before memory growth invalidates the buffer.
    const bytes=new Uint8Array(kernel.memory.buffer,ptr+i*size,size).slice()
    const texture=new T.DataTexture(bytes,side,side)
    texture.wrapS=texture.wrapT=T.RepeatWrapping
    texture.generateMipmaps=true
    texture.magFilter=T.LinearFilter
    texture.minFilter=T.LinearMipmapLinearFilter
    texture.anisotropy=4
    texture.needsUpdate=true
    return texture
  }
  const orm=layer(2)
  return {map:layer(0),normalMap:layer(1),roughnessMap:orm,aoMap:orm,vertexColors:true,side:T.DoubleSide}
}
