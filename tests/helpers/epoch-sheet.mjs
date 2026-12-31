import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

export async function renderEpochSheet(out,farms=false){
  const width=farms?640:960
  await mkdir(out.slice(0,out.lastIndexOf('/')),{recursive:true})
  const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage({viewport:{width:width+20,height:1040}})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.route('**/public-epoch-studio',route=>route.fulfill({contentType:'text/html',body:
      '<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#172428}</style><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><body><canvas id="sheet" width="'+width+'" height="1020"></canvas></body>'}))
    await page.goto(origin+'/public-epoch-studio')
    const result=await page.evaluate(async farms=>{
      const T=await import('three')
      const columns=[]
      if(farms){
        const {farmModel}=await import('/farm.js')
        columns.push(['Kornspeicher',epoch=>farmModel('granary',epoch)],['Feld',epoch=>farmModel('farm',epoch)])
      }else{
        const {templeModel}=await import('/temple.js')
        const {hospitalModel}=await import('/hospital.js')
        const {universityModel}=await import('/university.js')
        for(const [name,make] of [['Tempel',templeModel],['Hospital',hospitalModel],['Universität',universityModel]])
          columns.push([name,epoch=>make(0x4398cc,epoch)])
      }
      const left=farms?58:70
      const sheet=document.getElementById('sheet'),ctx=sheet.getContext('2d')
      const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
      renderer.setSize(280,218)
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
      // Keep one metre the same size across both sheets, including the spire.
      const camera=new T.OrthographicCamera(-140/29,140/29,109/29,-109/29,.1,60)
      const center=new T.Vector3(0,2.77,0)
      camera.position.set(3.4,2.9,5.4).setLength(18).add(center)
      camera.lookAt(center)
      camera.updateMatrixWorld()
      key.target.position.copy(center)
      key.position.set(5,8,6).add(center)
      const point=new T.Vector3()
      ctx.fillStyle='#172428'
      ctx.fillRect(0,0,sheet.width,sheet.height)
      ctx.font='600 18px system-ui'
      ctx.fillStyle='#ead8b5'
      ctx.textAlign='center'
      for(const [i,label] of columns.map(([label])=>label).entries())ctx.fillText(label,left+140+i*292,26)
      const rows=[[3,'Bronzezeit'],[6,'Mittelalter'],[9,'Industriezeitalter'],[12,'Moderne']]
      for(const [r,[epoch,label]] of rows.entries()){
        ctx.save()
        ctx.translate(29,157+r*240)
        ctx.fillStyle='#ead8b5'
        ctx.rotate(-Math.PI/2)
        ctx.textAlign='center'
        ctx.fillText(label,0,8)
        ctx.restore()
        for(const [c,[,make]] of columns.entries()){
          const node=make(epoch)
          scene.add(node)
          node.updateMatrixWorld(true)
          node.traverseVisible(mesh=>{
            if(!mesh.isMesh)return
            const p=mesh.geometry.attributes.position
            for(let i=0;i<p.count;i++){
              point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).project(camera)
              if(Math.max(Math.abs(point.x),Math.abs(point.y))>.96)
                throw Error('Clipped panel '+epoch+' '+c)
            }
          })
          renderer.render(scene,camera)
          const x=left+c*292,y=48+r*240
          const grad=ctx.createLinearGradient(x,y,x,y+218)
          grad.addColorStop(0,'#40585e')
          grad.addColorStop(1,'#263b3e')
          ctx.fillStyle=grad
          ctx.fillRect(x,y,280,218)
          ctx.drawImage(renderer.domElement,x,y)
          scene.remove(node)
        }
      }
      renderer.dispose()
      return {bytes:sheet.toDataURL('image/jpeg',.9).length}
    },farms)
    assert.deepEqual(errors,[])
    assert.ok(result.bytes>25000)
    await page.locator('#sheet').screenshot({path:out,type:'jpeg',quality:90})
    console.log({out,chromium:browser.version(),bytes:result.bytes})
  }finally{await browser.close()}
}
