#version 460
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 color;
layout(location = 2) in vec2 uv;

// The same for the whole picture
layout(set = 0, binding = 0) uniform Scene {
    mat4 viewProjection;
} scene;

// Different for each object
layout(push_constant) uniform Object {
    mat4 model;
} object;

layout(location = 0) out vec3 vertexColor;
layout(location = 1) out vec2 vertexUv;

void main() {
    gl_Position = scene.viewProjection * object.model * vec4(position, 1);
    vertexColor = color;
    vertexUv = uv;
}
