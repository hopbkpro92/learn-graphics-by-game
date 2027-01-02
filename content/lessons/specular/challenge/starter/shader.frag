#version 460
layout(location = 0) in vec3 vertexNormal;
layout(location = 1) in vec3 vertexWorld;
layout(location = 2) in vec2 vertexUv;

const int LIGHT_COUNT = 3;
struct Light {
    vec3 position;
    vec3 color; // How strong it is, in red, green and blue
};

layout(set = 0, binding = 0) uniform Scene {
    mat4 viewProjection;
    vec3 eye; // Where the camera is
    Light lights[LIGHT_COUNT];
} scene;

layout(set = 0, binding = 1) uniform sampler2D surface;

// What the object is made of
layout(push_constant) uniform Material {
    float strength;
    float shininess;
} material;

layout(location = 0) out vec4 target;

void main() {
    vec3 color = texture(surface, vertexUv).rgb;
    vec3 ambient = vec3(0.03); // A little light that comes from everywhere
    // >>> edit: light-glsl
    // 1. Go through all LIGHT_COUNT lights, and add up what each one gives
    // 2. New, for each light: the direction to the eye, and the half vector between it and the direction to the light
    // 3. Highlight = material.strength * the dot product of normal and half vector, to the power of material.shininess.
    //    There is none where the surface faces away from the light.
    // 4. The highlight has the color of the light only. Do not multiply it by `color`.
    vec3 normal = normalize(vertexNormal);
    Light lamp = scene.lights[0];
    vec3 toLamp = lamp.position - vertexWorld;
    float distance = length(toLamp);
    float facing = max(dot(normal, toLamp / distance), 0);
    target = vec4(color * (ambient + lamp.color * facing / (distance * distance)), 1);
    // <<< edit
}
