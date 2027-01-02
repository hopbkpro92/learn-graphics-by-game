#version 460
// 32 bytes, in the same order as in main.cpp
struct Particle {
    vec3 position;
    float age; // In seconds. Below 0, the particle is still waiting for its start.
    vec3 velocity;
    float lifetime; // At this age, the spark has gone out
};

// The same buffer as in particles.comp. This shader only reads it.
layout(std430, set = 0, binding = 1) readonly buffer Particles { Particle drawn[]; };

layout(push_constant) uniform Constants {
    mat4 viewProjection;
    vec3 right; // Of the camera: to the right and up in the picture. Both are 1 meter long.
    vec3 up;
} camera;

layout(location = 0) out vec2 place; // From -1 to 1 across the square, with 0 in the middle
layout(location = 1) out vec3 color;

const vec2 CORNERS[6] = vec2[](vec2(-1, -1), vec2(1, -1), vec2(1, 1), vec2(1, 1), vec2(-1, 1), vec2(-1, -1));

// Six vertices for each particle: the two triangles of a square
void main() {
    Particle p = drawn[gl_InstanceIndex];
    float life = clamp(p.age / p.lifetime, 0.0, 1.0); // 0 at the start, 1 at the end
    float size = p.age > 0 ? 0.035 : 0; // From the middle of the square to its side, in meters
    place = CORNERS[gl_VertexIndex];
    color = mix(vec3(1, 0.5, 0.12), vec3(1, 0.08, 0.01), life) * (1 - life);
    vec3 corner = p.position;
    // >>> edit: billboard-glsl
    // Move the corner away from the middle: to the right by place.x, up by place.y, each multiplied by `size`
    // <<< edit
    gl_Position = camera.viewProjection * vec4(corner, 1);
}
