#version 460
layout(location = 0) in vec2 place;
layout(location = 1) in vec3 glowColor;
layout(location = 0) out vec4 result;

// Lesson 25: a glow that fades out towards the edge
void main() {
    float glow = max(1 - length(place), 0);
    result = vec4(glowColor * glow * glow, 1);
}
