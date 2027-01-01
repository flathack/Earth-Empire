// Local intake only. Never serve a directory or fetch referenced resources.
import {mkdir,readFile,stat,writeFile,rm} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {launch} from '../bench/launch.js'

const root=fileURLToPath(new URL('../../',import.meta.url))
export async function catalogEntry(id){
  if(!/^[a-zA-Z0-9_-]+$/.test(id??''))throw Error('Modell-ID aus docs/modelle/gebaeude.csv angeben')
  const rows=(await readFile(path.join(root,'docs/modelle/gebaeude.csv'),'utf8')).trim().split(/\r?\n/)
  // The generated catalogue uses unquoted fields through the filename column.
  const row=rows.slice(1).map(r=>r.split(';',12)).find(r=>r[7]===id&&r[11]===id+'.glb')
  if(!row)throw Error('Unbekannte Gebäude-ID: '+id)
  const dims=row.slice(8,11).map(Number)
  return {id,name:row[0],reference:dims.every(x=>x>0)?dims:null}
}

export function compare(level,model,reference,previous){
  const notes=[...model.notes]
  if(Math.abs(model.min[1])>.05)notes.push('Unterkante außerhalb von ±5 cm um Y=0')
  if(reference&&model.size.some((x,i)=>Math.abs(x/reference[i]-1)>.1))
    notes.push('Abmessungen weichen über 10 % vom Bildmodell ab')
  if(level&&previous&&model.triangles>=previous.triangles)notes.push('Dreieckszahl sinkt nicht')
  if(level&&previous&&model.bounds.some((v,i)=>Math.abs(v-previous.bounds[i])>Math.max(.05,previous.size[i%3]*.05)))
    notes.push('Außenkanten verschieben sich gegenüber der feineren Stufe')
  return notes
}

export async function inspect(id,folder=path.join(root,'local/modelle',id??'','export'),output=path.join(root,'build/intake',id??'')){
  const entry=await catalogEntry(id)
  const bundle=await build({entryPoints:[path.join(root,'tools/assets/inspect-scene.js')],bundle:true,write:false,format:'iife'})
  await mkdir(output,{recursive:true})
  const report={...entry,levels:[]}
  const browser=await launch('software')
  try{
    for(const [level,file] of [id+'.glb','lod1.glb','lod2.glb','lod3.glb'].entries()){
      const input=path.resolve(folder,file)
      const image=path.join(output,'lod'+level+'.png')
      await rm(image,{force:true})
      const row={file}
      report.levels.push(row)
      let page
      try{
        const {size}=await stat(input)
        if(size>256*1024*1024)throw Error('Datei über 256 MiB für die lokale Vorschau')
        row.bytes=size
        const data=await readFile(input)
        if(data.length<20||data.toString('ascii',0,4)!=='glTF'||data.readUInt32LE(4)!==2||
          data.readUInt32LE(8)!==data.length||data.readUInt32LE(16)!==0x4e4f534a)throw Error('Ungültiger GLB-2-Header')
        const doc=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)))
        if([...doc.buffers??[],...doc.images??[]].some(item=>item.uri!=null))
          throw Error('Bilder und Puffer müssen in der GLB eingebettet sein')
        page=await browser.newPage({viewport:{width:1440,height:800},serviceWorkers:'block'})
        await page.route('**/*',route=>{
          const url=route.request().url()
          if(url==='https://intake.invalid/')return route.fulfill({contentType:'text/html',body:'<!doctype html><style>body{margin:0}</style>'})
          if(url==='https://intake.invalid/model.glb')return route.fulfill({contentType:'model/gltf-binary',body:data})
          return route.abort()
        })
        await page.goto('https://intake.invalid/')
        await page.addScriptTag({content:bundle.outputFiles[0].text})
        let timer,model
        try{
          model=await Promise.race([page.evaluate(()=>window.inspectScene()),new Promise((_,reject)=>{
            timer=setTimeout(()=>reject(Error('Zeitlimit der Vorschau überschritten')),60000)
          })])
        }finally{clearTimeout(timer)}
        await page.screenshot({path:image})
        Object.assign(row,model,{notes:compare(level,model,entry.reference,report.levels[level-1]?.size?report.levels[level-1]:null)})
      }catch(error){
        row.error=error.code==='ENOENT'&&error.path===input?'Datei fehlt':error.message.split('\n')[0]
      }finally{await page?.close()}
    }
  }finally{await browser.close()}
  await writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n')
  return report
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const report=await inspect(process.argv[2],process.argv[3])
    console.log(report.name,report.id,'· Katalog X/Y/Z in m',report.reference??'ohne Maßangabe')
    for(const r of report.levels){
      console.log(r.file,r.error??(r.size.map(v=>v.toFixed(3)).join(' × ')+' m · '+r.triangles+' Dreiecke · '+r.textures.length+' Texturen'))
      for(const note of r.notes??[])console.log('  – '+note)
    }
    console.log('Bericht und Vorschauen unter build/intake/'+report.id)
    if(report.levels.some(r=>r.error))process.exitCode=1
    else if(report.levels.some(r=>r.notes.length))process.exitCode=2
  }catch(error){console.error(error.message);process.exitCode=1}
}
