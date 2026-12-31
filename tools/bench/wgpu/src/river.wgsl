struct Scene {
    view: mat4x4f,
    light: mat4x4f,
    eye: vec4f,
    sun: vec4f,
    screen: vec4f,
    joints: array<mat4x4f,252>,
}
@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var shadows: texture_depth_2d;
@group(0) @binding(2) var compare: sampler_comparison;
@group(0) @binding(3) var scans: texture_2d_array<f32>;
@group(0) @binding(4) var tile: sampler;
@group(0) @binding(5) var reflection: texture_2d<f32>;

struct Vertex {
    @location(0) position:vec3f,
    @location(1) normal:vec3f,
    @location(2) color:vec3f,
    @location(3) zone:vec3f,
    @location(4) a:vec4f,
    @location(5) b:vec4f,
    @location(6) c:vec4f,
    @location(7) d:vec4f,
    @location(8) tint:vec4f,
}
struct Pixel {
    @builtin(position) clip:vec4f,
    @location(0) world:vec3f,
    @location(1) normal:vec3f,
    @location(2) color:vec3f,
    @location(3) zone:vec3f,
    @location(4) @interpolate(flat) kind:u32,
}

// Figure vertices reuse zone for three packed byte indices and two
// weights. Joint transforms include the actor's current world matrix.
fn posed(input:Vertex)->Vertex{
    var v=input;
    if(v.tint.w==17.){
        let ids=u32(v.zone.x);
        let b=v.zone.y;
        let c=v.zone.z;
        let m=scene.joints[ids&255u]*(1.-b-c)
            +scene.joints[(ids>>8u)&255u]*b+scene.joints[ids>>16u]*c;
        v.position=(m*vec4f(v.position,1.)).xyz;
        v.normal=normalize((m*vec4f(v.normal,0.)).xyz);
        v.a=vec4f(1.,0.,0.,0.);
        v.b=vec4f(0.,1.,0.,0.);
        v.c=vec4f(0.,0.,1.,0.);
        v.d=vec4f(0.,0.,0.,1.);
        v.zone=vec3f(0.);
        v.tint.w=0.;
    }
    return v;
}

fn transform(v:Vertex)->vec4f{
    var p=v.position;
    if(v.tint.w==3.){
        let t=scene.eye.w;
        let gust=sin(t*1.7+v.d.x*.7+v.d.z*.3)+.36*cos(v.d.x*3.+t*3.1);
        p.x+=.105*gust*p.y*p.y;
    }
    return mat4x4f(v.a,v.b,v.c,v.d)*vec4f(p,1.);
}

struct Leaf {
    @builtin(position) clip:vec4f,
    @location(0) uv:vec2f,
    @location(1) @interpolate(flat) kind:u32,
}
@vertex fn shadow(v:Vertex)->Leaf {
    return Leaf(scene.light*transform(posed(v)),v.zone.xy,u32(v.tint.w));
}
@fragment fn leafDepth(p:Leaf) {
    if(p.kind==9u && textureSampleLevel(scans,tile,p.uv,9,1.).a<.43){discard;}
}

fn project(input:Vertex,mirrorView:bool)->Pixel{
    let v=posed(input);
    let w=transform(v);
    var position=w;
    if(mirrorView){position.y=-.64-w.y;}
    let basis=mat3x3f(v.a.xyz,v.b.xyz,v.c.xyz);
    let scale=vec3f(dot(v.a,v.a),dot(v.b,v.b),dot(v.c,v.c));
    let n=normalize(basis*(v.normal/max(scale,vec3f(.000001))));
    return Pixel(scene.view*position,w.xyz,n,select(v.color*v.tint.xyz,v.tint.xyz,scene.screen.z>0.),
        vec3f(v.zone.xy,select(v.zone.z,dot(v.d.xz,vec2f(.37,.61)),v.tint.w==10.)),u32(v.tint.w));
}
@vertex fn vertex(v:Vertex)->Pixel{return project(v,false);}
@vertex fn reflected(v:Vertex)->Pixel{return project(v,true);}

fn visibility(p:vec3f,n:vec3f)->f32{
    let light=scene.light*vec4f(p+n*.025,1.);
    let uv=light.xy*vec2f(.5,-.5)+.5;
    var sum=0.;
    for(var i=0;i<4;i++){
        let delta=vec2f(f32(i&1)-.5,f32(i>>1)-.5)*.00054;
        sum+=textureSampleCompareLevel(shadows,compare,uv+delta,light.z-.00016);
    }
    return select(1.,sum*.25,all(uv>vec2f(0.))&&all(uv<vec2f(1.)));
}

fn display(value:vec3f)->vec4f{
    // Fixed filmic exposure in all views. Only encode for non-sRGB surfaces.
    let x=max(value*1.1,vec3f(0.));
    let rgb=clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),vec3f(0.),vec3f(1.));
    let srgb=select(rgb*12.92,1.055*pow(rgb,vec3f(1./2.4))-.055,rgb>vec3f(.0031308));
    return vec4f(mix(rgb,srgb,scene.sun.w),1.);
}

fn layer(p:vec2f,i:i32)->vec3f{
    return textureSample(scans,tile,p,i).rgb;
}

// A dry grass pixel needs neither bank nor road maps. Derivatives are
// evaluated before the material branches so mip selection stays unchanged.
fn terrain(uv:vec2f,dx:vec2f,dy:vec2f,channel:i32,weights:vec3f)->mat3x3f{
    var samples:mat3x3f;
    if(weights.x>0.){
        samples[0]=textureSampleGrad(scans,tile,uv/3.5,channel,dx/3.5,dy/3.5).rgb;
    }
    if(weights.y>0.){
        samples[1]=textureSampleGrad(scans,tile,uv/2.1,channel+3,dx/2.1,dy/2.1).rgb;
    }
    if(weights.z>0.){
        samples[2]=textureSampleGrad(scans,tile,uv/2.9,channel+6,dx/2.9,dy/2.9).rgb;
    }
    return samples;
}

