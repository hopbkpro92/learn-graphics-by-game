#version 460
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 velocity;
layout(location = 0) out vec3 color;

void main() {
    // Seen from the front, without perspective: the picture is 2.4 meters high
    gl_Position = vec4(position.x / 1.2, 0.8 - position.y / 1.2, 0, 1);
    gl_PointSize = 1;
    color = mix(vec3(1, 0.1, 0.02), vec3(1, 0.8, 0.3), clamp(length(velocity) / 4, 0.0, 1.0)); // Fast is yellow, slow is red
}
