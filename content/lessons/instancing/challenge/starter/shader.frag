#version 460
layout(location = 0) in vec3 vertexColor;
layout(location = 1) in vec2 vertexUv;

layout(set = 0, binding = 1) uniform sampler2D surface;

layout(location = 0) out vec4 target;

void main() {
    target = vec4(texture(surface, vertexUv).rgb * vertexColor, 1);
}
