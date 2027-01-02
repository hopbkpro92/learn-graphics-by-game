#version 460
layout(location = 0) in vec3 vertexColor;
layout(location = 1) in vec2 vertexUv;

// A texture together with its sampler
layout(set = 0, binding = 1) uniform sampler2D crate;

layout(location = 0) out vec4 target;

void main() {
    vec3 wood = texture(crate, vertexUv).rgb;
    target = vec4(wood * vertexColor, 1);
}
