shader_type spatial;
render_mode cull_disabled;
uniform sampler2D grain : repeat_enable, filter_linear_mipmap;
varying vec2 p;
void vertex() {p=(MODEL_MATRIX*vec4(VERTEX,1.)).xz;}
void fragment(){
    vec2 uv=p*vec2(.09,.32);
    float n=texture(grain,uv+vec2(TIME*.018,TIME*.067)).r;
    float b=texture(grain,uv*1.8-vec2(TIME*.023,TIME*.044)).r;
    float d=p.x-12.-1.6*sin(.32*p.y)-.8*cos(.61*p.y);
    float bank=smoothstep(.1,2.4,d+n*.48);
    ALBEDO=mix(vec3(.24,.39,.33),vec3(.08,.26,.31),bank)+vec3(.088,.13,.14)*(n+b-.65);
    ALBEDO+=smoothstep(1.36,1.68,n+b)*.34;
    NORMAL=normalize(NORMAL+vec3((n-.5)*.6,(b-.5)*.38,0.));
    ROUGHNESS=.28;
    SPECULAR=.65;
}
