// Pixels written by the CPU go through a buffer into an image, twice, and the image is read back each time.
#include <vulkan/vulkan.h>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#define VK(call) do { VkResult r = (call); if (r != VK_SUCCESS) { \
    std::fprintf(stderr, "%d: %s -> VkResult %d\n", __LINE__, #call, r); std::exit(1); } } while (0)

static const uint32_t SIZE = 64;

// Every pixel is different, so nothing but these bytes gives the expected image
static void paint(void* to) {
    unsigned char* p = static_cast<unsigned char*>(to);
    for (uint32_t i = 0; i < SIZE * SIZE; i++, p += 4) { p[0] = i % SIZE * 4; p[1] = i / SIZE * 4; p[2] = 128; p[3] = 255; }
}

int main() {
    VkApplicationInfo app{VK_STRUCTURE_TYPE_APPLICATION_INFO}; app.apiVersion = VK_API_VERSION_1_4;
    VkInstanceCreateInfo ii{VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO}; ii.pApplicationInfo = &app;
    VkInstance instance; VK(vkCreateInstance(&ii, nullptr, &instance));
    uint32_t one = 1; VkPhysicalDevice gpu; VK(vkEnumeratePhysicalDevices(instance, &one, &gpu));
    float priority = 1;
    VkDeviceQueueCreateInfo qi{VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO}; qi.queueCount = 1; qi.pQueuePriorities = &priority;
    VkPhysicalDeviceVulkan13Features f13{VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_VULKAN_1_3_FEATURES}; f13.synchronization2 = VK_TRUE;
    VkDeviceCreateInfo di{VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO}; di.pNext = &f13; di.queueCreateInfoCount = 1; di.pQueueCreateInfos = &qi;
    VkDevice device; VK(vkCreateDevice(gpu, &di, nullptr, &device));
    VkQueue queue; vkGetDeviceQueue(device, 0, 0, &queue);

    // lavapipe has one kind of memory, which the CPU can write
    auto allocate = [&](VkMemoryRequirements needs) {
        VkMemoryAllocateInfo ai{VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO}; ai.allocationSize = needs.size;
        VkDeviceMemory memory; VK(vkAllocateMemory(device, &ai, nullptr, &memory)); return memory;
    };
    VkMemoryRequirements needs;
    VkBufferCreateInfo bi{VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO}; bi.size = SIZE * SIZE * 4;
    bi.usage = VK_BUFFER_USAGE_TRANSFER_SRC_BIT | VK_BUFFER_USAGE_TRANSFER_DST_BIT;
    VkBuffer upload, readback; VK(vkCreateBuffer(device, &bi, nullptr, &upload)); VK(vkCreateBuffer(device, &bi, nullptr, &readback));
    vkGetBufferMemoryRequirements(device, upload, &needs);
    VkDeviceMemory uploadMemory = allocate(needs), readbackMemory = allocate(needs);
    VK(vkBindBufferMemory(device, upload, uploadMemory, 0)); VK(vkBindBufferMemory(device, readback, readbackMemory, 0));
    VkImageCreateInfo mi{VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO}; mi.imageType = VK_IMAGE_TYPE_2D; mi.format = VK_FORMAT_R8G8B8A8_UNORM;
    mi.extent = {SIZE, SIZE, 1}; mi.mipLevels = mi.arrayLayers = 1; mi.samples = VK_SAMPLE_COUNT_1_BIT;
    mi.usage = VK_IMAGE_USAGE_TRANSFER_SRC_BIT | VK_IMAGE_USAGE_TRANSFER_DST_BIT;
    VkImage image; VK(vkCreateImage(device, &mi, nullptr, &image));
    vkGetImageMemoryRequirements(device, image, &needs);
    VkDeviceMemory imageMemory = allocate(needs); VK(vkBindImageMemory(device, image, imageMemory, 0));

    VkCommandPoolCreateInfo pi{VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO};
    VkCommandPool pool; VK(vkCreateCommandPool(device, &pi, nullptr, &pool));
    auto copyThrough = [&] {
        VkCommandBufferAllocateInfo ci{VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO}; ci.commandPool = pool; ci.commandBufferCount = 1;
        VkCommandBuffer cmd; VK(vkAllocateCommandBuffers(device, &ci, &cmd));
        VkCommandBufferBeginInfo begin{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO}; VK(vkBeginCommandBuffer(cmd, &begin));
        VkImageMemoryBarrier2 b{VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER_2};
        b.srcStageMask = b.dstStageMask = VK_PIPELINE_STAGE_2_COPY_BIT; b.dstAccessMask = VK_ACCESS_2_TRANSFER_WRITE_BIT;
        b.newLayout = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL; b.image = image; b.subresourceRange = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1};
        b.srcQueueFamilyIndex = b.dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
        VkDependencyInfo d{VK_STRUCTURE_TYPE_DEPENDENCY_INFO}; d.imageMemoryBarrierCount = 1; d.pImageMemoryBarriers = &b;
        vkCmdPipelineBarrier2(cmd, &d);
        VkBufferImageCopy copy{}; copy.imageSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1}; copy.imageExtent = {SIZE, SIZE, 1};
        vkCmdCopyBufferToImage(cmd, upload, image, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, 1, &copy);
        b.srcAccessMask = VK_ACCESS_2_TRANSFER_WRITE_BIT; b.dstAccessMask = VK_ACCESS_2_TRANSFER_READ_BIT;
        b.oldLayout = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL; b.newLayout = VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL;
        vkCmdPipelineBarrier2(cmd, &d);
        vkCmdCopyImageToBuffer(cmd, image, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, readback, 1, &copy);
        VK(vkEndCommandBuffer(cmd));
        VkCommandBufferSubmitInfo cs{VK_STRUCTURE_TYPE_COMMAND_BUFFER_SUBMIT_INFO}; cs.commandBuffer = cmd;
        VkSubmitInfo2 submit{VK_STRUCTURE_TYPE_SUBMIT_INFO_2}; submit.commandBufferInfoCount = 1; submit.pCommandBufferInfos = &cs;
        VK(vkQueueSubmit2(queue, 1, &submit, VK_NULL_HANDLE)); VK(vkQueueWaitIdle(queue));
    };

    void* mapped = nullptr;
    // >>> edit: first-write
    // <<< edit
    copyThrough();
    // >>> edit: second-write
    // <<< edit
    copyThrough();

    vkDestroyCommandPool(device, pool, nullptr); vkDestroyImage(device, image, nullptr); vkFreeMemory(device, imageMemory, nullptr);
    vkDestroyBuffer(device, upload, nullptr); vkDestroyBuffer(device, readback, nullptr);
    vkFreeMemory(device, uploadMemory, nullptr); vkFreeMemory(device, readbackMemory, nullptr);
    vkDestroyDevice(device, nullptr); vkDestroyInstance(instance, nullptr);
    (void)mapped;
}
