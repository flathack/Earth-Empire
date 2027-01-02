import * as T from 'three'
import {wearShader} from './settlement-wear.js'
import {ICE} from './planet-climate.js'
import {seaShader,seaUniforms} from './globe-sea.js'

// Ground, sea, ice, clouds and daylight of a whole planet in one pass.
// `metres` is zero in the atlas, where no near ground is ever visible.
export const surfaceUniforms=()=>({
  climate:{value:null},fronts:{value:null},frontMix:{value:0},frontTurn:{value:new T.Vector2(1,0)},
  sunward:{value:new T.Vector3()},cycle:{value:0},snowLines:{value:new T.Vector2(ICE,ICE)},autumn:{value:new T.Vector2()},
  nearby:{value:new T.Vector4()},elapsed:{value:0},flash:{value:0},airless:{value:false},
  ...seaUniforms()
})

// Same daylight for the ground and the mountains standing on it.
export const daylight=`
  float dayShare(float height){return cycle>0.?smoothstep(-.1,.22,height):1.;}
  vec3 nightTone(float height,float near){
    // The near view keeps enough moonlight to play by.
    return mix(vec3(.085,.12,.21),vec3(.48,.56,.78),near)*(.8+.45*max(0.,-height));
  }
  vec3 duskTone(float height){return cycle>0.?mix(vec3(1.3,.78,.5),vec3(1.),smoothstep(.02,.38,height)):vec3(1.);}
`
// Unexplored ground stays black up close. From orbit, continents shine
// faintly through the haze.
export const sightline=`
  vec3 throughSight(vec3 full,float orbit,float rim){
    float sight=texture2D(vision,gl_FragCoord.xy/viewport).r,grey=dot(full,vec3(.21,.72,.07));
    vec3 hidden=mix(vec3(.002,.006,.010),mix(vec3(grey),full,.7)*.34+vec3(.002,.006,.012),orbit)+vec3(.012,.026,.034)*rim;
    vec3 memory=mix(vec3(grey),full,.35+.4*orbit)*mix(.38,.6,orbit);
    return mix(mix(hidden,memory,smoothstep(.0,.35,sight)),full,smoothstep(.35,1.,sight));
  }
`

