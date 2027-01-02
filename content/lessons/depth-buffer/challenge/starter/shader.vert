#version 460
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 color;

layout(push_constant) uniform Transform {
    mat4 mvp;
} transform;

layout(location = 0) out vec3 vertexColor;

void main() {
    gl_Position = transform.mvp * vec4(position, 1);
    vertexColor = color;
}
