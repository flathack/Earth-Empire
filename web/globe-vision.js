import * as T from 'three'

// Cartesian sectors cross longitude seams and poles without special cases.
// Include the complete sight circle when rejecting a sector at a view edge.
class History {
  constructor(radius){
    this.radius=radius
    this.sectors=new Map()
    this.size=0
  }
  clear(){
    this.sectors.clear()
    this.size=0
  }
  record(up,sight,cell=up.map(n=>Math.round(n*this.radius))){
    const xyz=cell.map(n=>Math.floor(n/64))
    const key=xyz.join(',')
    let sector=this.sectors.get(key)
    if(!sector){
      const centre=new T.Vector3(...xyz.map(n=>n*64+32))
      sector={centre,extent:0,stamps:new Map(),revision:0}
      this.sectors.set(key,sector)
    }
    const index=(cell[0]&63)*4096+(cell[1]&63)*64+(cell[2]&63)
    const old=sector.stamps.get(index)
    if(old&&old.sight>=sight)return
    if(!old)this.size++
    sector.stamps.set(index,{up,sight})
    sector.extent=Math.max(sector.extent,33*Math.sqrt(3)+sight)
    sector.revision++
  }
  *values(centre,reach){
    for(const sector of this.sectors.values()){
      if(centre&&sector.centre.distanceToSquared(centre)>(reach+sector.extent)**2)continue
      yield* sector.stamps.values()
    }
  }
}

export function exploration(){
  const bodies=new Map()
  let previous,lastPacket
  return (rows,body,packet)=>{
    // Rendering a selection can reuse the same frame. Consume each delta once.
    const changed=packet&&packet!==lastPacket
    if(changed)lastPacket=packet
    const live=rows.filter(e=>e.sight>0).map(({up,sight})=>({up,sight}))
    if(!changed&&previous?.body===body&&previous.live.length===live.length&&live.every(({up,sight},i)=>{
      const old=previous.live[i]
      return sight===old.sight&&up.every((x,j)=>x===old.up[j])
    }))return previous
    if(!bodies.has(body.id))bodies.set(body.id,new History(body.radius))
    const history=bodies.get(body.id)
    if(changed){
      if(packet.reset)history.clear()
      for(const [x,y,z,cm] of packet.cm){
        const length=Math.hypot(x,y,z)
        const up=[x/length,y/length,z/length]
        history.record(up,cm/100,[x,y,z].map(n=>Math.round(n/100)))
      }
    }
    // Older servers only supply live circles.
    if(!lastPacket)for(const {up,sight} of live)history.record(up,sight)
    previous={live,history,body}
    return previous
  }
}

