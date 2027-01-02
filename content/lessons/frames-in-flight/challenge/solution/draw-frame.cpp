    VK(vkWaitForFences(device, 1, &frame.finished, VK_TRUE, UINT64_MAX));
    VK(vkResetFences(device, 1, &frame.finished));

    Scene scene{createViewProjection(frameNumber)};
    fill(frame.scene, 0, &scene, sizeof(scene));
    recordFrame(frame, frameNumber);

    VkCommandBufferSubmitInfo cmdSubmit{VK_STRUCTURE_TYPE_COMMAND_BUFFER_SUBMIT_INFO};
    cmdSubmit.commandBuffer = frame.cmd;
    VkSubmitInfo2 submit{VK_STRUCTURE_TYPE_SUBMIT_INFO_2};
    submit.commandBufferInfoCount = 1;
    submit.pCommandBufferInfos = &cmdSubmit;
    VK(vkQueueSubmit2(queue, 1, &submit, frame.finished));
