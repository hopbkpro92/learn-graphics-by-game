#version 460
// From buffer 0, for each vertex
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec2 uv;
// From buffer 1, for each instance. A mat4 takes 4 locations, one for each column: 3, 4, 5 and 6.
layout(location = 3) in mat4 model;

// The same for the whole picture
layout(set = 0, binding = 0) uniform Scene {
    mat4 viewProjection;
    vec3 lampPosition;
    float lampPower;
} scene;

layout(location = 0) out vec3 vertexNormal;
layout(location = 1) out vec3 vertexWorld; // Where this point is in the warehouse
layout(location = 2) out vec2 vertexUv;

void main() {
    vec4 world = model * vec4(position, 1);
    gl_Position = scene.viewProjection * world;
    vertexWorld = world.xyz;
    // >>> edit: normal-glsl
    // Turn the normal together with the object: multiply it by the transpose of the inverse of mat3(model).
    // mat3(model) leaves out the last column, because a direction does not move.
    vertexNormal = normal;
    // <<< edit
    vertexUv = uv;
}
