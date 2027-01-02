    VkSemaphoreSubmitInfo signal{VK_STRUCTURE_TYPE_SEMAPHORE_SUBMIT_INFO};
    signal.semaphore = renderFinished;
    signal.stageMask = VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT;
    renderSubmit.signalSemaphoreInfoCount = 1;
    renderSubmit.pSignalSemaphoreInfos = &signal;

    VkSemaphoreSubmitInfo wait{VK_STRUCTURE_TYPE_SEMAPHORE_SUBMIT_INFO};
    wait.semaphore = renderFinished;
    wait.stageMask = VK_PIPELINE_STAGE_2_COPY_BIT;
    copySubmit.waitSemaphoreInfoCount = 1;
    copySubmit.pWaitSemaphoreInfos = &wait;
