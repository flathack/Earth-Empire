// End-to-end exercise. Both pages use the normal browser renderer and public
// WebSocket protocol. Test pilots consume only the frames their seat received.
import {chromium} from 'playwright'
import {botCommands} from '../src/bot.js'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']
})
const folder='build/duel'
await mkdir(folder,{recursive:true})
const room='duel-'+Date.now()
const url=(process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?lite&room='+room
const actions=new Set(), errors=[], frames=[], seats=[], views=[]
let ready=false, last=-10
async function seat(i){
  const page=await browser.newPage({viewport:{width:1100,height:700}})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.addInitScript(()=>{
    const Socket=WebSocket
    window.WebSocket=class extends Socket {
      constructor(...params){
        super(...params)
        let seq=0
        window.play=orders=>orders.forEach(cmd=>this.send(JSON.stringify({type:'command',seq:++seq,cmd})))
      }
    }
  })
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='error')errors.push(packet.message)
    if(packet.type==='state')views[i]=packet.game
  }))
  await page.goto(url)
  await page.getByText('Spieler '+(i+1)+' · ',{exact:false}).waitFor({timeout:60000})
  seats.push(page)
}
try{
  await seat(0);await seat(1)
  const until=Date.now()+480000
  let rejoined=false
  while(Date.now()<until){
    await new Promise(resolve=>setTimeout(resolve,80))
    if(errors.length)throw Error(errors.join('\n'))
    if(!views[0]||!views[1])continue
    const tick=Math.min(...views.map(v=>v.tick))
    if(views.every(v=>v.winner!==null))break
    if(tick-last<10)continue
    last=tick
    if(!ready){ready=true;console.log('started',room,tick)}
    if(tick>=400&&!rejoined){
      await seats[1].reload()
      await seats[1].getByText('Spieler 2 · 2/2 online').waitFor()
      rejoined=true
      console.log('rejoined',tick)
      continue
    }
    await Promise.all(seats.map(async(page,i)=>{
      const view=views[i]
      const orders=botCommands(view,i)
      for(const cmd of orders)actions.add(cmd.type)
      if(orders.length)await page.evaluate(commands=>window.play(commands),orders)
    }))
    frames.push({tick,counts:views.map((v,i)=>v.entities.filter(e=>e.owner===i).length),ages:views.map((v,i)=>v.players[i].epoch)})
  }
  assert.ok(rejoined)
  assert.notEqual(views[0].winner,null)
  assert.equal(views[0].winner,views[1].winner)
  for(const name of ['gather','train','research','advance','build','move','attack'])assert.ok(actions.has(name))
  const winner=views[0].winner
  for(const [i,page] of seats.entries()){
    await page.locator('#notice').getByText(i===winner?'Sieg':'Niederlage').waitFor()
    assert.equal(await page.locator('#actions button').count(),0)
    await page.screenshot({path:folder+'/player-'+i+'.png'})
  }
  const result={room,winner,tick:views[0].tick,actions:[...actions],rejoined,errors}
  console.log(result)
  await writeFile(folder+'/match.json',JSON.stringify({...result,frames},null,2))
}finally{await browser.close()}
