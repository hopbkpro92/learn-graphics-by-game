#version 460
layout(location = 0) in vec3 vertexColor;
layout(location = 0) out vec4 target;

void main() {
    target = vec4(vertexColor, 1);
}
