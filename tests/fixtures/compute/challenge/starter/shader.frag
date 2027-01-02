#version 460
layout(set = 0, binding = 1) readonly buffer Bars { uint bars[]; };
layout(location = 0) out vec4 color;

void main() {
    color = gl_FragCoord.y < float(bars[uint(gl_FragCoord.x) / 4]) ? vec4(1, 0.5, 0, 1) : vec4(0, 0, 0, 1);
}
