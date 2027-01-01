import assert from 'node:assert/strict'

// Use the real controls in a detached panel to exercise changing eligibility
// without asking either seat to expose positions to the other.
export async function boardingPanelChecks(page){
  const states=await page.evaluate(async()=>{
    const {boardingPanel}=await import('/boarding.js')
    const panel=document.querySelector('#boarding').cloneNode(true)
    const execute=document.createElement('button')
    const form=boardingPanel({panel,execute,t:(_,en)=>en,
      kinds:{Villager:'Villager',Launchpad:'Launchpad'},materials:{wood:'wood',iron:'iron'},
      art:()=>''})
    const policy={capacity:8,range:12,cost:{wood:50,iron:50}}
    const units=Array.from({length:9},(_,i)=>({id:i+1,kind:'Villager',pad:11}))
    const update=(iron=50)=>form.sync(units[0],units,policy,{wood:50,iron})
    const option=id=>panel.querySelector('[data-passenger="'+id+'"]')
    update()
    for(let i=2;i<=9;i++)option(i).click()
    const full=form.passengers(),limited=option(9).disabled
    delete units[1].pad
    update()
    const moved=[form.passengers(),execute.disabled,panel.querySelector('output').textContent]
    option(2).click()
    update(49)
    const poor=[form.passengers(),execute.disabled,panel.querySelector('output').textContent]
    update()
    const group=form.passengers()
    form.reset()
    return {full,limited,moved,poor,group,cleared:form.passengers()}
  })
  assert.deepEqual(states.full,[1,2,3,4,5,6,7,8])
  assert.equal(states.limited,true)
  assert.deepEqual(states.moved,[[],true,'Out of range · 2 · 12 m'])
  assert.deepEqual(states.poor,[[],true,'Missing 1 iron'])
  assert.deepEqual(states.group,[1,3,4,5,6,7,8])
  assert.deepEqual(states.cleared,[])
}
