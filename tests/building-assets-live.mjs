// A running match with separate profiles. The host uses the local building GLB
// files (automatic preview or ?modelle=1), the guest the procedural models. Both see the same game.
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {installPilot} from './helpers/orders.js'
import {checkSite} from '../web/construction.js'
import {visionAt} from '../src/visibility.js'
import {assetId} from '../web/building-assets.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8081',dir='build/building-assets'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader']})
const kinds=['house','settlement','granary','barracks','temple']
const room=origin+'/?room=gebaeude-'+Date.now()+'&startEpoch=3&stock=deathmatch&mapType=generated&mapSize=8&terrainKind=3&seed=42&revealMap=1'
const errors=[],views=[],pages=[],requests=[[],[]]
const automatic=(await (await fetch(origin+'/model-preview/index.json')).json()).ids.length>0
async function join(seat){
  const context=await browser.newContext({viewport:{width:1600,height:900}}),page=pages[seat]=await context.newPage()
  await page.addInitScript(installPilot)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('request',r=>{if(/\/(modelle|model-preview)\/.+\.glb$/.test(r.url()))requests[seat].push(r.url())})
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='error')errors.push(packet.message)
    if(packet.type==='state')views[seat]=packet.game
  }))
  await page.goto(room+(seat?'&modelle=0':automatic?'':'&modelle=1'))
}
async function wait(use,ms=40000){
  const limit=Date.now()+ms
  while(!use()){
    assert.deepEqual(errors,[])
    if(Date.now()>limit)throw Error('Timeout '+use)
    await new Promise(r=>setTimeout(r,60))
  }
}
try{
  // The first connection takes seat 0.
  await join(0);await wait(()=>views[0])
  await join(1)
  await wait(()=>views[0]?.players.length===2&&views[1]&&views[0].tick>2)
  const own=type=>views[0].entities.filter(e=>e.owner===0&&e.type===type)
  const town=own('town')[0],ids=own('villager').map(e=>e.id)
  console.log('Epoche',views[0].players.find(Boolean).epoch,'Bauregel',views[0].housing,'Bürger',ids.length)
  const order=(cmd,who=ids)=>pages[0].evaluate(c=>window.play([c]),{...cmd,ids:who})
  // Look again after every order. The server also refuses gaps without a way in
  // or room for bystanders, which the preview cannot know. Then try the next site.
  for(const [i,kind] of kinds.entries()){
    const had=own(kind).length
    search:for(let r=10;;r+=1.5){
      assert.ok(r<60,'Kein Bauplatz für '+kind)
      for(let a=0;a<12;a++){
        const x=town.x+r*Math.cos(a*Math.PI/6),z=town.z+r*Math.sin(a*Math.PI/6),v=views[0]
        if(visionAt(v,x,z)!=='2'||checkSite(v.entities,0,kind,{x,z},v.settings,Infinity,v.aviation,v.wonders,v.housing).error)continue
        await order({type:'build',kind,x,z},[ids[i%ids.length]])
        await wait(()=>own(kind).length>had||errors.includes('occupied'))
        if(own(kind).length>had)break search
        errors.splice(errors.indexOf('occupied'),1)
      }
    }
  }
  await wait(()=>kinds.every(k=>own(k).length))
  await new Promise(r=>setTimeout(r,4000))
  for(const [i,page] of pages.entries())await page.screenshot({path:`${dir}/partie-bau-${i}.png`})
  await wait(()=>kinds.every(k=>own(k).some(e=>!e.buildLeft)),70000)
  await pages[0].screenshot({path:dir+'/partie-0.png'})
  const before=own('house').map(e=>e.id)
  const needed=new Set(['town',...kinds].flatMap(own).map(e=>assetId(e,3)))
  const checkFiles=async()=>{
    for(const id of needed){
      assert.ok(id)
      for(const file of [id,'lod1','lod2','lod3'])
        await wait(()=>requests[0].some(path=>path.endsWith('/'+id+'/'+file+'.glb')))
    }
  }
  await checkFiles()
  requests[0]=[]
  views[0]=null
  await pages[0].reload()
  await wait(()=>views[0]&&own('house').length)
  await checkFiles()
  await pages[0].waitForTimeout(2500)
  await pages[0].screenshot({path:dir+'/partie-wieder.png'})
  assert.deepEqual(own('house').map(e=>e.id),before)
  assert.deepEqual(requests[1],[])
  assert.deepEqual(errors,[])
  console.log('Bau, Fertigstellung und Wiederbeitritt bestanden. GLB-Anfragen',requests.map(r=>r.length))
}finally{await browser.close()}
