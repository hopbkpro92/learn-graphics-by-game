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
layout(set = 0, binding = 2) uniform sampler2D shadowMap;

// What the object is made of
layout(push_constant) uniform Material {
    float strength;
    float shininess;
} material;

layout(location = 0) out vec4 target;

// 1 if the light of the main lamp reaches this point of the warehouse, and 0 if something is in the way
float litByLamp(vec3 world) {
    // >>> edit: lit-glsl
    // 1. Multiply scene.lampMatrix by the point, as in the vertex shader, and divide x, y and z by w.
    //    Now z is how deep the point is, as seen from the lamp.
    // 2. x and y go from -1 to 1. Turn them into texture coordinates from 0 to 1.
    // 3. Read the depth there from shadowMap. It is that of the first surface the light hits.
    // 4. The point is lit if it is not deeper than that. Points deeper than 1 are out of reach for the map: take them as lit.
    return 1;
    // <<< edit
}

void main() {
    vec3 color = texture(surface, vertexUv).rgb;
    vec3 ambient = vec3(0.03); // A little light that comes from everywhere
    vec3 normal = normalize(vertexNormal);
    vec3 toEye = normalize(scene.eye - vertexWorld);
    vec3 diffuse = ambient, highlight = vec3(0);
    float lit = litByLamp(vertexWorld); // New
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
