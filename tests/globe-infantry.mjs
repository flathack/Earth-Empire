import assert from 'node:assert/strict'
import {canBuildRange,canBuildStable,productionOptions,defaultTroop,startUpgrades} from '../web/army.js'

const url=new URL('/planet-match',process.env.EARTH_URL||'http://127.0.0.1:8080')
url.protocol=url.protocol==='https:'?'wss:':'ws:'
async function compare(profile,epoch){
  const p={epoch,upgrades:startUpgrades(profile,epoch)}
  const quote=(u,upgrade=false)=>{
    const {ticks,price}=upgrade?u.upgrade:u
    return {object:u.object,upgrade,ticks,population:u.population??1,price}
  }
  const expected=site=>{
    const {train,upgrade}=productionOptions({profile,startEpoch:epoch},p,site,site==='siege'?4:undefined)
    return [...train.map(u=>quote(u)),...upgrade.map(u=>quote(u,true))]
  }
  const ws=new WebSocket(url)
  try{
    await new Promise((resolve,reject)=>{
      ws.onerror=reject
      ws.onclose=()=>reject(Error('Room closed before first frame'))
      ws.onopen=()=>ws.send(JSON.stringify({v:1,seed:42,profile,epoch,solo:true}))
      let checked=false
      ws.onmessage=({data})=>{
        const msg=JSON.parse(data)
        assert.ok(!msg.rejected,JSON.stringify(msg.rejected))
        if(msg.training){
          for(const [kind,site] of [['Barracks','barracks'],['Archery','archery'],['Stable','stable'],['Workshop','siege']]){
            const actual=msg.training.filter(o=>o.sites.includes(kind)).map(({object,upgrade,ticks,cost,population})=>({
              object,upgrade,ticks,population,price:Object.fromEntries(Object.entries(cost).filter(([,n])=>n))
            }))
            assert.deepEqual(actual,expected(site),[profile,epoch,site].join(' '))
          }
          const open=msg.buildings.filter(b=>epoch>=b.from&&epoch<=b.to).map(b=>b.kind)
          assert.equal(open.includes('Archery'),canBuildRange(p),'archery '+epoch)
          assert.equal(open.includes('Stable'),canBuildStable(p),'stable '+epoch)
          assert.equal(open.includes('Workshop'),epoch>=4,'workshop '+epoch)
          checked=true
        }
        if(msg.player&&checked){
          assert.equal(msg.entities.find(e=>e.kind==='Soldier'&&e.owner===0).troop,defaultTroop(profile,p).object)
          ws.send(JSON.stringify('Resign'))
          resolve()
        }
      }
    })
  }finally{ws.close()}
}
for(const profile of ['EE','AoC'])for(let epoch=1;epoch<=(profile==='EE'?14:15);epoch++)await compare(profile,epoch)
console.log('Barracks, archery range, stable, siege workshop and initial troops match all 29 rectangular starts')
