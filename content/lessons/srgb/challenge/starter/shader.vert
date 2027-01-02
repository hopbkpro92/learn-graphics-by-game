#version 460
// From buffer 0, for each vertex
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 color;
layout(location = 2) in vec2 uv;
// From buffer 1, for each instance. A mat4 takes 4 locations, one for each column: 3, 4, 5 and 6.
layout(location = 3) in mat4 model;

// The same for the whole picture
layout(set = 0, binding = 0) uniform Scene {
    mat4 viewProjection;
} scene;

layout(location = 0) out vec3 vertexColor;
layout(location = 1) out vec2 vertexUv;

void main() {
    gl_Position = scene.viewProjection * model * vec4(position, 1);
    vertexColor = color;
    vertexUv = uv;
}
