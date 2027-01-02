    VK(vkMapMemory(device, indexBuffer.memory, 0, VK_WHOLE_SIZE, 0, &mapped));
    std::memcpy(mapped, indices, sizeof(indices));
    vkUnmapMemory(device, indexBuffer.memory);
