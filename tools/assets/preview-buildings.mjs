// Local Compose override only. The source directory is never a static route.
import {createHash} from 'node:crypto'
import {lstat,readFile,writeFile,mkdir,rename,rm,readdir} from 'node:fs/promises'
import {join,dirname} from 'node:path'
import {spawn} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import {previewIds} from '../../web/building-assets.js'

const ktx=Buffer.from('ab4b5458203230bb0d0a1a0a','hex')
const textureName=/^\.\.\/(textures\/[A-Za-z0-9_-]+\.ktx2)$/
const levels=id=>[id,'lod1','lod2','lod3'].map(name=>id+'/'+name+'.glb')
function check(ok,message){
  if(!ok)throw new Error(message)
}
export function parseModel(bytes){
  const n=bytes.readUInt32LE(12),bin=n+28
  check(bytes.toString('ascii',0,4)==='glTF'&&bytes.readUInt32LE(4)===2&&
    bytes.readUInt32LE(8)===bytes.length&&bytes.toString('ascii',16,20)==='JSON'&&
    n%4===0&&bin<bytes.length&&bytes.toString('ascii',bin-4,bin)==='BIN\0'&&
    bytes.readUInt32LE(bin-8)===bytes.length-bin,'GLB')
  const doc=JSON.parse(bytes.toString('utf8',20,n+20))
  const size=doc.buffers?.[0]?.byteLength
  check(doc.asset?.version==='2.0'&&doc.buffers.length===1&&!('uri' in doc.buffers[0])&&
    size>0&&size<=bytes.length-bin&&size>bytes.length-bin-4&&doc.meshes?.length&&doc.images?.length,'glTF')
  for(const view of doc.bufferViews){
    const from=view.byteOffset??0
    check(view.buffer===0&&Number.isInteger(from)&&from>=0&&Number.isInteger(view.byteLength)&&
      view.byteLength>0&&from+view.byteLength<=size,'bufferView')
  }
  for(const mesh of doc.meshes)for(const p of mesh.primitives){
    check(doc.accessors[p.indices]?.count>0&&doc.accessors[p.attributes.POSITION]?.count>0,'geometry')
  }
  return {doc,bin}
}
export function texturePaths(bytes){
  const {doc}=parseModel(bytes)
  return doc.images.map(image=>{
    const path=typeof image.uri==='string'&&textureName.exec(image.uri)?.[1]
    check(path&&image.mimeType==='image/ktx2'&&!('bufferView' in image),'texture path')
    return path
  })
}
export function checkTexture(bytes){
  const levels=bytes.readUInt32LE(40)
  check(bytes.subarray(0,12).equals(ktx)&&levels>0&&levels<=16&&bytes.length>=80+24*levels,'KTX2')
  for(const i of [20,24])check(bytes.readUInt32LE(i)>0&&bytes.readUInt32LE(i)<=8192,'resolution')
  for(let i=0;i<levels;i++){
    const start=bytes.readBigUInt64LE(80+i*24),size=bytes.readBigUInt64LE(88+i*24)
    check(start>=BigInt(80+24*levels)&&size>0n&&start+size<=BigInt(bytes.length),'mipmap')
  }
}

// Skip unchanged exports without reading hundreds of MB on every poll.
async function stamp(root){
  const result=[]
  for(const dir of [...previewIds,'textures']){
    const path=join(root,dir)
    const stat=await lstat(path).catch(()=>null)
    if(!stat?.isDirectory())continue
    for(const entry of (await readdir(path)).sort()){
      if(!/\.(glb|ktx2)$/.test(entry))continue
      const file=await lstat(join(path,entry),{bigint:true})
      result.push([dir,entry,String(file.ctimeNs),String(file.size)])
    }
  }
  return JSON.stringify(result)
}
async function read(root,path){
  const file=join(root,path)
  check((await lstat(dirname(file))).isDirectory(),'directory')
  const stat=await lstat(file)
  check(stat.isFile()&&stat.size<=64*1024*1024,'file')
  return readFile(file)
}

export async function publish(root,out){
  const files=new Map(),ids=[]
  for(const id of previewIds){
    if(!await lstat(join(root,id)).catch(()=>null))continue
    const batch=new Map()
    try{
      for(const path of levels(id)){
        const bytes=await read(root,path)
        for(const texture of texturePaths(bytes)){
          if(files.has(texture)||batch.has(texture))continue
          const data=await read(root,texture)
          checkTexture(data)
          batch.set(texture,data)
        }
        batch.set(path,bytes)
      }
    }catch(error){
      console.warn('Skipping',id,error.message)
      continue
    }
    for(const [path,data] of batch)files.set(path,data)
    ids.push(id)
  }
  const hash=createHash('sha256')
  for(const [path,bytes] of files)hash.update(path).update(String(bytes.length)).update(bytes)
  const version=hash.digest('hex')
  const folder=join(out,version)
  if(!await lstat(folder).catch(()=>null)){
    const stage=join(out,'.next')
    await rm(stage,{recursive:true,force:true})
    for(const dir of [...ids,'textures'])await mkdir(join(stage,dir),{recursive:true})
    for(const [path,bytes] of files)await writeFile(join(stage,path),bytes)
    await rename(stage,folder)
  }
  const index={version,ids}
  await writeFile(join(out,'.index'),JSON.stringify(index))
  await rename(join(out,'.index'),join(out,'index.json'))
  return index
}

async function serve(){
  const root='/exports',out='web/model-preview'
  let last,previous
  async function update(){
    const next=await stamp(root)
    if(next===last)return
    const {version,ids}=await publish(root,out)
    last=next
    console.log('Local building preview:',ids.length,version.slice(0,12))
    // Keep the preceding batch for clients already fetching it.
    for(const dir of await readdir(out)){
      if(/^[a-f0-9]{64}$/.test(dir)&&dir!==version&&dir!==previous)
        await rm(join(out,dir),{recursive:true})
    }
    previous=version
  }
  await update()
  const server=spawn('/usr/local/bin/earth-web',[],{stdio:'inherit'})
  for(const event of ['SIGINT','SIGTERM'])process.on(event,()=>server.kill(event))
  server.on('exit',code=>process.exit(code??0))
  for(;;){
    await delay(5000)
    try{await update()}catch(error){console.warn('Preview update:',error.message)}
  }
}
if(import.meta.main)await serve()
