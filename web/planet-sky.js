import * as T from 'three'

// Direction only. The camera can cross a chart boundary without moving the
// cloud layer. Below the horizon use exactly the distant terrain fog colour.
export function planetSky(seed){
  const sky=new T.Mesh(new T.SphereGeometry(290,32,16),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{offset:{value:seed%997}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform float offset;
      float hash(vec2 p){
        vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise2d(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(ray);
        float h=max(d.y,0.);
        float glare=max(dot(d,normalize(vec3(-26.,38.,-21.))),0.);
        vec3 c=mix(vec3(.72,.82,.85),vec3(.058,.226,.44),1.-exp(-4.3*h));
        vec2 p=d.xz*1.6/(.14+h)+offset;
        float vapor=0.;
        float weight=.52;
        for(int i=0;i<6;i++){
          vapor+=weight*noise2d(p);
          p=mat2(1.65,-1.23,1.23,1.65)*p;
          weight*=.5;
        }
        c=mix(c,vec3(.97,.94,.87),smoothstep(.46,.79,vapor)*smoothstep(0.,.16,h));
        c+=vec3(1.,.86,.64)*(.32*pow(glare,14.)+2.*pow(glare,400.));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }))
  sky.frustumCulled=false
  sky.renderOrder=100
  return sky
}
