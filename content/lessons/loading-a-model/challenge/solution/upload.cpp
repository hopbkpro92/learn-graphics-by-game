    mesh.vertices = upload(VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, vertices.data(), vertices.size() * sizeof(Vertex));
    mesh.indices = upload(VK_BUFFER_USAGE_INDEX_BUFFER_BIT, model.indices.data(), model.indices.size() * sizeof(uint32_t));
    mesh.indexCount = uint32_t(model.indices.size());
    mesh.indexType = VK_INDEX_TYPE_UINT32;
