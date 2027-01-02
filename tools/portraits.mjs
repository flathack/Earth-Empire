// Run against a local Compose instance with the current game models.
// ONLY=town,capital redraws those tiles and keeps the rest of the atlas.
import {chromium} from 'playwright'
import {writeFile} from 'node:fs/promises'
import {portraits as all,portrait,columns} from '../web/portraits.js'

// Fortifications use a separate SVG strip. They must not be interpreted
// as extra faces at the end of the contact sheet.
const portraits=all.filter(id=>portrait(id).includes('/portraits.webp'))
const rows=Math.ceil(portraits.length/columns)
const only=process.env.ONLY?.split(',')??null
for(const id of only??[])if(!portraits.includes(id))throw Error('Unknown portrait '+id)

const url=new URL(process.env.EARTH_URL||'http://127.0.0.1:8080')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  await page.route('**/portrait-studio',route=>route.fulfill({contentType:'text/html',body:
    '<script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>'}))
  await page.route('**/people.png',route=>route.fulfill({path:'tools/art/people.png'}))
  await page.goto(new URL('/portrait-studio',url).href)
  const data=await page.evaluate(async({portraits,columns,rows,only})=>{
    const T=await import('three')
    const {models,colors}=await import('/models.js')
    const people=new Image()
    people.src='/people.png'
    await people.decode()
    if(people.width!==1161||people.height!==1354)throw Error('Recheck portrait boundaries')
    const cuts=[0,193,386,579,773,965,1146,1354]
    const {fishingModel}=await import('/fishing.js')
    const {roofDetail}=await import('/lodge.js')
    const model=await models()
    const tile=144
    const atlas=document.createElement('canvas')
    atlas.width=columns*tile
    atlas.height=rows*tile
    const ctx=atlas.getContext('2d')
    ctx.imageSmoothingQuality='high'
    if(only){
      const old=new Image()
      old.src='/portraits.webp'
      await old.decode()
      ctx.drawImage(old,0,0)
    }
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
    renderer.setSize(tile*3,tile*3)
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=1.17
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    const scene=new T.Scene()
    const key=new T.DirectionalLight(0xffdfaf,3.8)
    key.position.set(6,7,4)
    key.castShadow=true
    key.shadow.mapSize.set(1024,1024)
    key.shadow.normalBias=.003
    const edge=new T.DirectionalLight(0xaccfff,4)
    edge.position.set(-5,3,-4)
    scene.add(key,key.target,edge,new T.HemisphereLight(0xfffaff,0x94877c,1.3))
    const camera=new T.OrthographicCamera(-1,1,1,-1,.1,60)
    const mounted=new Set(['chariot-archer','cavalry-archer','elephant-archer'])
    for(const [index,id] of portraits.entries()){
      if(only&&!only.includes(id))continue
      const x=index%columns*tile,y=Math.floor(index/columns)*tile
      const slot=index-portraits.indexOf('villager')
      if(slot>=0&&!mounted.has(id)){
        // The source is a contact sheet. Trim seams and use a square
        // inside each frame, including the narrower final two rows.
        const row=Math.floor(slot/6),col=slot%6
        const fourth=row===0?736:750
        const spans=[0,184,368,552,fourth,row===0?920:948,1161]
        const side=Math.min(spans[col+1]-spans[col],cuts[row+1]-cuts[row])-6
        ctx.drawImage(people,(spans[col]+spans[col+1]-side)/2,
          (cuts[row]+cuts[row+1]-side)/2,side,side,x,y,tile,tile)
        continue
      }
      const type=id==='transport'?'boat':id
      const e=mounted.has(id)?{id:index+1,owner:0,type:'soldier',unit:id}:{id:index+1,owner:0,type}
      const node=fishingModel(type,colors[0],id==='transport')??model(e)
      scene.add(node)
      roofDetail(node,1)
      node.updateMatrixWorld(true)
      const bounds=new T.Box3().setFromObject(node)
      const center=bounds.getCenter(new T.Vector3())
      const size=bounds.getSize(new T.Vector3())
      const width=(type==='boat'?.93:mounted.has(id)?1.05:1.24)*Math.max(size.x,size.y,size.z)
      camera.position.set(id==='transport'?-1.35:.6,.58,1)
      camera.position.setLength(16).add(center)
      camera.lookAt(center)
      camera.zoom=2/width
      camera.updateProjectionMatrix()
      key.target.position.copy(center)
      key.position.set(6,7,4).add(center)
      Object.assign(key.shadow.camera,{left:-width,right:width,top:width,bottom:-width})
      key.shadow.camera.updateProjectionMatrix()
      renderer.render(scene,camera)
      ctx.save()
      ctx.translate(x,y)
      const backdrop=ctx.createRadialGradient(tile*.32,tile*.4,2,tile*.5,tile*.5,tile*.63)
      backdrop.addColorStop(0,'#908165')
      backdrop.addColorStop(.64,'#364444')
      backdrop.addColorStop(1,'#0e191c')
      ctx.fillStyle=backdrop
      ctx.fillRect(0,0,tile,tile)
      ctx.drawImage(renderer.domElement,0,0,tile,tile)
      ctx.restore()
      scene.remove(node)
    }
    renderer.dispose()
    return atlas.toDataURL('image/webp',.94)
  },{portraits,columns,rows,only})
  if(errors.length||!data.startsWith('data:image/webp;base64,'))throw Error(errors.join('\n')||'WebP export failed')
  await writeFile('web/portraits.webp',Buffer.from(data.split(',')[1],'base64'))
  console.log(only?.length??portraits.length,'portraits')
}finally{await browser.close()}
