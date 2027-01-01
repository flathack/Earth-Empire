import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const origin=process.env.EARTH_URL??'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[]
async function open(url,width,height){
  const page=await browser.newPage({viewport:{width,height}})
  page.on('pageerror',e=>errors.push(e.message))
  const frames=[]
  page.on('websocket',s=>s.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.worker)frames.push(packet)
  }))
  await page.goto(url)
  return {page,frames}
}
try{
  await mkdir('build/planet-atlas',{recursive:true})
  const {page,frames}=await open(origin+'/planet.html?seed=42&atlas=1&body=0&radius=12000&seats=8',1440,1000)
  await page.click('#camp')
  await page.click('#plan')
  await page.waitForSelector('#timber[data-phase=Idle]')
  const link=await page.getAttribute('#observe','href')
  assert.match(link,/#watch=[A-Za-z0-9_-]{32}-0$/)
  const other=await open(link.replace('#watch','&lang=en#watch'),390,844)
  await other.page.waitForSelector('#timber[data-phase=Idle]')
  assert.ok(await other.page.isHidden('#logging'))
  assert.ok(await other.page.isHidden('#buildTools'))
  const permissions=await page.evaluate(async token=>{
    function check(request,command){
      return new Promise((resolve,reject)=>{
        const socket=new WebSocket('/district')
        let sent=false
        const timer=setTimeout(()=>reject(Error('permission timeout')),5000)
        socket.onopen=()=>socket.send(JSON.stringify(request))
        socket.onmessage=({data})=>{
          const p=JSON.parse(data)
          if(p.rejected){clearTimeout(timer);resolve('rejected');socket.close()}
          if(p.worker&&!sent){sent=true;socket.send(JSON.stringify(command))}
        }
        socket.onclose=()=>{clearTimeout(timer);resolve(sent?'closed':'denied')}
      })
    }
    const config={id:0,seed:42,radius:12000,seat:0,live:true}
    const walk={id:0,seat:0,worker:3,walk:[0,-13]}
    for(const command of [{...walk,worker:6},{...walk,id:1},{...walk,seat:1},{...walk,walk:[19,0]}]){
      if(await check(config,command)!=='rejected')throw Error('Invalid walk accepted')
    }
    if(await check({watch:token,config},walk)!=='closed')throw Error('Spectator walk accepted')
    const job={id:0,seat:0,worker:2,tree:11}
    const march={id:0,seat:0,worker:2,patrol:[0,83]}
    const free={id:0,seat:0,worker:2,destination:{land:[0,1,0]}}
    return [await check({watch:token,config},free),await check(config,{...free,id:1}),
      await check(config,{...free,seat:1}),await check(config,{...free,worker:6}),
      await check(config,{...free,destination:{land:[1,1,1]}}),await check(config,{...free,destination:'recall'}),
      await check({watch:token,config},march),await check(config,{...march,id:1}),
      await check(config,{...march,seat:1}),await check(config,{...march,worker:1}),
      await check(config,{...march,patrol:[0,101]}),await check({watch:token,config},job),await check({watch:token,config:{...config,id:1}},job),
      await check(config,{...job,worker:6}),await check(config,{...job,id:2}),
      await check(config,{...job,seat:1}),await check(config,{...job,tree:12})]
  },link.split('#watch=')[1].slice(0,32))
  assert.deepEqual(permissions,['closed',...Array(5).fill('rejected'),'closed','rejected','rejected','rejected','rejected','closed','denied','rejected','rejected','rejected','rejected'])
  await page.click('#logging')
  await page.waitForSelector('#timber[data-phase=Outbound]')
  const map=page.locator('#siteMap'),{width,height}=await map.boundingBox()
  await map.click({position:{x:width*(.5+13/38),y:height*(.5+12/38)}})
  await page.mouse.move(1,1)
  await other.page.locator('#verdict').getByText(/Built 1/).waitFor({timeout:4000})
  await page.waitForSelector('#timber[data-phase=Cutting]',{timeout:45000})
  await page.screenshot({path:'build/planet-atlas/wood.png'})
  await other.page.waitForSelector('#timber[data-phase=Returning][data-load="10"]')
  await other.page.screenshot({path:'build/planet-atlas/wood-mobile.png'})
  for(const p of [page,other.page])await p.waitForSelector('#timber[data-wood="10"]')
  const delivery=frames.find(f=>f.worker.wood>0)
  assert.equal(delivery.worker.load,0)
  assert.equal(delivery.worker.stock[11],490)
  assert.ok(Math.hypot(delivery.worker.at[0]+6.5,delivery.worker.at[1])<=6.40001)
  assert.deepEqual(other.frames.find(f=>f.worker.wood>0),delivery)
  assert.ok(frames.every(({worker:w})=>w.load+w.wood+w.stock[11]===500))
  const moving=frames.filter(f=>f.worker.phase==='Returning')
  assert.ok(moving.length>2)
  await map.click({button:'right',position:{x:width*(.5-5/38),y:height*(.5+7/38)}})
  await other.page.waitForSelector('#timber[data-tree="0"]')
  assert.deepEqual(errors,[])
  await page.click('#leave')
  await other.page.locator('#verdict').getByText(/Disconnected/).waitFor()
  console.log('Matching owner and observer delivery on tick',delivery.worker.tick,'including a new foundation, return and permissions')
}finally{await browser.close()}
