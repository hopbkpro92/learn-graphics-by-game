    vec3 normal = normalize(vertexNormal);
    vec3 toEye = normalize(scene.eye - vertexWorld);
    vec3 diffuse = ambient, highlight = vec3(0);
    for (int i = 0; i < LIGHT_COUNT; i++) {
        vec3 toLight = scene.lights[i].position - vertexWorld;
        float distance = length(toLight);
        toLight /= distance;
        vec3 arriving = scene.lights[i].color / (distance * distance);
        float facing = dot(normal, toLight);
        if (facing <= 0) continue; // The light is behind the surface
        diffuse += arriving * facing;
        vec3 halfway = normalize(toLight + toEye);
        highlight += arriving * material.strength * pow(max(dot(normal, halfway), 0), material.shininess);
    }
    target = vec4(color * diffuse + highlight, 1);
