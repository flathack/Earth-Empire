import assert from 'node:assert/strict'
import {navalYardHud} from './naval-yard.mjs'

const profile=process.env.PROFILE||'AoC'
await navalYardHud([[profile,'en',14]],async({page,train,upgrade,yard,snap,orders,errors,timeout,state})=>{
  const player=()=>state()?.players[0]
  const stock=()=>[player().wood,player().iron]
  const boat=()=>state()?.entities.find(e=>e.owner===0&&e.type==='boat'&&e.hunter)
  const wait=async(check,label)=>{
    const end=Date.now()+timeout
    while(!check()){
      assert.deepEqual(errors,[])
      if(Date.now()>end)throw Error('Missing '+label)
      await page.waitForTimeout(100)
    }
  }
  const queue=page.locator('[data-job="hunter"]')
  const refit=page.locator('[data-job="hunterRefit"]')
  const [wood,iron]=stock()
  await train.click()
  await queue.waitFor()
  assert.deepEqual(stock(),[wood-190,iron-190])
  await queue.locator('button').click()
  await wait(()=>yard().queue.length===0,'cancellation')
  assert.deepEqual(stock(),[wood,iron])
  assert.equal(orders.at(-1).type,'dequeue')
  assert.equal(orders.at(-1).unit,null)

  await train.click()
  await queue.waitFor()
  await upgrade.click()
  await refit.waitFor()
  assert.deepEqual(yard().queue.map(job=>job.kind),['hunter','hunterRefit'])
  assert.match(await refit.getAttribute('aria-label'),/Attack Submarine/)
  assert.equal(await upgrade.isDisabled(),true)
  await snap('hunter-queue')
  await wait(()=>boat()?.hunterLevel===0,'coastal submarine')
  const {id}=boat()
  assert.equal(boat().maxHp,1000)
  await wait(()=>boat()?.hunterLevel===1,'attack submarine')
  assert.equal(boat().id,id)
  assert.equal(boat().maxHp,1350)
  await page.locator('button[data-unit="hunter"][data-hunter-level="1"]').waitFor()
  assert.match(await upgrade.textContent(),/Deep-Sea Attack Submarine/)
  await snap('hunter-refit')

  return async()=>{
    await wait(()=>boat()?.id===id,'restored submarine')
    assert.deepEqual([player().hunterLevel,boat().hunterLevel,boat().maxHp],[1,1,1350])
    assert.deepEqual(stock(),[wood-265,iron-265])
  }
})