export function surfaceMaterial(uniforms){
  return new T.ShaderMaterial({uniforms,
  vertexShader:`
    varying vec2 coord;
    uniform vec3 sunward;
    uniform float cycle;
    varying vec3 local,normalEye,eye,towards,beam;
    void main(){
      coord=uv;
      local=position;
      normalEye=normalMatrix*normal;
      vec4 view=modelViewMatrix*vec4(position,1.);
      eye=-view.xyz;
      towards=eye*mat3(modelViewMatrix);
      beam=(cycle>0.?mat3(viewMatrix)*sunward:vec3(-.72,.45,.76))*mat3(modelViewMatrix);
      gl_Position=projectionMatrix*view;
    }`,
  fragmentShader:wearShader+seaShader+`
    uniform sampler2D relief,grass,stone,vision,climate,fronts;
    uniform vec2 viewport,frontTurn,snowLines,autumn;
    uniform vec3 sunward;
    uniform vec4 nearby; // snow, wetness, cloud, share of the near view
    uniform float metres,frontMix,cycle,elapsed,flash;
    uniform bool moon,airless;
    varying vec2 coord;
    varying vec3 local,normalEye,eye,towards,beam;
    // World-space projections keep ground detail anchored across the poles
    // and the atlas longitude seam, even when the camera rolls.
    vec3 surfaceColor(sampler2D scan,vec3 p,vec3 weight){
      return texture2D(scan,p.yz).rgb*weight.x+texture2D(scan,p.xz).rgb*weight.y+
        texture2D(scan,p.xy).rgb*weight.z;
    }
    float heightAt(vec2 uv){
      vec2 rg=texture2D(relief,uv).rg;
      return dot(rg,vec2(256.,1.))/257.-.5;
    }
    float corner(vec3 p){
      p=fract(p*.3183099+.1)*17.;
      return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
    }
    float grain(vec3 p){
      vec3 i=floor(p),f=p-i;
      f=f*f*(3.-2.*f);
      return mix(mix(mix(corner(i),corner(i+vec3(1,0,0)),f.x),mix(corner(i+vec3(0,1,0)),corner(i+vec3(1,1,0)),f.x),f.y),
        mix(mix(corner(i+vec3(0,0,1)),corner(i+vec3(1,0,1)),f.x),mix(corner(i+vec3(0,1,1)),corner(i+vec3(1,1,1)),f.x),f.y),f.z);
    }
    // Explicit gradients hide the seam of the chart.
    vec2 chartAt(vec3 up){return vec2(fract(atan(up.z,-up.x)/6.2831853),acos(clamp(-up.y,-1.,1.))/3.14159265);}
    float aridity(float lat,float moist){return smoothstep(.15,.26,lat)*(1.-smoothstep(.42,.56,lat))*(1.-smoothstep(.46,.7,moist));}
    float tropics(float lat,float moist){return 1.-smoothstep(.16,.3,lat+(.5-moist)*.14);}
    float frontAt(vec3 up){
      vec3 moved=vec3(up.x*frontTurn.x+up.z*frontTurn.y,up.y,up.z*frontTurn.x-up.x*frontTurn.y);
      vec2 both=textureLod(fronts,chartAt(moved),0.).rg;
      float moist=textureLod(climate,chartAt(up),0.).r,lat=abs(up.y);
      return mix(both.x,both.y,frontMix)+.3*(moist-.5)-.3*aridity(lat,moist)+.08*tropics(lat,moist);
    }
    ${daylight}${sightline}
    void main(){
      float level=heightAt(coord);
      vec3 n=normalize(normalEye),v=normalize(eye),up=normalize(local);
      vec3 light=cycle>0.?normalize(mat3(viewMatrix)*sunward):normalize(vec3(-.72,.45,.76));
      float lat=abs(up.y),depth=max(0.,-level);
      vec2 clim=texture2D(climate,coord).rg;
      float arid=aridity(lat,clim.r),tropic=tropics(lat,clim.r),cool=smoothstep(.58,.84,lat);
      float wood=clim.g*(1.-arid)*(1.-smoothstep(.84,.95,lat))*smoothstep(.004,.02,level);
      float uneven=(clim.r-.5)*.12+(clim.g-.5)*.1+(grain(up*60.)-.5)*.05;
      float rime=(up.y<0.?snowLines.y:snowLines.x),leaf=(up.y<0.?autumn.y:autumn.x)*smoothstep(.36,.5,lat);
      float snow=smoothstep(rime-.045,rime+.045,lat+uneven+.55*max(0.,level-.2));
      float near=metres>0.?1.-smoothstep(130.,540.,length(eye)*metres):0.;

      vec3 ocean=mix(vec3(.045,.43,.42),vec3(.009,.11,.21),smoothstep(.0,.06,depth));
      ocean=mix(ocean,vec3(.004,.023,.064),smoothstep(.03,.24,depth));
      ocean=mix(ocean,ocean*vec3(.72,.86,1.)+vec3(.012,.02,.028),cool);
      // Waves, seabed and surf around the camera.
      Sea sea;
      sea.on=0.;
      if(metres>0.&&!airless&&!moon){
        // Surf and beaches carry further than blades of grass.
        float carry=1.-smoothstep(430.,950.,length(eye)*metres);
        if(carry>0.)sea=seaState(up,metres,elapsed);
        sea.on*=carry;
      }
      vec3 tilt=vec3(0.);
      float shore=smoothstep(-.001,.001,level),bright=cycle>0.?smoothstep(.05,.5,dot(n,light)):1.;
      if(sea.on>0.){
        if(sea.shore<sea.run+.4)ocean=mix(ocean,nearSea(sea,ocean,tropic,cool,elapsed,bright,tilt),sea.on);
        shore=mix(shore,smoothstep(-.12,.16,sea.shore-sea.run),sea.on);
      }
      // Pack ice breaks up into floes towards its edge.
      float pack=smoothstep(.0,.1,lat+uneven*.8-mix(rime+.05,${ICE.toFixed(2)},.35));
      if(pack>0.&&!airless){
        float crack=abs(grain(up*46.)-.5)*.62+abs(grain(up*110.+3.)-.5)*.5;
        float floe=smoothstep(.0,.05,crack-.27*(1.-pack)-.012);
        vec3 ice=vec3(.70,.80,.86)*(.9+.14*grain(up*150.));
        if(sea.on>0.){
          // Up close the sheet shows its plates, pressure ridges and open leads.
          vec2 q=stray(sea.q);
          float lead=texture2D(ripples,q/88.).a,plate=texture2D(ripples,q.yx/21.).a,rough=texture2D(ripples,sea.q/13.).b;
          floe*=mix(1.,1.-smoothstep(.80,.93,lead+.05*rough),sea.on);
          ice=mix(ice,ice*(.86+.2*rough)+.10*smoothstep(.72,.95,plate)-vec3(.10,.05,.02)*smoothstep(.55,.8,lead),sea.on);
        }
        ocean=mix(ocean,ice,floe*smoothstep(0.,.25,pack));
      }

      vec3 land=mix(vec3(.075,.15,.045),vec3(.022,.105,.026),tropic);
      land=mix(land,vec3(.125,.135,.075),cool);
      land=mix(land,vec3(.44,.30,.135)*(.88+.3*grain(up*34.)),arid);
      vec3 canopy=mix(mix(vec3(.028,.078,.022),vec3(.010,.062,.014),tropic),vec3(.03,.066,.042),cool);
      land=mix(land,canopy,.82*smoothstep(.42,.7,wood));
      land=mix(land,mix(vec3(.25,.155,.04),vec3(.23,.085,.022),clim.g),leaf*.72*(1.-.7*cool));
      land=mix(vec3(.62,.49,.25),land,smoothstep(.0,.012,level));
      float middle=metres>0.?1.-smoothstep(900.,2600.,length(eye)*metres):0.,high=1.-.75*middle;
      land=mix(land,mix(vec3(.20,.19,.11),vec3(.40,.24,.12),arid),smoothstep(.10,.26,level)*.7*high);
      land=mix(land,vec3(.21,.17,.13),smoothstep(.2,.33,level)*high);
      if(middle>0.){
        // Meadows, thickets and bare spots between the near and the orbit view.
        float patches=.6*grain(up*metres/46.)+.4*grain(up*metres/13.);
        land*=mix(1.,.62+.76*patches,middle);
        land=mix(land,canopy*(.7+.6*grain(up*metres/5.)),middle*(1.-arid)*smoothstep(.52,.64,patches+.35*(wood-.5))*.8);
      }
      if(airless)land=mix(vec3(.20,.20,.215),vec3(.42,.42,.44),smoothstep(-.1,.2,level+uneven));
      else land=mix(land,vec3(.80,.87,.92),snow*(1.-.34*smoothstep(.45,.75,wood)));

      vec3 p=up*metres;
      if(near>0.){
        vec3 weight=pow(abs(up),vec3(6.));
        weight/=dot(weight,vec3(1.));
        vec3 detail=surfaceColor(grass,p/13.,weight),gravel=surfaceColor(stone,p/9.,weight);
        float blend=.5+.24*sin(dot(p,vec3(.11,.04,.16)))+.26*cos(dot(p,vec3(.05,-.21,.07)));
        vec3 tint=mix(mix(vec3(.86,1.12,.78),vec3(.58,1.0,.46),tropic),vec3(.98,1.02,.9),cool);
        vec3 meadow=detail*mix(tint,tint*vec3(1.32,.94,.62),leaf*.8);
        vec3 ground=mix(meadow,gravel,.08+.42*smoothstep(.55,.95,blend));
        float speck=dot(gravel,vec3(.4,.4,.2)),turf=dot(detail,vec3(.8,1.3,.7));
        ground=mix(ground,vec3(.52,.355,.18)*(.62+1.05*speck)*(.9+.22*blend),arid*.9);
        if(moon)ground=gravel*vec3(.79,.82,.96);
        vec3 wear=settlementMask(p);
        vec3 chips=surfaceColor(stone,p/3.2,weight);
        float scuff=turf-.31+.18*sin(dot(p,vec3(2.4,1.1,3.8)));
        vec3 yard=trodden(ground,wear,chips,gravel,scuff);
        ground=moon?mix(ground,yard.bgr*.7,.65):yard;
        ground*=1.-.34*nearby.y;
        // Snow lies thinner where people walk and opens into patches.
        float bed=.3*grain(p/7.)+.3*grain(p/2.1+5.)+.4*clamp(turf*1.4,0.,1.);
        float lies=nearby.x*1.35-.5*max(wear.r,wear.g)*(1.-.45*nearby.x);
        if(sea.on>0.)lies*=mix(1.,smoothstep(sea.reach+.2,sea.reach+2.2,sea.shore),sea.on);
        ground=mix(ground,vec3(.74,.81,.88)*(.84+.3*speck+.12*bed),smoothstep(1.-lies,1.22-lies,bed)*.96);
        land=mix(land,ground,near);
      }
      if(sea.on>0.&&sea.shore<22.&&shore>0.){
        vec3 weight=pow(abs(up),vec3(6.)),sands=land;
        weight/=dot(weight,vec3(1.));
        beach(sea,tropic,cool,arid,surfaceColor(stone,p/9.,weight),sands);
        float drift=max(snow*(1.-near),near*smoothstep(.15,.75,nearby.x))*smoothstep(sea.reach+.2,sea.reach+2.2,sea.shore);
        land=mix(land,mix(sands,vec3(.74,.81,.88),drift),sea.on);
      }
      float dry=mix(smoothstep(-.004,.003,level),shore,sea.on);
      vec3 c=mix(ocean,land,shore);
      vec3 du=dFdx(-eye),dv=dFdy(-eye);
      vec3 slope=cross(dv,n)*dFdx(level)+cross(n,du)*dFdy(level);
      vec3 rock=normalize(n-.46*slope/max(.0000001,dot(du,cross(dv,n))));
      vec3 swell=n;
      if(near>0.&&dry<1.&&sea.on<1.)swell=normalize(n+near*(1.-sea.on)*.05*vec3(grain(p/3.1+elapsed*.35)-.5,grain(p/2.3-elapsed*.4)-.5,0.));
      float shine=pow(max(0.,dot(reflect(-light,swell),v)),55.)*(1.-dry)*(1.-sea.on);
      if(sea.on>0.&&dry<1.){
        // Broken reflections of the sun and the sky on the waves.
        vec3 out3=normalize(towards),ray=normalize(beam),wave=normalize(up-tilt);
        vec3 middle3=normalize(out3+ray);
        float glint=pow(max(0.,dot(wave,middle3)),260.)*1.25+pow(max(0.,dot(wave,middle3)),30.)*.045;
        float glance=.03+.9*pow(1.-max(0.,dot(wave,out3)),4.);
        c*=mix(1.,1.+1.7*(dot(wave,ray)-dot(up,ray)),sea.on);
        c=mix(c,vec3(.36,.52,.66),glance*sea.on*.8);
        shine+=glint*sea.on*step(.0,dot(up,ray));
      }
      float height=dot(n,light),sun=max(0.,dot(light,mix(n,rock,dry)));
      float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
      float day=dayShare(height);
      vec3 dark=nightTone(height,near);
      if(cycle>0.)sun=mix(sun,max(sun,.5+.5*height),near);
      vec3 warm=duskTone(height);
      float cloudy=0.;
      vec3 veil=vec3(0.);
      if(cycle>0.&&!airless){
        vec3 look=normalize(towards);
        float far=metres>0.?smoothstep(1600.,5200.,length(eye)*metres):1.;
        cloudy=smoothstep(.4,.72,frontAt(normalize(up+sunward*.012)))*mix(.0,.42,far);
        cloudy=mix(cloudy,.45*nearby.z,near);
        if(far>0.){
          vec3 over=normalize(up+look*.011/max(.25,dot(look,up)));
          vec3 moved=vec3(over.x*frontTurn.x+over.z*frontTurn.y,over.y,over.z*frontTurn.x-over.x*frontTurn.y);
          float front=frontAt(over),curl=.55*grain(moved*17.+elapsed*.004)+.3*grain(moved*41.)+.15*grain(moved*97.);
          float body=smoothstep(.42,.7,front+.42*(curl-.5));
          veil.x=far*body*.93;
          veil.y=(1.-.34*smoothstep(.62,.95,front))*(.84+.3*curl);
        }
      }
      c*=mix(dark,(.23+1.23*sun*(1.-cloudy))*warm,day);
      c+=vec3(.34,.42,.45)*shine*day*(1.-cloudy*1.6)+vec3(.07,.22,.38)*rim*(airless?.15:mix(.25,1.,day));
      c+=flash*near*vec3(.16,.18,.22);
      vec3 cloud=veil.y*mix(vec3(.05,.065,.1),vec3(.90,.93,.96)*warm,day);
      if(metres>0.){
        c=throughSight(mix(c,cloud,veil.x),smoothstep(900.,4200.,length(eye)*metres),rim);
      }else c=mix(c,cloud,veil.x);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`})
}
