import {readFile} from 'node:fs/promises'
import {launch} from '../bench/launch.js'
import {checkSources} from './source.mjs'
import assert from 'node:assert/strict'
import path from 'node:path'

const catalog=await readFile('assets/catalog.csv','utf8')
checkSources(catalog)
assert.throws(()=>checkSources(catalog.replace(/(river_skiff,.*),original,/,'$1,pending,')))
assert.throws(()=>checkSources(catalog.replace('river_people,','missing,')))
const dir='build/assets'
const sources={}
for(const action of ['walk','march','work','mine','idle','attack','house','skiff']){
  for(const level of [0,1]){
    const key=action+level
    const parts=JSON.parse(await readFile(dir+'/'+key+'.json'))
    sources[key]=parts.filter(p=>p.frames.length).map(p=>p.frames)
  }
}
const browser=await launch(process.env.GPU?'hardware':'software')
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[],results={}
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{
    if(m.type()==='error')errors.push(m.text())
    if(m.text().startsWith('{"key"')){
      const stats=JSON.parse(m.text())
      results[stats.key]=stats
      console.log(m.text())
    }
  })
  await page.route('**/*',route=>{
    const file=new URL(route.request().url()).pathname.slice(1)
    if(!file)return route.fulfill({contentType:'text/html',body:'<!doctype html><style>body{margin:0}</style>'})
    if(file==='scene.js')return route.fulfill({path:path.resolve('tools/assets/scene.js')})
    if(/^three\/three\.(module|core)\.js$/.test(file))
      return route.fulfill({path:path.resolve('node_modules/three/build',path.basename(file))})
    if(!/^[a-z0-9_]+\.(js|wasm|glb)$/.test(file))return route.abort()
    return route.fulfill({path:path.resolve(dir,file)})
  })
  await page.goto('http://localhost/')
  const gpu=await page.evaluate(async data=>(await import('/scene.js')).inspect(data),sources)
  if(process.env.GPU)assert.doesNotMatch(gpu,/swiftshader|llvmpipe|software/i)
  assert.equal(Object.keys(results).length,16)
  for(const [key,near] of Object.entries(results)){
    if(!key.endsWith('0'))continue
    const far=results[key.slice(0,-1)+'1']
    assert.ok(far.triangles<.5*near.triangles)
    for(const side of ['min','max'])for(let i=0;i<3;i++)
      assert.ok(Math.abs(near[side][i]-far[side][i])<.13,key+' silhouette')
  }
  for(const r of Object.values(results)){
    const [x,y,z]=r.min,[u,w,d]=r.max
    if(r.key.startsWith('skiff'))assert.ok(x< -2&&u>2&&y<-.2&&w>.6&&d-z<1.4)
    else if(r.key.startsWith('house'))assert.ok(y<0&&y>-.12&&w>3&&w<3.25&&u-x<3)
    else assert.ok(Math.abs(y)<.01&&x<0&&u>0&&w>1.5&&w<2.8)
  }
  for(const [name,distance,action] of [['near',5,'work'],['attack',6,'attack'],['far',24,'walk']]){
    await page.evaluate(([d,a])=>window.draw(d,a,.24),[distance,action])
    await page.screenshot({path:dir+'/'+name+'.jpg',quality:84})
  }
  // Sample the rendered world transform, not just the local clip.
  const strides=await page.evaluate(()=>{
    const samples=[]
    for(const action of ['walk','march'])for(const distance of [6,24]){
      const frames=[0,.9599,.96,.9601,1.92].map(t=>window.draw(distance,action,t))
      samples.push({action,distance,frames})
    }
    return samples
  })
  for(const {action,distance,frames} of strides){
    assert.ok(frames.every(f=>f.level===(distance===6?0:1)))
    const [start,before,boundary,after,end]=frames.map(f=>f.z)
    assert.ok(Math.abs(after-before)<.001,action+' jumps at '+distance+' m by '+(after-before))
    assert.ok(Math.abs(boundary-start-1.36)<1e-5)
    assert.ok(Math.abs(end-start-2.72)<1e-5)
  }
  const limits=await page.evaluate(()=>[24,18,17.99,18,21,21.01,21,18,17.99]
    .map(distance=>window.draw(distance,'march',.24).level))
  assert.deepEqual(limits,[1,1,0,0,0,1,1,1,0])
  const travel=await page.evaluate(async()=>{
    const times=[],switches=[]
    let previous
    for(let i=0;i<=120;i++){
      await new Promise(requestAnimationFrame)
      times.push(performance.now())
      const d=24-Math.sin(Math.PI*i/120)*19
      const {level}=window.draw(d,'walk',i/60)
      if(level!==previous)switches.push([level,+d.toFixed(2)])
      previous=level
    }
    const intervals=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b)
    return {fps:+(120000/(times.at(-1)-times[0])).toFixed(1),p95:intervals[113],switches}
  })
  assert.deepEqual(travel.switches,[[1,24],[0,17.66],[1,21.03]])
  assert.deepEqual(errors,[])
  console.log(browser.version(),gpu,JSON.stringify(travel))
}finally{await browser.close()}
