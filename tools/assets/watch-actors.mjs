// Host only. Keep raw exports, staging and the change cache outside the web root.
import {spawn} from 'node:child_process'
import {createHash,randomUUID} from 'node:crypto'
import {chmod,copyFile,link,lstat,mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {parseModel,checkTexture} from './preview-buildings.mjs'

const kinds={figuren:['figur.json','pack-figures.py'],einheiten:['einheit.json','pack-units.py']}
const textures=id=>['color','normal','surface'].map(kind=>id+'-'+kind+'.ktx2')
const input=(kind,id)=>[id+'.glb',...(kind==='figuren'?[]:['lod1.glb','lod2.glb']),kinds[kind][0]]
const output=(kind,id)=>[id+'.glb',...(kind==='figuren'?textures(id):[])]
const missing=e=>{if(e.code!=='ENOENT')throw e;return null}
const stat=file=>lstat(file,{bigint:true}).catch(missing)
const json=async file=>JSON.parse(await readFile(file,'utf8').catch(missing))??{}
function check(value,msg){if(!value)throw Error(msg)}

export async function scan(source){
  const found=new Map()
  for(const entry of await readdir(source,{withFileTypes:true})){
    const id=entry.name,dir=join(source,id,'export')
    if(!entry.isDirectory()||!/^[a-zA-Z0-9-]+$/.test(id)||id.startsWith('probe-')||!(await stat(dir))?.isDirectory())continue
    for(const kind of Object.keys(kinds)){
      if(!(await stat(join(dir,kinds[kind][0]))))continue
      const files=await Promise.all(input(kind,id).map(name=>stat(join(dir,name))))
      if(files.every(f=>f?.isFile()&&f.size>0n&&f.size<=256n*1024n*1024n))
        found.set(kind+'/'+id,files.map(f=>f.size+':'+f.ctimeNs).join('/'))
    }
  }
  return found
}

export async function validate(dir,kind,id,count){
  const human=kind==='figuren'
  const counts=human?count:[count]
  check(Array.isArray(counts)&&counts.length===(human?3:1)&&counts.every(n=>Number.isSafeInteger(n)&&n>0),'triangle count')
  const bytes=await readFile(join(dir,id+'.glb'))
  const {doc,bin}=parseModel(bytes)
  const names=doc.nodes.map(n=>n.name)
  for(let i=0;i<3;i++)check(names.some(n=>human?n==='lod'+i:n?.startsWith('lod'+i+'_')),'LOD '+i)
  if(human){
    check(doc.extras?.gelenke&&doc.images.length===3,'rig')
    for(const file of textures(id)){
      check(doc.images.some(img=>img.uri===file&&img.mimeType==='image/ktx2'&&!('bufferView' in img)),'texture path')
      checkTexture(await readFile(join(dir,file)))
    }
  }else for(const image of doc.images){
    check(!('uri' in image)&&image.mimeType==='image/ktx2','embedded texture')
    const view=doc.bufferViews[image.bufferView],offset=bin+(view.byteOffset??0)
    checkTexture(bytes.subarray(offset,offset+view.byteLength))
  }
}

async function encode(script,src,dest,ktx){
  await new Promise((ok,fail)=>{
    const child=spawn(process.env.PYTHON||'python3',[script,src,dest,ktx],{stdio:'inherit'})
    child.on('error',fail)
    child.on('exit',code=>code===0?ok():fail(Error('packer exit '+code)))
  })
}

// Build a complete immutable release, sharing unchanged files by hard link.
// Both loaders resolve relative texture URLs against the same release.
export async function publish(target,updates){
  const web=join(target,'public'),current=await json(join(web,'index.json'))
  const version=randomUUID(),stage=await mkdtemp(join(target,'.release-'))
  try{
    for(const kind of Object.keys(kinds)){
      const dir=join(stage,kind),old=current.version&&join(web,current.version,kind)
      await mkdir(dir)
      const list=old?await json(join(old,kind+'.json')):{}
      for(const [key,{count}] of updates)if(key.startsWith(kind+'/'))list[key.split('/')[1]]=count
      for(const id of Object.keys(list)){
        check(/^[A-Za-z0-9-]+$/.test(id),'id')
        const from=updates.get(kind+'/'+id)?.dir??old
        for(const file of output(kind,id))await link(join(from,file),join(dir,file))
      }
      await writeFile(join(dir,kind+'.json'),JSON.stringify(list))
    }
    await chmod(stage,0o755)
    await mkdir(web,{recursive:true})
    await rename(stage,join(web,version))
    await writeFile(join(target,'.index'),JSON.stringify({version}))
    await rename(join(target,'.index'),join(web,'index.json'))
    // A long match may request another unit after many rapid exports.
    for(const name of await readdir(web)){
      if(/^[a-f0-9-]{36}$/.test(name)&&name!==version&&name!==current.version&&
        Date.now()-Number((await stat(join(web,name))).mtimeMs)>24*3600*1000)
        await rm(join(web,name),{recursive:true})
    }
  }finally{await rm(stage,{recursive:true,force:true})}
}

export async function refresh(source,target,tools,ktx,ready,pack=encode){
  const stage=await mkdtemp(join(target,'.pack-')),updates=new Map()
  try{
    for(const [kind,[,name]] of Object.entries(kinds)){
      const script=join(tools,name),seed=join(source,'_spiel',kind)
      const known=await json(join(seed,'stand.json')),code=await readFile(script)
      const entries=[...ready.keys()].filter(k=>k.startsWith(kind+'/')).map(k=>k.split('/')[1])
      async function batch(ids){
        if(!ids.length)return
        const work=await mkdtemp(join(stage,'batch-')),src=join(work,'in'),dest=join(work,'out'),dir=join(dest,kind)
        try{
          await mkdir(dir,{recursive:true})
          const cached={}
          for(const id of ids){
            const folder=join(src,id,'export'),digest=createHash('sha256')
            await mkdir(folder,{recursive:true})
            for(const file of input(kind,id)){
              const path=join(source,id,'export',file)
              await copyFile(path,join(folder,file))
              if(file.endsWith('.glb'))digest.update(await readFile(join(folder,file)))
            }
            // Reuse #366's local cache only for identical source geometry and packer.
            if(known[id]&&known[id]===digest.update(code).digest('hex')){
              try{
                for(const file of output(kind,id))await copyFile(join(seed,file),join(dir,file))
                await validate(dir,kind,id,JSON.parse(await readFile(join(folder,kinds[kind][0]))).dreiecke)
                cached[id]=known[id]
              }catch{ /* Regenerate stale or incomplete cached files. */ }
            }
          }
          await writeFile(join(dir,'stand.json'),JSON.stringify(cached))
          await pack(script,src,dest,ktx)
          const list=await json(join(dir,kind+'.json'))
          for(const id of ids)await validate(dir,kind,id,list[id])
          for(const id of ids)updates.set(kind+'/'+id,{dir,count:list[id]})
        }catch(error){
          if(ids.length===1){console.warn('Skipped',ids[0],error.message);return}
          const mid=ids.length>>1
          await batch(ids.slice(0,mid))
          await batch(ids.slice(mid))
        }
      }
      await batch(entries)
    }
    const now=await scan(source)
    for(const key of updates.keys())if(ready.get(key)!==now.get(key))updates.delete(key)
    if(updates.size)await publish(target,updates)
    return updates
  }finally{await rm(stage,{recursive:true,force:true})}
}

async function watch(){
  const source=resolve(process.argv[2]||'local/modelle'),target=join(source,'_actors')
  const tools=resolve(process.argv[3]||'tools/assets'),ktx=process.argv[4]||'ktx'
  await mkdir(target,{recursive:true})
  const cache=join(target,'state.json')
  const done=await stat(join(target,'public','index.json'))?await json(cache):{}
  const failed=new Map()
  let previous=null
  for(;;){
    const current=await scan(source)
    const ready=new Map([...current].filter(([key,v])=>previous?.get(key)===v&&done[key]!==v&&failed.get(key)!==v))
    if(ready.size){
      const updates=await refresh(source,target,tools,ktx,ready)
      for(const [key,v] of ready)if(updates.has(key))done[key]=v;else failed.set(key,v)
      await writeFile(cache+'.tmp',JSON.stringify(done))
      await rename(cache+'.tmp',cache)
      console.log('Published',updates.size,'of',ready.size)
    }
    if(process.env.EARTH_ACTORS_ONCE&&previous)break
    previous=current
    await delay(5000)
  }
}
if(import.meta.main)await watch()
