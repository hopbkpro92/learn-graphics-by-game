submit.waitSemaphoreInfoCount = 1; submit.pWaitSemaphoreInfos = &wait;
present.waitSemaphoreCount = 1; present.pWaitSemaphores = &drawn[index];
