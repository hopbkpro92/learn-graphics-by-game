    vec3 normal = normalize(vertexNormal);
    vec3 toLamp = scene.lampPosition - vertexWorld;
    float distance = length(toLamp);
    float facing = max(dot(normal, toLamp / distance), 0);
    vec3 light = ambient + scene.lampPower * facing / (distance * distance);
    target = vec4(color * light, 1);
