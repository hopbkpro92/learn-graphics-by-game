    attachment.loadOp = VK_ATTACHMENT_LOAD_OP_CLEAR;
    attachment.clearValue.color = {{1.0f, 0.5f, 0.1f, 1.0f}};
    vkCmdBeginRendering(cmd, &rendering);
    vkCmdEndRendering(cmd);
