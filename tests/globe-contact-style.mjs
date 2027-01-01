// Feed the actual Rust view packets to the globe, including two ticks without
// contact. Set MODELS=1 on the optional local preview to check each GLB ID.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir,readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {launch} from '../tools/bench/launch.js'

const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
const out=resolve('build/contact-style')
await mkdir(out,{recursive:true})
const capture=resolve(out,'frames.json')
execFileSync('cargo',['test','--locked','-p','earth-server','--bin','earth-web','foreign_building_styles'],{
  env:{...process.env,EARTH_STYLE_FIXTURE:capture},stdio:'inherit'
})
const {config,frames}=JSON.parse(await readFile(capture))
const contacts=frames[0].entities.filter(e=>e.building_style!=null)
assert.equal(contacts.length,2)
const browser=await launch(process.env.GPU?'hardware':'software')
const models=process.env.MODELS==='1'
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  let send
  await page.routeWebSocket('**/planet-match',ws=>ws.onMessage(()=>{
    send=packet=>ws.send(JSON.stringify(packet))
    send(config)
  }))
  await page.goto(base+'/planet.html?seed=42&startEpoch=1&modelle='+(models?1:0)+'#host')
  await page.waitForSelector('#match:not([hidden])')
  await page.evaluate(async contacts=>{
    const {Scene,Vector3}=await import('three')
    const after=Scene.prototype.onAfterRender
    Scene.prototype.onAfterRender=function(renderer,...args){
      after.call(this,renderer,...args)
      if(renderer.getRenderTarget())return
      // Check the rendered groups themselves, independently of contact pins.
      window.buildings=contacts.map(contact=>{
        const point=new Vector3(...contact.up)
        let model
        this.traverseVisible(node=>{
          if(node.isGroup&&node.position.distanceTo(point)<1e-8&&node.scale.x===1/2048)
            model=node.children[0]
        })
        return model?{id:model.uuid,asset:model.userData.assetId}:null
      })
    }
  },contacts)
  const seen=[]
  for(const [index,packet] of frames.entries()){
    const style=packet.entities.find(row=>row.kind==='TownCentre')?.building_style
    const expected=contacts.map(e=>(e.kind==='TownCentre'?'town':'barracks')+'-s'+style+'-continental')
    const previous=seen.at(-1)
    const limit=Date.now()+60000
    let current
    do{
      send(packet)
      await page.waitForTimeout(150)
      current=await page.evaluate(()=>window.buildings)
      assert.deepEqual(errors,[])
      assert.ok(Date.now()<limit,JSON.stringify({index,current,expected}))
    }while(!current||current.some((node,i)=>style==null?node!=null:
      !node||models&&node.asset!==expected[i]||index!==2&&previous?.[i]?.id===node.id))
    if(index===2)assert.deepEqual(current,previous,'same style must reuse both models')
    assert.equal(await page.locator('#contacts .enemy[data-kind=TownCentre]').count(),style==null?0:1)
    seen.push(current)
    await page.screenshot({path:out+'/'+(models?'glb':'base')+'-'+index+'.jpg'})
  }
  assert.equal(new Set(seen.flat().filter(Boolean).map(row=>row.id)).size,8)
  console.log('Both buildings changed on style transitions, disappeared in fog and returned in the new style.')
}finally{await browser.close()}
