#version 460
layout(location = 0) in vec2 place;
layout(location = 1) in float opacity;
layout(location = 0) out vec4 result;

layout(set = 0, binding = 2) uniform sampler2D sceneDepth; // The depth of the warehouse, one value for each pixel of the picture

const vec3 GRAY = vec3(0.03, 0.028, 0.026);
const float SOFT = 0.8; // In meters

// The depth buffer does not hold meters. This turns one of its values into the distance from the camera, in meters.
float distanceOf(float depth) {
    const float NEAR = 0.1, FAR = 100;
    return NEAR * FAR / (FAR - depth * (FAR - NEAR));
}

// 0 where the smoke touches something solid, 1 where there are SOFT meters or more between them
float softness(float smokeDepth, float solidDepth) {
    return clamp((distanceOf(solidDepth) - distanceOf(smokeDepth)) / SOFT, 0, 1);
}

void main() {
    float glow = max(1 - length(place), 0);
    float solidDepth = texelFetch(sceneDepth, ivec2(gl_FragCoord.xy), 0).r;
    result = vec4(GRAY, opacity * glow * softness(gl_FragCoord.z, solidDepth));
}
