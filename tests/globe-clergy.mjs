// Temple and priests on the globe: shared tables, menu, construction,
// training, conversion of a real opponent, saved session, languages (#621).
import {launch} from '../tools/bench/launch.js'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {technologies} from '../web/research.js'
import {buildings} from '../web/construction.js'
import {specialists} from '../web/faith.js'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
const errors=[]
async function open(epoch,lang){
  const page=await browser.newPage({viewport:{width:1600,height:900}})
  page.on('pageerror',err=>errors.push(err.message))
  await page.addInitScript(()=>{
    const WS=window.WebSocket
    window.WebSocket=class extends WS{constructor(...a){super(...a);window.socket=this}set onmessage(f){super.onmessage=e=>{
      const m=JSON.parse(e.data)
      if(m.rejected)window.refused=m.rejected
      if(m.buildings)window.setup=m
      if(m.entities)window.latest=m
      f(e)
    }}}
  })
  // Two camps as close as the editor allows, about sixty metres apart.
  await page.goto(base+'/planet.html')
  await page.evaluate(async([epoch,lang])=>{
    localStorage.setItem('ee-language',lang)
    const {starts,checkRows,freshGlobe,saveGlobe}=await import('/globe-scenario.js')
    const draft=freshGlobe(42)
    for(;;draft.seed++){
      const camps=starts(2048,draft.seed)
      if(!camps)continue
      const [[,lon,lat]]=camps
      const rows=[[0,lon,lat],[1,lon,lat+(lat>0?-1:1)*1_680_000]]
      if(checkRows(2048,draft.seed,rows))continue
      saveGlobe({...draft,rows,epoch,endEpoch:epoch,stock:'deathmatch'})
      const angle=Math.PI/180e6,c=Math.cos(rows[1][2]*angle)
      sessionStorage.setItem('enemy',JSON.stringify([c*Math.sin(rows[1][1]*angle),Math.sin(rows[1][2]*angle),c*Math.cos(rows[1][1]*angle)]))
      return
    }
  },[epoch,lang])
  await page.goto(base+'/planet.html?scenario=1&lang='+lang+'#solo')
  await page.waitForSelector('#contacts .selected')
  return page
}
try{
  await mkdir('build/globe-hud',{recursive:true})
  const page=await open(3,'de')
  const setup=await page.evaluate(()=>window.setup)
  const site=setup.buildings.find(row=>row.kind==='Temple')
  const {ticks,wood,stone}=buildings.temple
  assert.deepEqual([site.ticks,site.cost.wood,site.cost.stone,site.from],[ticks,wood,stone,1])
  const filled=price=>Object.fromEntries(Object.entries(price).filter(([,n])=>n))
  const priest=setup.training.find(row=>row.kind==='Priest')
  assert.deepEqual([filled(priest.cost),priest.ticks],[specialists.priest.price,specialists.priest.ticks])
  const named=new Map(setup.techs.map(t=>[t.id,t.key]))
  const sort=rows=>rows.sort((a,b)=>a.id.localeCompare(b.id))
  const clergy=t=>t.universityWard||t.priestHp||t.priestSpeed||t.conversionRange||t.conversionTarget||t.conversionCooldown
  assert.deepEqual(
    sort(setup.techs.filter(t=>t.site==='Temple'||t.resource==='Ward').map(t=>({id:t.key,de:t.de,en:t.en,epoch:t.epoch,ticks:t.ticks,
      requires:named.get(t.requires),price:filled({food:t.food,wood:t.wood,gold:t.gold,iron:t.iron})}))),
    sort(technologies.filter(clergy)
      .map(({id,de,en,epoch,ticks,requires,price})=>({id,de,en,epoch,ticks,requires,price:{...price}}))))

  await page.evaluate(()=>document.querySelector('#solo-cheats').open=true)
  await page.getByText(/Schnellbau/).first().click()
  await page.evaluate(()=>document.querySelector('#solo-cheats').open=false)
  assert.match(await page.getAttribute('[data-build=Temple]','title'),/Tempel.*225 Holz.*50 Stein/)
  const map=await page.locator('#localMap').boundingBox()
  for(const [dx,dy] of [[-.18,-.2],[.2,-.2],[-.25,.1],[.25,.12],[0,-.3],[-.3,0],[.3,0],[0,.3]]){
    if(await page.inputValue('#action')!=='Temple')await page.click('[data-build=Temple]')
    const x=map.x+map.width*(.5+dx),y=map.y+map.height*(.5+dy)
    await page.mouse.move(x,y)
    await page.mouse.click(x,y)
    try{
      await page.waitForSelector('#contacts .site[data-kind=Temple]',{timeout:1500})
      break
    }catch{}
  }
  await page.waitForSelector('[data-facility=Temple]:visible',{timeout:60000})
  await page.keyboard.press('c')
  await page.waitForSelector('[data-facility=Temple][aria-pressed=true]')
  const label=name=>page.locator('#research button[aria-label^="'+name+'"]')
  assert.match(await label('Redekunst 1').getAttribute('aria-label'),/Priester: 9 m Reichweite · 100 Nahrung \+ 50 Gold/)
  await label('Redekunst 1').click()
  const train=page.locator('#recruits [data-train=Priest]')
  assert.match(await train.getAttribute('aria-label'),/Priester · 50 Nahrung \+ 125 Gold/)
  await train.click()
  await page.screenshot({path:'build/globe-hud/temple.jpg'})
  await page.waitForFunction(()=>latest.entities.some(e=>e.kind==='Priest'&&e.owner===0),null,{timeout:90000})
  const id=await page.evaluate(()=>latest.entities.find(e=>e.kind==='Priest'&&e.owner===0).id)
  await page.selectOption('#unit',String(id))
  await page.waitForFunction(()=>/Gegnerischen Soldaten rechts anklicken · Reichweite 9 m/.test(document.querySelector('#tip').textContent))

  // Approach the nearest enemy soldier and convert as soon as he is in range.
  const end=Date.now()+240000
  let converted
  while(!converted&&Date.now()<end){
    const state=await page.evaluate(id=>{
      const me=latest.entities.find(e=>e.id===id)
      if(!me)return {dead:true}
      const metres=e=>2048*Math.acos(Math.min(1,e.up.reduce((s,v,i)=>s+v*me.up[i],0)))
      const foes=latest.entities.filter(e=>e.owner===1&&e.kind==='Soldier').map(e=>({id:e.id,d:metres(e),up:e.up})).sort((a,b)=>a.d-b.d)
      return {order:me.order,cooldown:me.cooldown,foe:foes[0]}
    },id)
    if(state.dead)throw Error('The priest fell before the first conversion')
    if(state.order?.Convert){
      const target=state.order.Convert.target_id
      await page.waitForFunction(()=>/Bekehrt · /.test(document.querySelector('#tip').textContent)).catch(()=>{})
      await page.screenshot({path:'build/globe-hud/conversion.jpg'})
      converted=await page.waitForFunction(([id,target])=>{
        const e=latest.entities.find(e=>e.id===target),me=latest.entities.find(e=>e.id===id)
        return e?.owner===0?target:!me||!me.order?.Convert&&me.cooldown<50?-1:null
      },[id,target],{timeout:60000}).then(h=>h.jsonValue())
      if(converted===-1)converted=null
      continue
    }
    if(state.foe&&state.foe.d<8.8&&!state.cooldown){
      const box=await page.locator('#contacts [data-contact="'+state.foe.id+'"]').boundingBox().catch(()=>null)
      if(box)await page.mouse.click(box.x+box.width/2,box.y+box.height/2,{button:'right'})
    }
    // March towards the other camp until somebody comes close enough.
    else if(state.order==='Idle'&&!state.cooldown)await page.evaluate(id=>{
      const me=latest.entities.find(e=>e.id===id),enemy=JSON.parse(sessionStorage.getItem('enemy'))
      const angle=Math.acos(me.up.reduce((s,v,i)=>s+v*enemy[i],0)),part=Math.min(1,Math.max(.5,25/2048/angle))
      const up=me.up.map((v,i)=>v+(enemy[i]-v)*part),length=Math.hypot(...up)
      if(angle*2048>12)socket.send(JSON.stringify({Move:{unit_id:id,body_id:0,target_up:up.map(v=>v/length)}}))
    },id)
    await page.waitForTimeout(150)
  }
  assert.ok(converted,'A soldier changed sides')
  await page.waitForSelector('#contacts .ally[data-contact="'+converted+'"]')
  await page.waitForFunction(()=>/Erholung · /.test(document.querySelector('#tip').textContent))
  await page.click('#saveMatch')
  await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Gespeichert'))
  await page.reload()
  await page.waitForSelector('[data-facility=Temple]:visible')
  assert.ok(await page.evaluate(()=>latest.player.clergy))
  page.once('dialog',d=>d.accept())
  await page.click('#resign')
  await page.getByText('Niederlage',{exact:true}).waitFor()
  await page.close()

  const english=await open(4,'en')
  assert.match(await english.getAttribute('[data-build=Temple]','title'),/Temple.*225 wood.*50 stone/i)
  assert.equal(await english.evaluate(()=>window.refused),undefined)
  assert.deepEqual(errors,[])
  console.log('Clergy on the globe: shared tables, temple, priest, conversion, saved session and both languages passed')
}finally{await browser.close()}
