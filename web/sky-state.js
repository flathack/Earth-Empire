import * as T from 'three'
import {lightning,seasonAt,smooth,snowCover,sunAt,weatherAt,worldClock} from './world-clock.js'
import {hash} from './planet-biome.js'

// Shared by every leaf, blade and ground material. Neutral on older maps.
export const seasonUniforms={
  leafSeason:{value:new T.Vector4(1,1,1,0)},
  groundSeason:{value:new T.Vector4(0,0,0,0)}, // snow, autumn, wetness, cloud shade
  skyWind:{value:new T.Vector2()},
  roofSnow:{value:0},
  // Turns world space into fixed metres. On a globe up points outwards.
  snowTurn:{value:new T.Matrix3()},
  snowGlobe:{value:0}
}
export function calmSeason(){
  seasonUniforms.leafSeason.value.set(1,1,1,0)
  seasonUniforms.groundSeason.value.set(0,0,0,0)
  seasonUniforms.roofSnow.value=0
  seasonUniforms.snowTurn.value.identity()
  seasonUniforms.snowGlobe.value=0
}

// Snow settles on the upward faces of a building. Shared materials keep
// their identity, so team colours, cutaways and detail levels still work.
const dressed=new WeakSet()
export function snowy(root){
  root.traverse(({material})=>{
    for(const mat of Array.isArray(material)?material:[material]){
      if(!mat||dressed.has(mat)||!mat.isMeshStandardMaterial&&!mat.isMeshLambertMaterial)continue
      dressed.add(mat)
      const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey()
      mat.customProgramCacheKey=()=>key+'-snow'
      mat.onBeforeCompile=(shader,renderer)=>{
        compile.call(mat,shader,renderer)
        for(const name of ['roofSnow','snowTurn','snowGlobe'])shader.uniforms[name]=seasonUniforms[name]
        shader.fragmentShader='uniform float roofSnow,snowGlobe; uniform mat3 snowTurn;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          if(roofSnow>.01){
            vec3 snowSpot=cameraPosition-vViewPosition*mat3(viewMatrix),snowAt=snowTurn*snowSpot;
            float snowUp=dot(normal*mat3(viewMatrix),snowGlobe>0.?normalize(snowSpot):vec3(0.,1.,0.));
            // Uneven edges open into patches as the cover thaws.
            float drifted=.5+.17*sin(snowAt.x*2.3+1.1*sin(snowAt.z*1.7+snowAt.y))+.16*sin(snowAt.z*2.9+.9*sin(snowAt.x*2.1)+snowAt.y*1.3)+.09*sin(snowAt.x*6.1+snowAt.z*3.3)*sin(snowAt.z*5.3-snowAt.x*2.);
            float settled=smoothstep(.28,.62,snowUp+.1*drifted)*smoothstep(.94-1.12*roofSnow,1.2-1.12*roofSnow,drifted);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.86,.92)*(.9+.1*drifted),settled*.96);
          }`)
      }
      mat.needsUpdate=true
    }
  })
}
const latitudes=[.82,1.02,.45,.12]
const C=hex=>new T.Color(hex)
const noon=C(0xffe6bd),dusk=C(0xff9a55),moon=C(0x9fb9ff),daySky=C(0xf1f6ff),nightSky=C(0x93abea),dayGround=C(0xa69578),nightGround=C(0x4d5878)
const haze=C(0xdce6e6),nightHaze=C(0x24304a),duskHaze=C(0xd9a98a),rainHaze=C(0x9aa6ac),dust=C(0xd8b98a)

// Falling drops or flakes wrap inside a box around the focus.
// `unit` is the length of a metre in the scene.
export function precipitation(clock,amount,unit=1){
  const n=3200,drops=new Float32Array(6*n),flakes=new Float32Array(3*n),tail=new Float32Array(2*n)
  for(let i=0;i<n;i++){
    const p=[hash(i,1,5)*80,hash(i,2,5)*36,hash(i,3,5)*80]
    drops.set(p,6*i);drops.set(p,6*i+3)
    flakes.set(p,3*i)
    tail[2*i+1]=1
  }
  const box=`
      vec3 home=modelMatrix[3].xyz*${unit===1?'1.':'0.'};
      vec3 fallen=FALL;
      transformed.xz=mod(fallen.xz-home.xz,80.)-40.;
      transformed.y=mod(fallen.y-home.y,36.)-2.;`
  const prepare=(material,key,attribute,fall,tint)=>{
    material.customProgramCacheKey=()=>key+unit
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{elapsed:clock,amount,skyWind:seasonUniforms.skyWind})
      shader.vertexShader=attribute+'uniform float elapsed; uniform vec2 skyWind; varying float ticket;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\nticket=fract(position.x*7.31+position.z*3.17);'+box.replace('FALL',fall)+tint)
      shader.fragmentShader='uniform vec2 amount; varying float ticket;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`#include <color_fragment>
          if(ticket>amount.${key==='rain'?'x':'y'})discard;
          ${key==='rain'?'':'diffuseColor.a*=1.-smoothstep(.15,.5,length(gl_PointCoord-.5));'}`)
    }
    return material
  }
  const rain=new T.BufferGeometry(),snow=new T.BufferGeometry()
  rain.setAttribute('position',new T.BufferAttribute(drops,3))
  rain.setAttribute('tail',new T.BufferAttribute(tail,1))
  snow.setAttribute('position',new T.BufferAttribute(flakes,3))
  const streaks=new T.LineSegments(rain,prepare(new T.LineBasicMaterial({color:0xc9d8e2,transparent:true,opacity:.34,depthWrite:false}),'rain',
    'attribute float tail;','position+vec3(skyWind.x*elapsed*5.,-elapsed*(21.+6.*fract(position.x*3.)),skyWind.y*elapsed*5.)',
    'transformed+=tail*vec3(skyWind.x*.2,-.85,skyWind.y*.2);'))
  const flurry=new T.Points(snow,prepare(new T.PointsMaterial({color:0xffffff,size:.13*unit,transparent:true,opacity:.85,depthWrite:false}),'snowfall',
    '','position+vec3(elapsed*skyWind.x*2.4+.8*sin(elapsed*.9+position.y),-elapsed*(1.5+fract(position.x*3.)),elapsed*skyWind.y*2.4)',''))
  streaks.name='rain';flurry.name='snowfall'
  for(const mesh of [streaks,flurry]){mesh.frustumCulled=false;mesh.renderOrder=6;mesh.visible=false}
  return [streaks,flurry]
}

// Drives the lights, the haze, falling rain or snow and the seasonal tints.
export function skyState(scene,sun,sky,{climate,seed,lite}){
  const clock={value:0},amount={value:new T.Vector2()},fixed={sun:sun.color.clone(),power:sun.intensity,hemisphere:sky.intensity}
  const parts=lite?[]:precipitation(clock,amount)
  if(parts.length)scene.add(...parts)
  let checked=-1,cover=0,thaw=0
  const tone=new T.Color(),direction=new T.Vector3(),state={daylight:1,cloud:0,night:0}
  return Object.assign((seconds,frame,center,enabled=true)=>{
    clock.value=frame%4096
    const time=worldClock(enabled?seconds:0),latitude=latitudes[climate]
    const season=seasonAt(time.year,climate===0?latitude:0)
    const weather=enabled?weatherAt(seconds,seed,climate,season.cold):{cloud:0,wind:.3,rain:0,snow:climate===1?.35:0,fog:0,storm:0}
    const [east,up,north]=sunAt(time,latitude)
    const light=smooth(-.06,.24,up),glow=smooth(-.14,.05,up)*(1-smooth(.1,.42,up)),shade=1-.62*weather.cloud
    // Below the horizon the moon takes over from the opposite side.
    const risen=up>-.03
    direction.set(risen?east:-east,Math.max(.3,Math.abs(up)),risen?-north:north).normalize()
    sun.position.copy(direction).multiplyScalar(62).add(center)
    sun.color.copy(risen?tone.copy(noon).lerp(dusk,glow):moon)
    const flash=lightning(frame,seed,weather.storm)
    sun.intensity=risen?fixed.power*light*shade:2.1*smooth(-.03,-.2,up)*(1-.5*weather.cloud)
    sky.color.copy(nightSky).lerp(daySky,light)
    sky.groundColor.copy(nightGround).lerp(dayGround,light)
    sky.intensity=fixed.hemisphere*(.86+.14*light)*(1+.16*weather.cloud*light)+5*flash
    scene.fog.color.copy(nightHaze).lerp(tone.copy(haze).lerp(rainHaze,weather.cloud*.8),light).lerp(duskHaze,glow*.45*(1-weather.cloud))
    if(climate===2)scene.fog.color.lerp(dust,.5*light*weather.wind)
    scene.fog.density*=1+1.7*weather.fog+.9*weather.rain+1.1*weather.snow
    amount.value.set(weather.rain,weather.snow)
    if(parts.length){
      parts[0].visible=weather.rain>.02
      parts[1].visible=weather.snow>.02
      for(const part of parts)part.position.copy(center)
    }
    seasonUniforms.skyWind.value.set(weather.wind,.35*weather.wind)
    // The history of the last showers changes slowly.
    const moment=Math.floor(seconds*2)
    if(moment!==checked){
      checked=moment
      cover=enabled?snowCover(seconds,seed,climate):climate===1?.5:0
      thaw=enabled?Math.min(1,Math.max(0,snowCover(Math.max(0,seconds-25),seed,climate)-cover)*14):0
    }
    seasonUniforms.roofSnow.value=cover
    const snow=climate===0?cover:0,autumn=climate===0?season.autumn:0
    seasonUniforms.groundSeason.value.set(snow,autumn,Math.max(weather.rain,weather.cloud*.3,thaw),weather.cloud)
    const leaf=seasonUniforms.leafSeason.value
    if(climate===0)leaf.set(1+1.35*autumn-.15*snow,1-.06*autumn-.25*snow,1-.55*autumn,snow*.62)
    else leaf.set(1,1,1,0)
    return Object.assign(state,{daylight:light,night:1-light,time,season,weather,flash,direction})
  },{dispose(){for(const part of parts){part.removeFromParent();part.geometry.dispose();part.material.dispose()}}})
}

const labels={de:{season:['Frühling','Sommer','Herbst','Winter'],rain:'Regen',storm:'Gewitter',snow:'Schneefall',fog:'Nebel',cloud:'bewölkt',clear:'klar'},
  en:{season:['Spring','Summer','Autumn','Winter'],rain:'Rain',storm:'Thunderstorm',snow:'Snowfall',fog:'Fog',cloud:'cloudy',clear:'clear'}}
// For example "Sommer · 14:20 · Regen".
export function skyLabel({time,weather},lang){
  const text=labels[lang]??labels.en,minutes=Math.floor((time.hour/Math.PI/2+.5)*96)*15
  const kind=weather.storm>.25?'storm':weather.rain>.12?'rain':weather.snow>.12?'snow':weather.fog>.4?'fog':weather.cloud>.45?'cloud':'clear'
  return text.season[time.season]+' · '+String(Math.floor(minutes/60)%24).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')+' · '+text[kind]
}
