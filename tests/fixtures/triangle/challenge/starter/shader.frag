#version 460
layout(location = 0) in vec3 color;
layout(location = 0) out vec4 target;

void main() {
    // >>> edit: fragment-glsl
    target = vec4(color, 1);
    // <<< edit
}
