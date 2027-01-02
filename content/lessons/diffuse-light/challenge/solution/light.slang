    float3 normal = normalize(input.normal);
    float3 toLamp = scene.lampPosition - input.world;
    float distance = length(toLamp);
    float facing = max(dot(normal, toLamp / distance), 0);
    float3 light = ambient + scene.lampPower * facing / (distance * distance);
    return float4(color * light, 1);
