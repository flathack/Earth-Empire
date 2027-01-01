// Host only. Read trusted local exports, never execute anything from the model tree.
import {spawn} from 'node:child_process'
import {copyFile,lstat,mkdir,mkdtemp,readFile,rename,rm,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
import {previewIds} from '../../web/building-assets.js'
import {texturePaths,checkTexture} from './preview-buildings.mjs'

const files=id=>[id,'lod1','lod2','lod3'].map(name=>name+'.glb')
export async function scan(source){
  const found=new Map()
  for(const id of previewIds){
    const dir=join(source,id,'export')
    try{
      if(!(await lstat(join(source,id))).isDirectory()||!(await lstat(dir)).isDirectory())continue
      const stats=await Promise.all(files(id).map(file=>lstat(join(dir,file),{bigint:true})))
      if(stats.every(s=>s.isFile()&&s.size>28n&&s.size<=256n*1024n*1024n))
        found.set(id,stats.map(s=>s.size+':'+s.ctimeNs).join('/'))
    }catch(error){if(error.code!=='ENOENT')throw error}
  }
  return found
}
const packer=fileURLToPath(new URL('./pack-buildings.py',import.meta.url))
function encode(input,output,ktx){
  return new Promise((ok,fail)=>{
    const child=spawn(process.env.PYTHON||'python3',[packer,input,output,ktx],{stdio:'inherit'})
    child.on('error',fail)
    child.on('exit',code=>code===0?ok():fail(Error('pack-buildings.py: '+code)))
  })
}
export async function update(source,target,ktx,entries,encodeBatch=encode){
  const stage=await mkdtemp(join(target,'.pack-'))
  try{
    const input=join(stage,'in'),output=join(stage,'out')
    for(const [id] of entries){
      const dir=join(input,id,'export')
      await mkdir(dir,{recursive:true})
      for(const file of files(id))await copyFile(join(source,id,'export',file),join(dir,file))
    }
    await encodeBatch(input,output,ktx)
    const textures=new Set(),models=[]
    for(const [id] of entries)for(const file of files(id)){
      const path=join(id,file)
      for(const uri of texturePaths(await readFile(join(output,path))))textures.add(uri)
      models.push(path)
    }
    for(const uri of textures)checkTexture(await readFile(join(output,uri)))
    const now=await scan(source)
    if(entries.some(([id,key])=>now.get(id)!==key))throw Error('Export changed during packing')
    await mkdir(join(target,'textures'),{recursive:true})
    for(const [id] of entries)await mkdir(join(target,id),{recursive:true})
    for(const path of [...textures,...models])await rename(join(output,path),join(target,path))
  }finally{await rm(stage,{recursive:true,force:true})}
}

async function watch(){
  const source=resolve(process.argv[2]||'local/modelle')
  const target=resolve(process.argv[3]||join(source,'_vorschau'))
  const ktx=process.argv[4]||'ktx'
  await mkdir(target,{recursive:true})
  const cache=join(target,'.exports.json')
  const done=new Map(await readFile(cache,'utf8').then(JSON.parse,error=>{
    if(error.code!=='ENOENT')throw error
    return []
  }))
  const failed=new Map()
  async function batch(entries){
    try{await update(source,target,ktx,entries)}
    catch(error){
      if(entries.length>1){
        const half=entries.length>>1
        await batch(entries.slice(0,half))
        await batch(entries.slice(half))
      }else{
        const [id,key]=entries[0]
        console.warn(id,error.message)
        failed.set(id,key)
      }
      return
    }
    for(const [id,key] of entries)done.set(id,key)
    await writeFile(cache+'.tmp',JSON.stringify([...done]))
    await rename(cache+'.tmp',cache)
    console.log('Packed',entries.map(([id])=>id).join(', '))
  }
  let previous=new Map()
  for(;;){
    const current=await scan(source)
    const ready=[...current].filter(([id,key])=>previous.get(id)===key&&done.get(id)!==key&&failed.get(id)!==key)
    if(ready.length)await batch(ready)
    previous=current
    await delay(5000)
  }
}
if(import.meta.main)await watch()
