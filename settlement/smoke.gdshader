shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never;
uniform sampler2D grain : repeat_enable, filter_linear;
void vertex(){
    MODELVIEW_MATRIX=VIEW_MATRIX*mat4(INV_VIEW_MATRIX[0],INV_VIEW_MATRIX[1],INV_VIEW_MATRIX[2],MODEL_MATRIX[3]);
}
void fragment(){
    float t=1.-UV.y;
    float n=texture(grain,UV*vec2(.56,.45)+vec2(.01,.13)*TIME).r;
    float x=UV.x-.32-.32*t*t+.24*(n-.5);
    float density=1.-smoothstep(.0,.06+.31*t,abs(x));
    ALBEDO=vec3(.8,.77,.71);
    ALPHA=density*(1.-t)*smoothstep(0.,.14,t)*n*.68;
}
