import * as T from 'three'
import {cloudChart,cloudStage,cloudTurn,moisture,planetState,planetTime,snowLine,woodland} from './planet-climate.js'
import {lightning,planetSun,seasonAt,smooth} from './world-clock.js'
import {calmSeason,precipitation,seasonUniforms} from './sky-state.js'

const W=384,H=192,FW=256,FH=128
const C=hex=>new T.Color(hex)
const noon=C(0xffefd7),dusk=C(0xff9a55),moon=C(0x9fb9ff),daySky=C(0xf1f6ff),nightSky=C(0x93abea),dayGround=C(0xa69578),nightGround=C(0x4d5878)
const texture=(w,h)=>{
  const map=new T.DataTexture(new Uint8Array(4*w*h),w,h)
  map.wrapS=T.RepeatWrapping
  map.magFilter=map.minFilter=T.LinearFilter
  return map
}

// Keep an effect inside the area the player currently sees.
export function sighted(material,{vision,viewport}){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-sighted'
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer)
    Object.assign(shader.uniforms,{vision,viewport})
    shader.fragmentShader='uniform sampler2D vision; uniform vec2 viewport;\n'+shader.fragmentShader
      .replace('void main() {','void main() {\n  if(texture2D(vision,gl_FragCoord.xy/viewport).r<.62)discard;')
  }
  return material
}

