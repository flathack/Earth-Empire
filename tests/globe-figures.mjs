// Run against the local Compose preview. Inspect the rendered skins, not just
// successful GLB requests. Both seats share a game but have separate loaders.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {launch} from '../tools/bench/launch.js'

const origin=process.env.EARTH_URL??'http://127.0.0.1:8080'
const out='build/globe-figures',errors=[]
await mkdir(out,{recursive:true})
const browser=await launch(process.env.GPU?'hardware':'software')
async function client(url,empty=false){
  const page=await browser.newPage({viewport:{width:1600,height:960}})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',msg=>{if(msg.type()==='error'||msg.text().includes('unavailable'))errors.push(msg.text())})
  if(empty)await page.route('**/actor-preview/*/figuren/figuren.json',route=>route.fulfill({json:{}}))
  await page.goto(url)
  await page.evaluate(async()=>{
    const {Scene,Vector3,Color}=await import('three')
    const {colors}=await import('/models.js')
    const after=Scene.prototype.onAfterRender
    Scene.prototype.onAfterRender=function(renderer,...args){
      after.call(this,renderer,...args)
      if(!renderer.getRenderTarget())window.scene=this
    }
    window.skins=()=>{
      const rows=[]
      window.scene?.traverseVisible(mesh=>{
        if(!mesh.isSkinnedMesh||mesh.name!=='figure')return
        const base=mesh.parent.parent
        rows.push({id:mesh.userData.figureId,mesh,base})
      })
      return rows
    }
    window.hasTeam=seat=>{
      const dye=new Color(colors[seat]).toArray().map(c=>Math.round(c*255))
      return skins().some(({mesh,id})=>{
        if(!id)return false
        const {array,itemSize}=mesh.geometry.attributes.color
        for(let i=0;i<array.length;i+=itemSize)
          if(dye.every((v,k)=>v===array[i+k]))return true
        return false
      })
    }
    window.inspectSkins=()=>skins().map(({mesh,id,base})=>{
      const point=new Vector3()
      let min=Infinity,max=-Infinity
      const count=mesh.geometry.attributes.position.count
      for(let i=0;i<count;i++){
        mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrix).applyMatrix4(mesh.parent.matrix)
        min=Math.min(min,point.y)
        max=Math.max(max,point.y)
      }
      return {id,height:max-min,ground:min,count,scale:base.scale.x,pose:mesh.skeleton.bones[0].rotation.x,
        normal:!!mesh.material.normalMap,position:base.position.toArray()}
    })
  })
  return page
}
try{
  // The starting soldier changes with the age.
  for(const [epoch,soldier] of [[3,'spearman'],[7,'arquebus'],[15,'watchman']]){
    const a=await client(origin+'/planet.html?seed=42&startEpoch='+epoch+'#host')
    await a.waitForSelector('#invite[href]')
    const invite=new URL(await a.getAttribute('#invite','href'),origin)
    if(epoch===3)invite.searchParams.set('modelle','0')
    const b=await client(invite.href,epoch===15)
    await b.waitForSelector('#controls')
    await b.waitForFunction(()=>skins().length>0)
    await a.waitForFunction(soldier=>skins().some(s=>s.id?.startsWith('villager-'))&&
      skins().some(s=>s.id?.startsWith(soldier))&&skins().every(s=>s.id),soldier,{timeout:45000})
    const rows=await a.evaluate(()=>inspectSkins())
    console.log(epoch,rows.map(r=>[r.id,r.height.toFixed(2),r.ground.toFixed(2)]))
    assert.ok(rows.some(r=>r.id.startsWith(epoch===3?'villager-s0':epoch===7?'villager-s1':'villager-s3')))
    for(const row of rows){
      assert.ok(row.height>1.4&&row.height<2.6&&Math.abs(row.ground)<.25,JSON.stringify(row))
      assert.equal(row.scale,1/2048)
      assert.ok(row.normal)
    }
    if(epoch===7){
      await b.waitForFunction(()=>skins().length>0&&skins().every(s=>s.id),null,{timeout:45000})
      for(const [seat,page] of [a,b].entries())
        assert.deepEqual(await page.evaluate(()=>[hasTeam(0),hasTeam(1)]),[seat===0,seat===1])
    }else assert.ok(await b.evaluate(()=>skins().length>0&&skins().every(s=>!s.id)))
    if(epoch===15)assert.ok(await b.evaluate(()=>performance.getEntriesByType('resource')
      .some(r=>r.name.endsWith('/figuren/figuren.json'))))
    await a.evaluate(()=>document.querySelector('#world').dispatchEvent(new WheelEvent('wheel',{deltaY:-2400})))
    await a.waitForFunction(n=>skins().some(s=>s.mesh.geometry.attributes.position.count>n),Math.max(...rows.map(r=>r.count)))
    await a.screenshot({path:out+'/near-'+epoch+'.jpg',quality:94})
    await a.click('#centreUnit')
    const field=await a.locator('#localMap').boundingBox()
    await a.mouse.click(field.x+field.width*.25,field.y+field.height*.5,{button:'right'})
    await a.waitForFunction(before=>skins().some(({id,base,mesh})=>id?.startsWith('villager-')&&
      before.some(r=>r.id===id&&Math.abs(r.pose-mesh.skeleton.bones[0].rotation.x)>.05)&&
      before.every(r=>base.position.distanceTo({x:r.position[0],y:r.position[1],z:r.position[2]})*2048>.3)),rows)
    await a.screenshot({path:out+'/walk-'+epoch+'.jpg',quality:94})
    b.once('dialog',dialog=>dialog.accept())
    await b.click('#resign')
    await a.getByText('Sieg',{exact:true}).waitFor()
    await a.close()
    await b.close()
    assert.deepEqual(errors,[])
  }
}finally{await browser.close()}
