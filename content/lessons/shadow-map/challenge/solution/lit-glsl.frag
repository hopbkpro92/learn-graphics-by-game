    vec4 clip = scene.lampMatrix * vec4(world, 1);
    vec3 seen = clip.xyz / clip.w;
    if (seen.z > 1) return 1;
    float firstHit = texture(shadowMap, seen.xy * 0.5 + 0.5).r;
    return seen.z <= firstHit ? 1 : 0;
