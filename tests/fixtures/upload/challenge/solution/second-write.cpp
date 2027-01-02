VK(vkMapMemory(device, uploadMemory, 0, VK_WHOLE_SIZE, 0, &mapped));
paint(mapped);
vkUnmapMemory(device, uploadMemory);
