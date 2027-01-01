import * as T from 'three'

// Record only terrain the seat actually saw. A stamp keeps the original
// direction, never a snapped grid centre or an entity from an older frame.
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
    if(!bodies.has(body.id))bodies.set(body.id,new Map())
    const history=bodies.get(body.id)
    if(changed){
      if(packet.reset)history.clear()
      for(const [x,y,z,cm] of packet.cm){
        const length=Math.hypot(x,y,z)
        const up=[x/length,y/length,z/length]
        const key=[x,y,z].map(n=>Math.round(n/100)).join(',')
        const sight=cm/100
        if((history.get(key)?.sight??0)<sight)history.set(key,{up,sight})
      }
    }
    // Older servers only supply live circles.
    if(!lastPacket)for(const stamp of live){
      const key=stamp.up.map(x=>Math.round(x*body.radius)).join(',')
      if((history.get(key)?.sight??0)<stamp.sight)history.set(key,stamp)
    }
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
    const {body,live,history}=state
    const count=history.size+live.length
    if(!mesh||count>capacity){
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
    for(const stamp of history.values())add(stamp,.35)
    for(const stamp of live)add(stamp,1)
    cap.needsUpdate=strength.needsUpdate=true
    mesh.geometry.instanceCount=i
    return true
  }
  function render(){
    if(!mesh)return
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
export function tacticalMask(){
  const mask=document.createElement('canvas')
  mask.width=mask.height=600
  const fog=mask.getContext('2d')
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
          if(centre.x*up[0]+centre.y*up[1]+centre.z*up[2]<0)continue
          const [x,y]=project(up),r=sight*scale
          if(x<-r||y<-r||x>600+r||y>600+r)continue
          fog.moveTo(x+r,y)
          fog.arc(x,y,r,0,Math.PI*2)
        }
        fog.fill()
      }
      circles(vision.history.values(),.5)
      circles(vision.live,1)
    }
    ctx.drawImage(mask,0,0)
  }
}
