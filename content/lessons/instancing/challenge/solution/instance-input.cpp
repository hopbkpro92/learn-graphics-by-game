    input.buffers.push_back({1, sizeof(glm::mat4), VK_VERTEX_INPUT_RATE_INSTANCE});
    for (uint32_t column = 0; column < 4; column++) {
        input.attributes.push_back({3 + column, 1, VK_FORMAT_R32G32B32A32_SFLOAT, uint32_t(column * sizeof(glm::vec4))});
    }
