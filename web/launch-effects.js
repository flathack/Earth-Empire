import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// All times measured from the confirmed boarding tick. Seeking to any time
// must give the same pose after a camera switch or a mid-flight reconnect.
const ramp=T.MathUtils.smoothstep
const jets=[]
for(const s of [-1,1])for(const t of [-1,1]){
  jets.push(new T.CylinderGeometry(.31,.055,1,16,1,true).translate(.68+s*.44,-.5,t*.44))
}
const exhaust=mergeGeometries(jets)
const hot=new T.ShaderMaterial({
  transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
  vertexShader:`varying vec2 v;
    void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 v;
    void main(){
      vec3 color=mix(vec3(1.,.32,.08),vec3(.86,.95,1.),smoothstep(.3,.96,v.y));
      gl_FragColor=vec4(color,smoothstep(.03,.78,v.y)*(.63+.14*sin(v.y*32.)));
    }`
})
const cloud=new T.PlaneGeometry(2,2)
const vapour=new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  vertexShader:`varying vec2 v;
    void main(){
      v=position.xy;
      vec4 centre=modelViewMatrix*instanceMatrix[3];
      centre.xy+=v*length(modelViewMatrix[0].xyz)*instanceMatrix[0].x;
      gl_Position=projectionMatrix*centre;
    }`,
  fragmentShader:`varying vec2 v;
    void main(){
      float r=length(v)+.055*sin(12.*v.x)*cos(14.*v.y);
      gl_FragColor=vec4(mix(vec3(.94,.92,.87),vec3(.65,.62,.56),r),.44*(1.-smoothstep(.12,1.,r)));
    }`
})

export function launchEffects(node){
  const shuttle=node.getObjectByName('shuttle'),bridge=node.getObjectByName('boarding-bridge')
  const plume=new T.Mesh(exhaust,hot)
  plume.position.y=.66
  const steam=new T.InstancedMesh(cloud,vapour,56)
  const matrix=new T.Matrix4()
  steam.frustumCulled=false
  steam.instanceMatrix.setUsage(T.DynamicDrawUsage)
  plume.raycast=steam.raycast=()=>{}
  shuttle.add(plume)
  node.add(steam)
  plume.visible=steam.visible=false
  function pose(seconds){
    const t=seconds??0
    bridge.position.x=-1.38*ramp(t,0,.33)
    const rise=Math.max(0,t-.42)
    shuttle.position.y=rise*rise*(7+rise*4)
    shuttle.visible=t<2.4
    plume.visible=shuttle.visible&&t>.24
    plume.scale.y=Math.min(.18+shuttle.position.y,5.6+.38*Math.sin(t*89))
    steam.visible=t>.24&&t<2.38
    if(!steam.visible)return
    let count=0
    for(let i=0;i<56;i++){
      const age=t-.24-i*.012
      if(age<=0||age>=1.45)continue
      const angle=i*2.39996
      const r=.5+age*(3.6+Math.sin(i*15))
      const size=(.32+age*1.35)*(1-ramp(age,.78,1.45))
      matrix.makeScale(size,size,size).setPosition(.68+r*Math.cos(angle),.47+age*age*1.6,r*Math.sin(angle))
      steam.setMatrixAt(count++,matrix)
    }
    steam.count=count
    steam.instanceMatrix.needsUpdate=true
  }
  return {pose,dispose:()=>steam.dispose()}
}
