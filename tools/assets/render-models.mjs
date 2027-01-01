import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {writeFileSync,mkdirSync,readFileSync} from 'node:fs'
import {liveModels} from './model-list.mjs'
const mode=process.argv[2]??'live'
const out='docs/modelle/'+mode
mkdirSync(out,{recursive:true})
const origin=process.env.EARTH_URL??'http://127.0.0.1:8081'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage()
  const errors=[]
  page.on("response",response=>{if(response.status()>=400)console.error(response.status(),response.url())})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/studio.html',r=>r.fulfill({contentType:'text/html',body:`<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>`}))
  await page.route('**/tools/assets/*.js',r=>{
    const file=new URL(r.request().url()).pathname.slice(1)
    const body=readFileSync(file,'utf8').replaceAll('../../web/','/')
    return r.fulfill({body,contentType:'text/javascript'})
  })
  await page.route('**/landscape.js',r=>r.fulfill({path:'web/landscape.js',contentType:'text/javascript'}))
  for(const path of ['web/lodge.glb','tools/bench/soldier.glb','settlement/village.glb'])
    await page.route(origin+'/'+path,r=>r.fulfill({path,contentType:'model/gltf-binary'}))
  await page.goto(origin+'/studio.html')
  const extras=await page.evaluate(async mode=>(await import('/tools/assets/studio.js')).studio(mode),mode)
  const rows=mode==='parts'?(await import('./model-parts.mjs')).parts():mode==='live'?liveModels():mode==='extras'?extras:(await import('./model-needs.mjs')).needs
  // Select individual IDs or base IDs to regenerate their variants without overwriting unrelated images.
  const selected=new Set(process.argv.slice(3))
  const matches=row=>selected.has(row.id)||selected.has(row.base)
  if(selected.size){
    for(const id of selected)assert.ok(rows.some(row=>row.id===id||row.base===id),'Unknown model '+id)
    const previous=new Map(JSON.parse(readFileSync(out+'/index.json','utf8')).map(row=>[row.id,row]))
    for(const row of rows){
      if(matches(row))continue
      const {dimensions,triangles,...meta}=previous.get(row.id)??{}
      assert.deepEqual(meta,JSON.parse(JSON.stringify(row)),'Missing or changed model '+row.id)
      Object.assign(row,{dimensions,triangles})
    }
  }
  const ids=new Set()
  for(const [i,row] of rows.entries()){
    if(!/^[a-zA-Z0-9_-]+$/.test(row.id)||ids.has(row.id))throw Error('Invalid model key '+row.id)
    ids.add(row.id)
    if(selected.size&&!matches(row))continue
    const path=out+'/'+row.id+'.webp'
    if(i%10===0)console.log(i,rows.length,row.id)
    try{
      const {image,...meta}=await page.evaluate(r=>window.renderOne(r),row)
      if(errors.length)throw Error(errors.join('\n'))
      // A stale server may silently render the compact variant instead.
      if(row.housing===2)assert.ok(meta.dimensions[0]>=8&&meta.dimensions[2]>=5,
        'Expected an 8 × 5 m hall for '+row.id+'. Check EARTH_URL and the served client version.')
      writeFileSync(path,Buffer.from(image,'base64'))
      Object.assign(row,meta)
    }catch(error){console.error(row.id,errors);throw error}
  }
  writeFileSync(out+'/index.json',JSON.stringify(rows,null,2)+'\n')
  console.log(mode,rows.length,'complete')
}finally{await browser.close()}
