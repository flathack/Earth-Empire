struct Scene {
    view: mat4x4f,
    light: mat4x4f,
    encode: vec4f,
}
@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var shadow: texture_depth_2d;
@group(0) @binding(2) var comparison: sampler_comparison;

struct Vertex {
    @location(0) position: vec3f,
    @location(1) normal: vec3f,
    @location(2) color: vec3f,
    @location(3) a: vec4f,
    @location(4) b: vec4f,
    @location(5) c: vec4f,
    @location(6) d: vec4f,
}
struct Pixel {
    @builtin(position) clip: vec4f,
    @location(0) normal: vec3f,
    @location(1) color: vec3f,
    @location(2) light: vec3f,
}

@vertex fn caster(v: Vertex) -> @builtin(position) vec4f {
    return scene.light * mat4x4f(v.a,v.b,v.c,v.d) * vec4f(v.position,1.);
}

@vertex fn vertex(v: Vertex) -> Pixel {
    let model = mat4x4f(v.a,v.b,v.c,v.d);
    let at = model * vec4f(v.position,1.);
    let n = (model * vec4f(v.normal,0.)).xyz;
    let light = scene.light * (at + vec4f(n * 0.035,0.));
    return Pixel(scene.view * at, n, v.color, light.xyz);
}

@fragment fn paint(p: Pixel) -> @location(0) vec4f {
    let n = normalize(p.normal);
    let uv = p.light.xy * vec2f(0.5,-0.5) + 0.5;
    let sample = textureSampleCompare(shadow, comparison, uv, p.light.z - 0.0002);
    let lit = select(1., sample, all(uv >= vec2f(0.)) && all(uv <= vec2f(1.)));
    let sun = max(dot(n,normalize(vec3f(-34.,46.,22.))),0.);
    let sky = mix(vec3f(0.381,0.301,0.188),vec3f(0.880,0.922,1.),n.y*0.5+0.5);
    let light = 1.45 * sky + 3.2 * vec3f(1.,0.791,0.509) * sun * lit;
    let rgb = clamp(p.color * light / 3.141593,vec3f(0.),vec3f(1.));
    let srgb = select(rgb*12.92,1.055*pow(rgb,vec3f(1./2.4))-0.055,rgb>vec3f(0.0031308));
    return vec4f(mix(rgb,srgb,scene.encode.x),1.);
}
