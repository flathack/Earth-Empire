// Two real seats, a working mine and a new barracks. Report browser dispatch
// separately from the delay until a server frame reflects the command.
import assert from 'node:assert/strict'
import {launch} from '../tools/bench/launch.js'
import {checkAgeProgress} from './helpers/age-progress.js'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080',errors=[]
async function seat(url){
  const page=await browser.newPage({viewport:{width:1440,height:940},deviceScaleFactor:process.env.GPU?1:.375})
  page.on('pageerror',err=>errors.push(err.message))
  await page.addInitScript(()=>{
    window.WebSocket=class extends WebSocket{
      constructor(...args){
        super(...args)
        if(!this.url.endsWith('/planet-match'))return
        this.addEventListener('message',({data})=>{
          const frame=JSON.parse(data)
          if(frame.rejected)window.rejected=(window.rejected||0)+1
          if(frame.player)window.state=frame
          if(frame.advance?.remaining>0&&window.clicked&&!window.accepted)window.accepted=Date.now()
        })
      }
    }
    document.addEventListener('click',e=>{
      if(e.target.id==='advance')window.clicked=Date.now()
    },true)
  })
  await page.goto(url)
  await page.evaluate(async()=>{
    const {Scene}=await import('three')
    const after=Scene.prototype.onAfterRender
    window.draws=0
    Scene.prototype.onAfterRender=function(r,...args){
      after.call(this,r,...args)
      if(!r.getRenderTarget()){
        window.draws++
        window.stats={triangles:r.info.render.triangles,calls:r.info.render.calls,width:r.domElement.width}
      }
    }
  })
  return page
}
try{
  const a=await seat(base+'/planet.html?seed=42&startEpoch=14#host')
  await a.waitForSelector('#invite[href]')
  const b=await seat(new URL(await a.getAttribute('#invite','href'),base).href)
  await Promise.all([a,b].map(page=>page.waitForFunction(()=>window.state?.player&&window.stats?.calls>10)))
  console.log('Initial',await a.evaluate(()=>stats))
  await a.evaluate(()=>{
    const [builder,miner]=state.entities.filter(e=>e.kind==='Villager')
    function select(name,value){
      const el=document.getElementById(name)
      el.value=value
      if(!el.value)throw Error('Missing option '+value)
      el.dispatchEvent(new Event('change'))
    }
    select('unit',miner.id)
    select('action','gather-Gold')
    document.querySelector('#execute').click()
    select('unit',builder.id)
    select('action','Barracks')
    window.place=i=>{
      const map=document.querySelector('#localMap'),box=map.getBoundingClientRect()
      map.dispatchEvent(new MouseEvent('click',{
        clientX:box.left+box.width*(.5+.26*Math.cos(i*Math.PI/8)),
        clientY:box.top+box.height*(.5+.26*Math.sin(i*Math.PI/8))
      }))
    }
  })
  for(let i=0;i<16;i++){
    await a.evaluate(i=>place(i),i)
    await a.waitForFunction(i=>window.rejected>i||state.entities.some(e=>e.order?.FoundBuilding)||state.advance.built===2,i,{polling:50})
    if(await a.evaluate(i=>!(window.rejected>i),i))break
  }
  await a.waitForSelector('#advance:enabled')
  const town=await a.evaluate(()=>String(state.entities.find(e=>e.kind==='TownCentre').id))
  await a.selectOption('#unit',town)
  console.log('Ready',await a.evaluate(()=>stats))
  for(let i=0;i<3;i++){
    await a.evaluate(()=>{window.clicked=window.accepted=0;window.draws=0})
    const start=Date.now()
    await a.click('#advance',{timeout:15000})
    const returned=Date.now()
    await a.waitForFunction(()=>window.accepted>0)
    const result=await a.evaluate(({start,returned})=>({dispatchMs:clicked-start,clickMs:returned-start,
      responseMs:accepted-clicked,frames:window.draws,...stats}),{start,returned})
    console.log(JSON.stringify(result))
    assert.ok(result.dispatchMs>=0&&result.responseMs>=0)
    if(!i){
      await checkAgeProgress(a,'Weltraumzeitalter')
      if(process.env.SHOT)await a.screenshot({path:process.env.SHOT})
    }
    await a.locator('#jobs button').first().click()
    await a.waitForSelector('#advance:enabled')
    await a.waitForSelector('#age-progress',{state:'hidden'})
  }
  b.once('dialog',d=>d.accept())
  await b.click('#resign')
  await a.getByText('Sieg',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
}finally{await browser.close()}
