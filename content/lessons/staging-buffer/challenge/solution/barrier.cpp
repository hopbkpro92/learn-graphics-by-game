    uploaded.srcStageMask = VK_PIPELINE_STAGE_2_COPY_BIT;
    uploaded.srcAccessMask = VK_ACCESS_2_TRANSFER_WRITE_BIT;
    uploaded.dstStageMask = VK_PIPELINE_STAGE_2_VERTEX_INPUT_BIT;
    uploaded.dstAccessMask = VK_ACCESS_2_VERTEX_ATTRIBUTE_READ_BIT | VK_ACCESS_2_INDEX_READ_BIT;
