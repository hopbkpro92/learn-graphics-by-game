    float sum = 0;
    for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
            sum += texture(shadowMap, vec3(seen.xy * 0.5 + 0.5 + vec2(x, y) * PIXEL, seen.z));
        }
    }
    return sum / 9;
