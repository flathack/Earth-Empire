import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const out=process.env.PERSON_EPOCH_OUT||'build/person-epochs/styles.jpg'
await mkdir(out.slice(0,out.lastIndexOf('/')),{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1040,height:1040}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/person-epoch-studio',route=>route.fulfill({contentType:'text/html',body:
    '<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#172428}</style><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><body><canvas id="sheet" width="1020" height="1020"></canvas></body>'}))
  await page.goto(origin+'/person-epoch-studio')
  const result=await page.evaluate(async()=>{
    const T=await import('three')
    const {person,pose}=await import('/people.js')
    const sheet=document.getElementById('sheet'),ctx=sheet.getContext('2d')
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
    renderer.setSize(240,200)
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=1.15
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    const scene=new T.Scene()
    const key=new T.DirectionalLight(0xffe6bd,3.2)
    key.position.set(5,8,6)
    key.castShadow=true
    key.shadow.mapSize.set(1024,1024)
    key.shadow.normalBias=.01
    const edge=new T.DirectionalLight(0xaccfff,1.2)
    edge.position.set(-5,4,-4)
    scene.add(key,key.target,edge,new T.HemisphereLight(0xf1f6ff,0xa69578,1.45))
    const camera=new T.OrthographicCamera(-1,1,1,-1,.1,80)
    ctx.fillStyle='#172428'
    ctx.fillRect(0,0,sheet.width,sheet.height)
    ctx.font='600 17px system-ui'
    ctx.fillStyle='#ead8b5'
    ctx.textAlign='center'
    const columns=[['villager','Bürger'],['spearman','Speerträger'],['musketeer','Musketier'],['priest','Priester']]
    for(const [c,[,label]] of columns.entries())ctx.fillText(label,150+c*240,26)
    const rows=[[3,'Bronzezeit'],[6,'Mittelalter'],[9,'Industriezeitalter'],[12,'Moderne']]
    for(const [r,[epoch,label]] of rows.entries()){
      ctx.save()
      ctx.translate(24,64+r*238)
      ctx.rotate(-Math.PI/2)
      ctx.textAlign='center'
      ctx.fillText(label,0,8)
      ctx.restore()
      for(const [c,[id]] of columns.entries()){
        const civilian=id==='villager'||id==='priest'
        const gear=id==='spearman'?'spear':id==='musketeer'?'musket':'spear'
        const node=person(!civilian,0x4398cc,c+1,gear,id,epoch)
        pose(node,{id:c+1,type:id==='villager'?'villager':id==='priest'?'priest':'soldier'},0,false)
        scene.add(node)
        node.updateMatrixWorld(true)
        const box=new T.Box3().setFromObject(node,true),center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3())
        const width=Math.max(size.x,size.y,size.z)*1.28
        camera.position.set(2.8,2.4,5.5)
        camera.position.setLength(12).add(center)
        camera.lookAt(center)
        camera.zoom=2/width
        camera.updateProjectionMatrix()
        key.target.position.copy(center)
        key.position.set(5,8,6).add(center)
        Object.assign(key.shadow.camera,{left:-width,right:width,top:width,bottom:-width})
        key.shadow.camera.updateProjectionMatrix()
        renderer.render(scene,camera)
        const x=40+c*240,y=48+r*238
        const grad=ctx.createLinearGradient(x,y,x,y+190)
        grad.addColorStop(0,'#40585e')
        grad.addColorStop(1,'#263b3e')
        ctx.fillStyle=grad
        ctx.fillRect(x,y,220,190)
        ctx.drawImage(renderer.domElement,10,0,220,183,x,y,220,183)
        scene.remove(node)
      }
    }
    renderer.dispose()
    return {bytes:sheet.toDataURL('image/jpeg',.9).length}
  })
  assert.deepEqual(errors,[])
  assert.ok(result.bytes>25000)
  await page.screenshot({path:out,type:'jpeg',quality:90})
  console.log({out,chromium:browser.version(),bytes:result.bytes})
}finally{await browser.close()}
