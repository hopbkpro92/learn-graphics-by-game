#version 460
// One triangle, so large that it covers the whole image. uv goes from (0, 0) at the top left to (1, 1) at the bottom right.
const vec2 corners[3] = vec2[](vec2(0, 0), vec2(2, 0), vec2(0, 2));

// What the vertex shader hands to the fragment shader
layout(location = 0) out vec2 uv;

// Runs 3 times, once per vertex
void main() {
    // >>> edit: vertex-glsl
    gl_Position = vec4(0, 0, 0, 1);
    uv = vec2(0, 0);
    // <<< edit
}
