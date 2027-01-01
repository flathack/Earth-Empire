import * as T from 'three'

// Reuse the terrain's triangle grid. The water vertices lie at the same
// zero-height sphere in both charts, irrespective of the terrain's relief.
export function planetWater(radius,grain){
  return new T.ShaderMaterial({
    uniforms:{grain:{value:grain},radius:{value:radius},base:{value:0},offset:{value:new T.Vector2()},time:{value:0}},
    vertexShader:`
      attribute vec2 terrainZone;
      uniform float radius,base;
      uniform vec2 offset;
      varying vec2 st;
      varying float depth;
      varying vec3 eye;
      void main(){
        st=position.xz+offset;
        depth=-terrainZone.y;
        float a=length(position.xz)/radius;
        vec3 surface=vec3(position.x,radius*(cos(a)-1.)-base,position.z);
        eye=cameraPosition-surface;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(surface,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      varying float depth;
      varying vec3 eye;
      uniform float time;
      uniform sampler2D grain;
      void main(){
        if(depth<=0.)discard;
        vec2 drift=vec2(.036,-.018)*time;
        vec2 swell=texture2D(grain,st*.058+drift*.36).rg-.5;
        vec2 chop=texture2D(grain,st*.18+drift+swell*.06).gb-.5;
        vec2 fine=texture2D(grain,st*.47-drift*1.35+chop*.06).rg-.5;
        vec2 slope=.22*swell+.17*chop+.14*fine;
        vec3 n=normalize(vec3(slope.x,1.,slope.y));
        vec3 v=normalize(eye);
        float f=.045+.91*pow(1.-clamp(dot(n,v),0.,1.),4.);
        vec3 c=mix(vec3(.088,.21,.17),vec3(.007,.048,.067),smoothstep(.04,2.1,depth+.28*swell.x));
        c=mix(c,vec3(.62,.79,.92),f);
        c+=vec3(1.,.88,.62)*pow(max(0.,dot(reflect(-v,n),normalize(vec3(-26.,38.,-21.)))),160.);
        c+=vec3(.46,.51,.48)*(1.-smoothstep(.02,.24,depth))*smoothstep(.28,.65,.41+swell.y+chop.x*.8+fine.x*.65);
        c=mix(c,vec3(.72,.82,.85),1.-exp(-.000144*dot(eye,eye)));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}
