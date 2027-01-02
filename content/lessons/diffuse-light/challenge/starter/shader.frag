#version 460
layout(location = 0) in vec3 vertexNormal;
layout(location = 1) in vec3 vertexWorld;
layout(location = 2) in vec2 vertexUv;

// The same as in shader.vert
layout(set = 0, binding = 0) uniform Scene {
    mat4 viewProjection;
    vec3 lampPosition;
    float lampPower;
} scene;

layout(set = 0, binding = 1) uniform sampler2D surface;

layout(location = 0) out vec4 target;

void main() {
    vec3 color = texture(surface, vertexUv).rgb;
    vec3 ambient = vec3(0.04); // A little light that comes from everywhere
    // >>> edit: light-glsl
    // 1. The normal, with length 1 again
    // 2. The vector from this point to the lamp, its length, and its direction
    // 3. How much the surface faces the lamp: a dot product, but never below 0
    // 4. Light = ambient + scene.lampPower * that number / the squared distance
    target = vec4(color, 1);
    // <<< edit
}
