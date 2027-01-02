    float4 clip = mul(scene.lampMatrix, float4(world, 1));
    float3 seen = clip.xyz / clip.w;
    if (seen.z > 1) return 1;
    float firstHit = shadowMap.Sample(seen.xy * 0.5 + 0.5);
    return seen.z <= firstHit ? 1 : 0;
