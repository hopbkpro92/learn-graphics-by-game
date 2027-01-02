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
    mat4 lampMatrix; // From the warehouse to what the main lamp sees
    vec3 eye; // Where the camera is
    Light lights[LIGHT_COUNT];
} scene;

layout(set = 0, binding = 1) uniform sampler2D surface;
layout(set = 0, binding = 2) uniform sampler2DShadow shadowMap; // New: its sampler compares

const float PIXEL = 1.0 / 1024; // The size of a pixel of the shadow map, in texture coordinates

// What the object is made of
layout(push_constant) uniform Material {
    float strength;
    float shininess;
} material;

layout(location = 0) out vec4 target;

// How much light of the main lamp reaches this point of the warehouse, from 0 to 1
float litByLamp(vec3 world) {
    vec4 clip = scene.lampMatrix * vec4(world, 1);
    vec3 seen = clip.xyz / clip.w;
    if (seen.z > 1) return 1;
    // >>> edit: soft-glsl
    // Compare with 9 places instead of one: this pixel of the map and its 8 neighbors.
    // They are PIXEL apart. Return the average of the 9 results.
    return texture(shadowMap, vec3(seen.xy * 0.5 + 0.5, seen.z));
    // <<< edit
}

void main() {
    vec3 color = texture(surface, vertexUv).rgb;
    vec3 ambient = vec3(0.03); // A little light that comes from everywhere
    vec3 normal = normalize(vertexNormal);
    vec3 toEye = normalize(scene.eye - vertexWorld);
    vec3 diffuse = ambient, highlight = vec3(0);
    float lit = litByLamp(vertexWorld);
    for (int i = 0; i < LIGHT_COUNT; i++) {
        vec3 toLight = scene.lights[i].position - vertexWorld;
        float distance = length(toLight);
        toLight /= distance;
        vec3 arriving = scene.lights[i].color / (distance * distance);
        if (i == 0) arriving *= lit; // Only the main lamp casts shadows
        float facing = dot(normal, toLight);
        if (facing <= 0) continue; // The light is behind the surface
        diffuse += arriving * facing;
        vec3 halfway = normalize(toLight + toEye);
        highlight += arriving * material.strength * pow(max(dot(normal, halfway), 0), material.shininess);
    }
    target = vec4(color * diffuse + highlight, 1);
}
