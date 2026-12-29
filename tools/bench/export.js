import {readFile, writeFile} from 'node:fs/promises'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {Mesh} from 'three'
import {models} from '../../web/models.js'

// Adapt the browser factory to a local, offline Node process.
const lodge = await readFile('../../web/lodge.glb')
globalThis.ProgressEvent=class {}
globalThis.Request=class {constructor(path){if(path!=='/lodge.glb')throw Error(path)}}
globalThis.fetch=async()=>new Response(lodge)
globalThis.FileReader=class {
  async readAsArrayBuffer(blob){
    this.result=await blob.arrayBuffer()
    this.onloadend()
  }
}
const create = await models(true)
const soldier=create({id:1,type:'soldier',owner:0})
soldier.updateMatrixWorld()
const geometry=[]
soldier.traverse(child=>{
  if(child.isMesh)geometry.push(child.geometry.clone().applyMatrix4(child.matrixWorld))
})
const single=new Mesh(mergeGeometries(geometry),soldier.children[0].material)
const result=await new GLTFExporter().parseAsync(single,{binary:true})
await writeFile('soldier.glb',new Uint8Array(result))
console.log('soldier triangles',single.geometry.attributes.position.count/3)