// Rasterise spherical caps into a screen mask with max blending. Overlapping
// circles cannot brighten each other. No longitude seam or fixed unit limit.
export function globeVision(renderer,camera,sphere){
  const scene=new T.Scene()
  const target=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  const material=new T.ShaderMaterial({
    transparent:true,blending:T.CustomBlending,blendEquation:T.MaxEquation,
    blendSrc:T.OneFactor,blendDst:T.OneFactor,depthTest:false,depthWrite:false,
    side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      attribute vec4 cap;
      attribute float strength;
      varying vec2 disc;
      varying float level,facing;
      void main(){
        vec3 up=cap.xyz;
        vec3 axis=abs(up.y)<.9?vec3(0,1,0):vec3(1,0,0);
        vec3 east=normalize(cross(up,axis));
        vec3 north=cross(up,east);
        disc=position.xy;
        level=strength;
        vec3 p=normalize(up+(east*disc.x+north*disc.y)*cap.w);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        facing=dot(normalMatrix*p,-eye.xyz);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 disc;
      varying float level,facing;
      void main(){
        if(facing<=0.)discard;
        float brightness=level*(1.-smoothstep(.82,1.,length(disc)));
        gl_FragColor=vec4(vec3(brightness),1.);
      }`
  })
  let mesh,capacity=0,last
  const uniforms=sphere.material.uniforms
  uniforms.vision={value:target.texture}
  uniforms.viewport={value:new T.Vector2()}
  function sync(state){
    if(last===state)return false
    last=state
    return true
  }
  const frustum=new T.Frustum(),matrix=new T.Matrix4(),bounds=new T.Sphere()
  let cached=[],lastUpload
  function upload(){
    const {body,live,history}=last
    camera.updateMatrixWorld()
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(matrix)
    const visible=[]
    let count=live.length
    for(const sector of history.sectors.values()){
      bounds.center.copy(sector.centre).multiplyScalar(1/body.radius).applyQuaternion(sphere.quaternion)
      bounds.radius=sector.extent/body.radius
      if(bounds.center.dot(camera.position)+bounds.radius*camera.position.length()<1||!frustum.intersectsSphere(bounds))continue
      visible.push(sector)
      count+=sector.stamps.size
    }
    if(lastUpload===last&&visible.length===cached.length&&visible.every((s,i)=>s===cached[i]))return
    const historyChanged=visible.length!==cached.length||visible.some((s,i)=>
      s!==cached[i]||s.revision!==s.uploaded)
    cached=visible
    lastUpload=last
    const grow=!mesh||count>capacity
    if(grow){
      if(mesh){mesh.removeFromParent();mesh.geometry.dispose()}
      capacity=Math.max(32,count*2)
      const geometry=new T.InstancedBufferGeometry()
      const plane=new T.PlaneGeometry(2,2,6,6)
      geometry.setIndex(plane.index)
      geometry.setAttribute('position',plane.attributes.position)
      geometry.setAttribute('cap',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4))
      geometry.setAttribute('strength',new T.InstancedBufferAttribute(new Float32Array(capacity),1))
      mesh=new T.Mesh(geometry,material)
      mesh.frustumCulled=false
      scene.add(mesh)
    }
    const {cap,strength}=mesh.geometry.attributes
    let i=0
    function add({up,sight},level){
      cap.setXYZW(i,...up,Math.tan(sight/body.radius))
      strength.setX(i++,level)
    }
    if(grow||historyChanged){
      for(const sector of visible){
        for(const stamp of sector.stamps.values())add(stamp,.35)
        sector.uploaded=sector.revision
      }
    }else i=count-live.length
    const start=grow||historyChanged?0:i
    for(const stamp of live)add(stamp,1)
    for(const attr of [cap,strength]){
      attr.clearUpdateRanges()
      if(count>start){
        attr.addUpdateRange(start*attr.itemSize,(count-start)*attr.itemSize)
        attr.needsUpdate=true
      }
    }
    mesh.geometry.instanceCount=i
  }
  function render(){
    if(!last)return
    upload()
    const size=renderer.getDrawingBufferSize(uniforms.viewport.value)
    target.setSize(Math.ceil(size.x/2),Math.ceil(size.y/2))
    mesh.quaternion.copy(sphere.quaternion)
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
  }
  return {sync,render}
}

// The tactical view uses the same sightings projected into its 80 m window.
export function tacticalMask(software=false){
  const mask=document.createElement('canvas')
  mask.width=mask.height=600
  const fog=mask.getContext('2d',{willReadFrequently:software})
  let last,origin
  return (ctx,vision,centre,project,scale)=>{
    if(last!==vision||origin!==centre){
      last=vision
      origin=centre
      fog.globalCompositeOperation='source-over'
      fog.fillStyle='#061118'
      fog.fillRect(0,0,600,600)
      fog.globalCompositeOperation='destination-out'
      function circles(stamps,opacity){
        fog.globalAlpha=opacity
        fog.beginPath()
        for(const {up,sight} of stamps){
          if(vision.body.radius*scale*Math.PI>=850&&centre.x*up[0]+centre.y*up[1]+centre.z*up[2]<0)continue
          const [x,y]=project(up),r=Math.max(1,sight*scale)
          if(x<-r||y<-r||x>600+r||y>600+r)continue
          fog.moveTo(x+r,y)
          fog.arc(x,y,r,0,Math.PI*2)
        }
        fog.fill()
      }
      // The chart is equidistant from its centre. Include the far corners.
      const originMetres=centre.clone().multiplyScalar(vision.body.radius)
      circles(vision.history.values(originMetres,425/scale),.5)
      circles(vision.live,1)
    }
    ctx.drawImage(mask,0,0)
  }
}