// Turns the planet through its day and year. The server only contributes
// the seed and the tick. Nothing here changes a rule of the match.
export function globeSky({scene,sphere,camera,uniforms,sun,sky,software}){
  const climate=texture(W,H),fronts=texture(FW,FH)
  uniforms.climate.value=climate
  uniforms.fronts.value=fronts
  const drops={value:0},amount={value:new T.Vector2()}
  // Rain and snow fall inside a box above the observed ground. Its Y axis
  // points away from the planet.
  const shower=new T.Group()
  shower.rotation.x=Math.PI/2
  shower.position.z=1
  shower.visible=false
  scene.add(shower)
  let parts=[],scale=0
  const fixed={sun:sun.intensity,sky:sky.intensity}
  let seed,body,radius,dawn,stage=-1,tick=0,tickMs=100,received=0,running=false,state=null,computed=-1
  const inverse=new T.Quaternion(),up=new T.Vector3(),direction=new T.Vector3(),tone=new T.Color(),key=new T.Vector3()
  // A new planet: paint its climate once. The first town starts in the morning.
  function terrain(id,nextRadius,nextSeed){
    radius=nextRadius
    uniforms.airless.value=id===1
    if(seed===nextSeed&&body===id)return
    seed=nextSeed;body=id;stage=-1;computed=-1
    const {data}=climate.image
    for(let j=0;j<H;j++){
      const b=Math.PI*(1-(j+.5)/H),r=Math.sin(b),y=Math.cos(b)
      for(let i=0;i<W;i++){
        const a=2*Math.PI*(i+.5)/W,point=[-r*Math.cos(a),y,r*Math.sin(a)],k=4*(j*W+i)
        data[k]=255*moisture(point,seed+id)
        data[k+1]=255*woodland(point,seed+id)
        data[k+3]=255
      }
    }
    climate.needsUpdate=true
  }
  const seconds=()=>tick*tickMs/1000+Math.min(1,(performance.now()-received)/tickMs)*tickMs/1000
  function clock(nextTick,nextMs,home){
    if(nextTick!==tick||!running)received=performance.now()
    tick=nextTick;tickMs=nextMs;running=true
    dawn=home
  }
  function calm(){
    uniforms.cycle.value=0
    uniforms.snowLines.value.set(snowLine(.25),snowLine(.25))
    uniforms.autumn.value.set(0,0)
    uniforms.nearby.value.set(0,0,0,0)
    shower.visible=false
    calmLight()
    calmSeason()
  }
  function update(enabled,metres){
    if(seed===undefined)return
    if(!running){calm();state=null;return}
    const now=enabled?seconds():0
    inverse.copy(sphere.quaternion).invert()
    up.set(0,0,1).applyQuaternion(inverse)
    // History and weather change slowly. Recompute after time or travel.
    const moment=Math.floor(now*2)
    if(moment!==computed||up.distanceToSquared(key)*radius*radius>400||state?.enabled!==enabled){
      computed=moment
      key.copy(up)
      state=planetState(up.toArray(),seed+body,now,dawn)
      state.enabled=enabled
      if(body===1)Object.assign(state,{snow:0,climate:0,weather:{cloud:0,wind:0,rain:0,snow:0,fog:0,storm:0}})
    }
    const year=state.time.year,near=uniforms.nearby.value
    near.set(state.snow,enabled?Math.max(state.weather.rain,.3*state.weather.cloud):0,enabled?state.weather.cloud:0,0)
    uniforms.snowLines.value.set(snowLine(year),snowLine(year,true))
    uniforms.autumn.value.set(seasonAt(year,.9).autumn,seasonAt(year,-.9).autumn)
    uniforms.elapsed.value=now%4096
    const autumn=state.climate===0?state.season.autumn:0,snow=state.snow
    const leaf=seasonUniforms.leafSeason.value
    if(state.climate===0)leaf.set(1+1.35*autumn-.15*snow,1-.06*autumn-.25*snow,1-.55*autumn,snow*.62)
    else leaf.set(1,1,1,0)
    seasonUniforms.roofSnow.value=snow
    seasonUniforms.snowTurn.value.setFromMatrix4(turn.makeRotationFromQuaternion(inverse)).multiplyScalar(radius)
    seasonUniforms.snowGlobe.value=1
    if(!enabled){
      calmLight()
      uniforms.cycle.value=0
      shower.visible=false
      return
    }
    const [next,mix]=cloudStage(now)
    if(next!==stage){
      cloudChart(fronts.image.data,FW,FH,0,seed+body,next)
      cloudChart(fronts.image.data,FW,FH,1,seed+body,next+1)
      fronts.needsUpdate=true
      stage=next
    }
    const turned=cloudTurn(now)
    uniforms.frontMix.value=mix
    uniforms.frontTurn.value.set(Math.cos(turned),Math.sin(turned))
    uniforms.cycle.value=1
    direction.set(...planetSun(planetTime(now,dawn))).applyQuaternion(sphere.quaternion)
    uniforms.sunward.value.copy(direction)
    const height=direction.z,light=smooth(-.06,.24,height),glow=smooth(-.14,.05,height)*(1-smooth(.1,.42,height))
    const {weather}=state,risen=height>-.03
    // Below the horizon the moon takes over from the opposite side. Low
    // light is lifted, otherwise one tower would darken a whole village.
    if(!risen){direction.x*=-1;direction.y*=-1}
    direction.z=Math.max(.34,Math.abs(height))
    direction.normalize()
    sun.position.copy(direction).multiplyScalar(98/radius)
    sun.position.z+=1
    sun.color.copy(risen?tone.copy(noon).lerp(dusk,glow):moon)
    const flash=lightning(now,seed,weather.storm)
    sun.intensity=risen?fixed.sun*light*(1-.62*weather.cloud):1.7*smooth(-.03,-.2,height)*(1-.5*weather.cloud)
    sky.color.copy(nightSky).lerp(daySky,light)
    sky.groundColor.copy(nightGround).lerp(dayGround,light)
    sky.intensity=fixed.sky*(.86+.14*light)*(1+.16*weather.cloud*light)+4*flash
    uniforms.flash.value=flash
    shower.visible=metres<230&&(weather.rain>.02||weather.snow>.02)
    if(shower.visible){
      if(scale!==radius){
        shower.clear()
        for(const part of parts){part.geometry.dispose();part.material.dispose()}
        parts=precipitation(drops,amount,1/radius)
        for(const {material} of parts)sighted(material,uniforms)
        shower.add(...parts)
        shower.scale.setScalar(1/radius)
        scale=radius
      }
      drops.value=now%4096
      amount.value.set(weather.rain,weather.snow)
      seasonUniforms.skyWind.value.set(weather.wind,.35*weather.wind)
      parts[0].visible=weather.rain>.02
      parts[1].visible=weather.snow>.02
      for(const part of parts){part.visible&&=!software;part.material.opacity=part===parts[0]?.34:.85}
    }
  }
  const turn=new T.Matrix4()
  function calmLight(){
    sun.color.copy(noon);sun.intensity=fixed.sun
    sky.color.copy(daySky);sky.groundColor.copy(dayGround);sky.intensity=fixed.sky
    sun.position.set(-45/radius,52/radius,1+70/radius)
    uniforms.flash.value=0
  }
  return {terrain,clock,update,stop(){running=false},read:()=>running?state:null}
}
