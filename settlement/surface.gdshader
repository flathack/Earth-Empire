shader_type spatial;
render_mode cull_disabled;
uniform sampler2D grain : repeat_enable, filter_linear_mipmap;
uniform int kind;
varying vec3 world;

void vertex() {
    world = (MODEL_MATRIX * vec4(VERTEX, 1.)).xyz;
    if (kind == 3) {
        VERTEX.x += .026*sin(TIME*1.6+world.x*.84+world.z)*UV.y;
    }
}
void fragment() {
    vec2 p = world.xz+world.y*vec2(.4,.8);
    vec2 fine = kind == 2 ? UV*vec2(4.,.16) : kind == 1 ? UV*vec2(1.7,.32) : p*.45;
    float n = texture(grain,fine).r;
    float m = texture(grain,p*.07).r;
    float g = texture(grain,p*1.73).r;
    float v = clamp(.98+(n-.5)*1.3+(m-.5)*.8+(g-.5)*.52,.32,1.58);
    if (kind==2) v*=mix(.53,1.14,smoothstep(.04,.44,UV.y));
    if (kind==0) v*=smoothstep(-.4,.32,world.y)*.45+.55;
    ALBEDO = pow(COLOR.rgb,vec3(.59))*v;
    ROUGHNESS=.92;
    if (dot(NORMAL,VIEW)<0.) NORMAL=-NORMAL;
}
