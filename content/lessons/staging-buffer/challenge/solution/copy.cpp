    VkBufferCopy copyVertices{0, 0, vertexBytes};
    vkCmdCopyBuffer(cmd, staging.buffer, vertexBuffer.buffer, 1, &copyVertices);
    VkBufferCopy copyIndices{vertexBytes, 0, indexBytes};
    vkCmdCopyBuffer(cmd, staging.buffer, indexBuffer.buffer, 1, &copyIndices);
