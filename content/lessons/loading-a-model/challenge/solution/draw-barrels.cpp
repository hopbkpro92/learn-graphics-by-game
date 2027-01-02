    vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &steelSet.set, 0, nullptr);
    drawInstances(cmd, barrel, modelBuffer, firstBarrel, uint32_t(barrels.size()));
