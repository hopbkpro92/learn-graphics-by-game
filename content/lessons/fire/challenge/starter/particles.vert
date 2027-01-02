#version 460
// 32 bytes, in the same order as in main.cpp
struct Particle {
    vec3 position;
    float age; // In seconds
    vec3 velocity; // In meters per second
    float lifetime; // At this age, the flame has gone out
};

// The same buffer as in particles.comp. This shader only reads it.
layout(std430, set = 0, binding = 1) readonly buffer Particles { Particle drawn[]; };

layout(push_constant) uniform Constants {
    mat4 viewProjection;
    vec3 right; // Of the camera
    uint frame; // The number of this frame
    vec3 up;
} constants;

layout(location = 0) out vec2 place; // From -1 to 1 across the square, with 0 in the middle
layout(location = 1) out vec3 glowColor;

const vec2 CORNERS[6] = vec2[](vec2(-1, -1), vec2(1, -1), vec2(1, 1), vec2(1, 1), vec2(-1, 1), vec2(-1, -1));
const vec3 YOUNG = vec3(0.2, 0.05, 0.006), OLD = vec3(0.2, 0.01, 0.001); // Yellow-orange and dark red
const float YOUNG_SIZE = 0.1, OLD_SIZE = 0.04; // In meters

// Lesson 27: six vertices for each particle
void main() {
    Particle p = drawn[gl_InstanceIndex];
    float life = clamp(p.age / p.lifetime, 0.0, 1.0); // 0 at birth, 1 at the end
    vec3 color = YOUNG;
    float size = YOUNG_SIZE;
    // >>> edit: look-glsl
    // 1. The color goes from YOUNG to OLD, and gets darker on the way, until it is 0 at the end
    // 2. The size goes from YOUNG_SIZE to OLD_SIZE
    // <<< edit
    place = CORNERS[gl_VertexIndex];
    glowColor = color;
    vec3 corner = p.position + (constants.right * place.x + constants.up * place.y) * size;
    gl_Position = constants.viewProjection * vec4(corner, 1);
}