fn shade(p:Pixel)->vec3f{
    let pos=p.world;
    var n=normalize(p.normal);
    var base=p.color;
    var rough=.87;
    let eye=normalize(scene.eye.xyz-pos);
    let uv=pos.xz;
    let dx=dpdx(uv);
    let dy=dpdy(uv);
    let art=textureSample(scans,tile,p.zone.xy,i32(p.kind));
    let wood=p.zone.xy+p.zone.z;
    let grain=vec2f(wood.x*.19,wood.y*.81+layer(wood*vec2f(.55,.18),10).r*.09);
    let lines=layer(grain,10);
    if(p.kind==9u && art.a<.43){discard;}
    // Layer index triples are diffuse (sRGB), OpenGL normal and ARM.
    if(p.kind==1u){
        let scatter=textureSampleGrad(scans,tile,uv*.061,0,dx*.061,dy*.061).g-.45;
        let track=smoothstep(-.7,.52,p.zone.x+scatter);
        let edge=1.-smoothstep(.25,1.52,p.zone.y+scatter);
        let wet=1.-smoothstep(-.27,.52,p.zone.y+scatter*.27);
        let weights=vec3f((1.-edge)*(1.-track),(1.-edge)*track,edge);
        let scansRGB=terrain(uv,dx,dy,0,weights);
        let colors=mat3x3f(pow(scansRGB[0],vec3f(2.2))*vec3f(.79,1.27,.74),
            pow(scansRGB[1],vec3f(2.2))*vec3f(1.16,.96,.78),pow(scansRGB[2],vec3f(2.2))*.91);
        let arm=terrain(uv,dx,dy,2,weights)*weights;
        let bumps=terrain(uv,dx,dy,1,weights)*weights;
        let tint=clamp(base/vec3f(.22,.225,.083),vec3f(.35),vec3f(1.85));
        base=colors*weights*mix(vec3f(1.),tint,.56*weights.x)*(1.-.49*wet)*mix(.32,1.,arm.r);
        rough=mix(clamp(arm.g,.48,.97),.25,wet);
        n=normalize(n+vec3f(bumps.x-.5,0.,bumps.y-.5)*1.6);
    }else if(p.kind==9u){
        base*=art.rgb;
    }else if(p.kind==10u){
        let ring=.5+.5*sin(78.*grain.y+lines.r*5.);
        let joint=smoothstep(.0,.09,min(p.zone.y,1.-p.zone.y));
        let wear=.48+.48*(art.r-.5)+.46*(lines.r-.5)+.12*ring+.15*(art.b-.5);
        base*=max(.15,wear)*mix(.53,1.,joint);
    }else if(p.kind==11u || p.kind==12u){
        base*=art.rgb;
        rough=.63+.34*art.g;
    }else if(p.kind>=13u){
        base*=pow(art.rgb,vec3f(2.2));
    }
    let sun=scene.sun.xyz;
    let shadeFactor=visibility(pos,normalize(p.normal));
    let sky=mix(vec3f(.39,.32,.22),vec3f(.88,.94,1.),n.y*.5+.5);
    let warm=vec3f(1.,.84,.64);
    let diffuse=(1.34*sky*mix(.68,1.,shadeFactor)+3.1*warm*max(dot(sun,n),0.)*shadeFactor)/3.141593;
    let spec=pow(max(0.,dot(n,normalize(sun+eye))),mix(110.,5.,rough));
    let color=base*diffuse+warm*spec*.16*(1.-rough)*shadeFactor;
    let dist=length(scene.eye.xyz-pos);
    return mix(color,vec3f(.68,.77,.82),1.-exp(-.000013*dist*dist));
}

@fragment fn mirror(p:Pixel)->@location(0) vec4f{
    let c=shade(p);
    if(p.world.y< -.32){discard;}
    return vec4f(c,1.);
}
@fragment fn paint(p:Pixel)->@location(0) vec4f{return select(display(shade(p)),vec4f(p.color,1.),scene.screen.z>0.);}

@fragment fn water(p:Pixel)->@location(0) vec4f{
    let pos=p.world;
    let t=scene.eye.w;
    let flow=pos.xz-vec2f(t*.45,0.);
    let ripples=(layer(flow*vec2f(.23,.48),7).xy-.5)*.32+
        (layer(flow.yx*vec2f(.64,.39)+vec2f(.14*t,.04*t),7).xy-.5)*.24;
    let n=normalize(vec3f(ripples.x,1.,ripples.y+.025*sin(4.*flow.x+pos.z)));
    let eye=normalize(scene.eye.xyz-pos);
    let fresnel=.105+.78*pow(1.-clamp(dot(eye,n),0.,1.),4.);
    let uv=clamp(p.clip.xy/scene.screen.xy+ripples*.092,vec2f(.002),vec2f(.998));
    let mirrored=textureSample(reflection,tile,uv).rgb;
    let depth=clamp(p.zone.z/.59,0.,1.);
    let lit=visibility(pos,vec3f(0.,1.,0.));
    let river=mix(vec3f(.185,.163,.101),vec3f(.023,.088,.084),sqrt(depth));
    let sun=pow(max(0.,dot(n,normalize(scene.sun.xyz+eye))),180.);
    let glow=vec3f(1.,.9,.75)*sun*lit;
    let waterColor=mix(river*(.49+.58*lit),mirrored,fresnel)+glow;
    return select(display(waterColor),vec4f(p.color,1.),scene.screen.z>0.);
}
