#version 460
// Draws the smoke. particles.comp moves it.
struct Particle {
    vec3 position;
    float age;
    vec3 velocity;
    float lifetime;
};

layout(std430, set = 0, binding = 1) readonly buffer Particles { Particle drawn[]; };

layout(push_constant) uniform Constants {
    mat4 viewProjection;
    vec3 right; // Of the camera
    uint frame;
    vec3 up;
} constants;

layout(location = 0) out vec2 place; // From -1 to 1 across the square, with 0 in the middle
layout(location = 1) out float opacity; // How much of the scene behind it the smoke hides

const vec2 CORNERS[6] = vec2[](vec2(-1, -1), vec2(1, -1), vec2(1, 1), vec2(1, 1), vec2(-1, 1), vec2(-1, -1));

void main() {
    Particle p = drawn[gl_InstanceIndex];
    float life = clamp(p.age / p.lifetime, 0.0, 1.0);
    float size = mix(0.16, 0.9, life); // Smoke spreads, and gets thinner
    place = CORNERS[gl_VertexIndex];
    opacity = 0.5 * smoothstep(0, 0.15, life) * (1 - life);
    vec3 corner = p.position + (constants.right * place.x + constants.up * place.y) * size;
    gl_Position = constants.viewProjection * vec4(corner, 1);
}
