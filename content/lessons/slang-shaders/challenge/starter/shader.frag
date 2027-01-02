#version 460
const vec3 skyTop = vec3(0.10, 0.15, 0.45);
const vec3 skyBottom = vec3(1.00, 0.55, 0.25);

// What the vertex shader wrote, mixed for this pixel
layout(location = 0) in vec2 uv;
// The color written to the image
layout(location = 0) out vec4 color;

// Runs once per pixel the triangle covers
void main() {
    // >>> edit: fragment-glsl
    color = vec4(1, 1, 1, 1);
    // <<< edit
}
