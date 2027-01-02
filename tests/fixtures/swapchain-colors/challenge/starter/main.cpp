// Presents 6 frames to a swapchain without a screen, each cleared to its own color, with 2 frames in flight.
#include <vulkan/vulkan.h>
#include <cstdio>
#include <cstdlib>
#include <vector>
#define VK(call) do { VkResult r = (call); if (r != VK_SUCCESS) { \
    std::fprintf(stderr, "%d: %s -> VkResult %d\n", __LINE__, #call, r); std::exit(1); } } while (0)

static const uint32_t FRAMES = 6, IN_FLIGHT = 2;
static const VkFormat FORMAT =
    // >>> edit: format
    VK_FORMAT_B8G8R8A8_UNORM;
    // <<< edit

int main() {
    VkApplicationInfo app{VK_STRUCTURE_TYPE_APPLICATION_INFO}; app.apiVersion = VK_API_VERSION_1_4;
    const char* instanceExtensions[] = {"VK_KHR_surface", "VK_EXT_headless_surface"};
    VkInstanceCreateInfo ii{VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO}; ii.pApplicationInfo = &app;
    ii.enabledExtensionCount = 2; ii.ppEnabledExtensionNames = instanceExtensions;
    VkInstance instance; VK(vkCreateInstance(&ii, nullptr, &instance));
    uint32_t one = 1; VkPhysicalDevice gpu; VK(vkEnumeratePhysicalDevices(instance, &one, &gpu));
    auto createSurface = reinterpret_cast<PFN_vkCreateHeadlessSurfaceEXT>(vkGetInstanceProcAddr(instance, "vkCreateHeadlessSurfaceEXT"));
    VkHeadlessSurfaceCreateInfoEXT hi{VK_STRUCTURE_TYPE_HEADLESS_SURFACE_CREATE_INFO_EXT};
    VkSurfaceKHR surface; VK(createSurface(instance, &hi, nullptr, &surface));
    VkBool32 canPresent; VK(vkGetPhysicalDeviceSurfaceSupportKHR(gpu, 0, surface, &canPresent));
    VkSurfaceCapabilitiesKHR can; VK(vkGetPhysicalDeviceSurfaceCapabilitiesKHR(gpu, surface, &can));
    uint32_t count; VK(vkGetPhysicalDeviceSurfaceFormatsKHR(gpu, surface, &count, nullptr));
    std::vector<VkSurfaceFormatKHR> formats(count); VK(vkGetPhysicalDeviceSurfaceFormatsKHR(gpu, surface, &count, formats.data()));
    bool offered = false; for (auto& f : formats) offered |= f.format == FORMAT;
    if (!canPresent || !offered) { std::fprintf(stderr, "the surface does not offer this\n"); return 1; }

    float priority = 1;
    VkDeviceQueueCreateInfo qi{VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO}; qi.queueCount = 1; qi.pQueuePriorities = &priority;
    VkPhysicalDeviceVulkan13Features f13{VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_VULKAN_1_3_FEATURES}; f13.synchronization2 = VK_TRUE;
    const char* deviceExtensions[] = {"VK_KHR_swapchain"};
    VkDeviceCreateInfo di{VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO}; di.pNext = &f13; di.queueCreateInfoCount = 1; di.pQueueCreateInfos = &qi;
    di.enabledExtensionCount = 1; di.ppEnabledExtensionNames = deviceExtensions;
    VkDevice device; VK(vkCreateDevice(gpu, &di, nullptr, &device));
    VkQueue queue; vkGetDeviceQueue(device, 0, 0, &queue);

    VkSwapchainCreateInfoKHR si{VK_STRUCTURE_TYPE_SWAPCHAIN_CREATE_INFO_KHR}; si.surface = surface; si.minImageCount = can.minImageCount;
    si.imageFormat = FORMAT; si.imageColorSpace = formats[0].colorSpace; si.imageExtent = {64, 64}; si.imageArrayLayers = 1;
    si.imageUsage = VK_IMAGE_USAGE_TRANSFER_DST_BIT; si.preTransform = can.currentTransform;
    si.compositeAlpha = VK_COMPOSITE_ALPHA_OPAQUE_BIT_KHR; si.presentMode = VK_PRESENT_MODE_FIFO_KHR; si.clipped = VK_TRUE;
    VkSwapchainKHR swapchain; VK(vkCreateSwapchainKHR(device, &si, nullptr, &swapchain));
    VK(vkGetSwapchainImagesKHR(device, swapchain, &count, nullptr));
    std::vector<VkImage> images(count); VK(vkGetSwapchainImagesKHR(device, swapchain, &count, images.data()));

    VkCommandPoolCreateInfo pi{VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO}; pi.flags = VK_COMMAND_POOL_CREATE_RESET_COMMAND_BUFFER_BIT;
    VkCommandPool pool; VK(vkCreateCommandPool(device, &pi, nullptr, &pool));
    VkCommandBufferAllocateInfo ci{VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO}; ci.commandPool = pool; ci.commandBufferCount = IN_FLIGHT;
    VkCommandBuffer cmds[IN_FLIGHT]; VK(vkAllocateCommandBuffers(device, &ci, cmds));
    VkSemaphoreCreateInfo semaphoreInfo{VK_STRUCTURE_TYPE_SEMAPHORE_CREATE_INFO};
    VkFenceCreateInfo fenceInfo{VK_STRUCTURE_TYPE_FENCE_CREATE_INFO}; fenceInfo.flags = VK_FENCE_CREATE_SIGNALED_BIT;
    VkSemaphore acquired[IN_FLIGHT]; VkFence finished[IN_FLIGHT]; std::vector<VkSemaphore> drawn(images.size()); // one for each image
    for (auto& s : acquired) VK(vkCreateSemaphore(device, &semaphoreInfo, nullptr, &s));
    for (auto& s : drawn) VK(vkCreateSemaphore(device, &semaphoreInfo, nullptr, &s));
    for (auto& f : finished) VK(vkCreateFence(device, &fenceInfo, nullptr, &f));

    for (uint32_t frame = 0; frame < FRAMES; frame++) {
        const uint32_t slot = frame % IN_FLIGHT;
        VK(vkWaitForFences(device, 1, &finished[slot], VK_TRUE, UINT64_MAX)); VK(vkResetFences(device, 1, &finished[slot]));
        uint32_t index; VK(vkAcquireNextImageKHR(device, swapchain, UINT64_MAX, acquired[slot], VK_NULL_HANDLE, &index));

        VkCommandBuffer cmd = cmds[slot];
        VkCommandBufferBeginInfo begin{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO}; VK(vkBeginCommandBuffer(cmd, &begin));
        VkImageMemoryBarrier2 b{VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER_2}; b.image = images[index];
        b.srcStageMask = b.dstStageMask = VK_PIPELINE_STAGE_2_CLEAR_BIT; b.dstAccessMask = VK_ACCESS_2_TRANSFER_WRITE_BIT;
        b.newLayout = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL; b.subresourceRange = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1};
        b.srcQueueFamilyIndex = b.dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
        VkDependencyInfo d{VK_STRUCTURE_TYPE_DEPENDENCY_INFO}; d.imageMemoryBarrierCount = 1; d.pImageMemoryBarriers = &b;
        vkCmdPipelineBarrier2(cmd, &d);
        VkClearColorValue color = {{0.2f * frame, 0.5f, 1.0f - 0.2f * frame, 1.0f}};
        vkCmdClearColorImage(cmd, images[index], VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, &color, 1, &b.subresourceRange);
        b.srcAccessMask = VK_ACCESS_2_TRANSFER_WRITE_BIT; b.dstStageMask = VK_PIPELINE_STAGE_2_NONE; b.dstAccessMask = VK_ACCESS_2_NONE;
        b.oldLayout = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL; b.newLayout = VK_IMAGE_LAYOUT_PRESENT_SRC_KHR;
        // >>> edit: to-present
        // <<< edit
        VK(vkEndCommandBuffer(cmd));

        VkSemaphoreSubmitInfo wait{VK_STRUCTURE_TYPE_SEMAPHORE_SUBMIT_INFO}; wait.semaphore = acquired[slot]; wait.stageMask = VK_PIPELINE_STAGE_2_CLEAR_BIT;
        VkSemaphoreSubmitInfo signal{VK_STRUCTURE_TYPE_SEMAPHORE_SUBMIT_INFO}; signal.semaphore = drawn[index]; signal.stageMask = VK_PIPELINE_STAGE_2_ALL_COMMANDS_BIT;
        VkCommandBufferSubmitInfo cs{VK_STRUCTURE_TYPE_COMMAND_BUFFER_SUBMIT_INFO}; cs.commandBuffer = cmd;
        VkSubmitInfo2 submit{VK_STRUCTURE_TYPE_SUBMIT_INFO_2}; submit.commandBufferInfoCount = 1; submit.pCommandBufferInfos = &cs;
        submit.signalSemaphoreInfoCount = 1; submit.pSignalSemaphoreInfos = &signal;
        VkPresentInfoKHR present{VK_STRUCTURE_TYPE_PRESENT_INFO_KHR}; present.swapchainCount = 1; present.pSwapchains = &swapchain; present.pImageIndices = &index;
        // >>> edit: waits
        submit.waitSemaphoreInfoCount = 1; submit.pWaitSemaphoreInfos = &wait;
        present.waitSemaphoreCount = 1; present.pWaitSemaphores = &drawn[index];
        // <<< edit
        VK(vkQueueSubmit2(queue, 1, &submit, finished[slot]));
        VK(vkQueuePresentKHR(queue, &present));
    }
    VK(vkDeviceWaitIdle(device));

    for (auto s : acquired) vkDestroySemaphore(device, s, nullptr);
    for (auto s : drawn) vkDestroySemaphore(device, s, nullptr);
    for (auto f : finished) vkDestroyFence(device, f, nullptr);
    vkDestroyCommandPool(device, pool, nullptr); vkDestroySwapchainKHR(device, swapchain, nullptr);
    vkDestroyDevice(device, nullptr); vkDestroySurfaceKHR(instance, surface, nullptr); vkDestroyInstance(instance, nullptr);
}
