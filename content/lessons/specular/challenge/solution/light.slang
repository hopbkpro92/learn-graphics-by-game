    float3 normal = normalize(input.normal);
    float3 toEye = normalize(scene.eye - input.world);
    float3 diffuse = ambient, highlight = float3(0);
    for (int i = 0; i < LIGHT_COUNT; i++) {
        float3 toLight = scene.lights[i].position - input.world;
        float distance = length(toLight);
        toLight /= distance;
        float3 arriving = scene.lights[i].color / (distance * distance);
        float facing = dot(normal, toLight);
        if (facing <= 0) continue; // The light is behind the surface
        diffuse += arriving * facing;
        float3 halfway = normalize(toLight + toEye);
        highlight += arriving * material.strength * pow(max(dot(normal, halfway), 0), material.shininess);
    }
    return float4(color * diffuse + highlight, 1);
