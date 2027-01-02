    for (const ModelVertex& from : model.vertices) {
        float gray = 0.65f + 0.35f * from.normal[1];
        vertices.push_back({{from.position[0], from.position[1], from.position[2]}, {gray, gray, gray}, {from.uv[0], from.uv[1]}});
    }
