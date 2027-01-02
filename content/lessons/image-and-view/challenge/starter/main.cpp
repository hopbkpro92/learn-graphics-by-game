// Learner Renderer, step 3: creates an image to render into.
#include <vulkan/vulkan.h>
#include <cstdio>
#include <cstdlib>
#include <vector>

#define VK(call) do { VkResult r = (call); if (r != VK_SUCCESS) { \
    std::fprintf(stderr, "%s:%d: %s -> VkResult %d\n", __FILE__, __LINE__, #call, r); std::exit(1); } } while (0)

static const uint32_t W = 512, H = 512;
static VkPhysicalDevice gpu;
static VkDevice device;

// Finds a kind of memory that fits, and allocates it
static VkDeviceMemory allocate(VkMemoryRequirements needs, VkMemoryPropertyFlags wanted) {
    VkPhysicalDeviceMemoryProperties memory;
    vkGetPhysicalDeviceMemoryProperties(gpu, &memory);
    for (uint32_t i = 0; i < memory.memoryTypeCount; i++) {
        bool allowed = needs.memoryTypeBits & (1u << i);
        if (!allowed || (memory.memoryTypes[i].propertyFlags & wanted) != wanted) continue;
        VkMemoryAllocateInfo info{VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO};
        info.allocationSize = needs.size;
        info.memoryTypeIndex = i;
        VkDeviceMemory result;
        VK(vkAllocateMemory(device, &info, nullptr, &result));
        return result;
    }
    std::fprintf(stderr, "no suitable memory type\n");
    std::exit(1);
}

int main() {
    // Instance: the connection between this program and Vulkan
    VkApplicationInfo app{VK_STRUCTURE_TYPE_APPLICATION_INFO};
    app.apiVersion = VK_API_VERSION_1_4;
    VkInstanceCreateInfo instanceInfo{VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO};
    instanceInfo.pApplicationInfo = &app;
    VkInstance instance;
    VK(vkCreateInstance(&instanceInfo, nullptr, &instance));

    // Physical device: take the first GPU
    uint32_t count = 1;
    VkResult found = vkEnumeratePhysicalDevices(instance, &count, &gpu);
    if (count == 0 || found < 0) { std::fprintf(stderr, "no Vulkan device\n"); return 1; }

    // Queue family: the first one that can draw
    uint32_t familyCount = 0;
    vkGetPhysicalDeviceQueueFamilyProperties(gpu, &familyCount, nullptr);
    std::vector<VkQueueFamilyProperties> families(familyCount);
    vkGetPhysicalDeviceQueueFamilyProperties(gpu, &familyCount, families.data());
    uint32_t family = 0;
    while (!(families[family].queueFlags & VK_QUEUE_GRAPHICS_BIT)) family++;

    // Device and queue
    float priority = 1.0f;
    VkDeviceQueueCreateInfo queueInfo{VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO};
    queueInfo.queueFamilyIndex = family;
    queueInfo.queueCount = 1;
    queueInfo.pQueuePriorities = &priority;
    VkPhysicalDeviceVulkan13Features features{VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_VULKAN_1_3_FEATURES};
    features.dynamicRendering = VK_TRUE;
    features.synchronization2 = VK_TRUE;
    VkDeviceCreateInfo deviceInfo{VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO};
    deviceInfo.pNext = &features;
    deviceInfo.queueCreateInfoCount = 1;
    deviceInfo.pQueueCreateInfos = &queueInfo;
    VK(vkCreateDevice(gpu, &deviceInfo, nullptr, &device));
    VkQueue queue;
    vkGetDeviceQueue(device, family, 0, &queue);

    // Image: only a description so far, without memory
    VkImageCreateInfo imageInfo{VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO};
    imageInfo.imageType = VK_IMAGE_TYPE_2D;
    imageInfo.extent = {W, H, 1};
    imageInfo.mipLevels = 1;
    imageInfo.arrayLayers = 1;
    imageInfo.samples = VK_SAMPLE_COUNT_1_BIT;
    // >>> edit: image
    imageInfo.format = VK_FORMAT_R8_UNORM;
    imageInfo.usage = VK_IMAGE_USAGE_TRANSFER_SRC_BIT;
    // <<< edit
    VkImage image;
    VK(vkCreateImage(device, &imageInfo, nullptr, &image));

    // Memory: ask what the image needs, then allocate it
    VkMemoryRequirements needs;
    vkGetImageMemoryRequirements(device, image, &needs);
    std::printf("the image needs %llu bytes\n", static_cast<unsigned long long>(needs.size));
    VkDeviceMemory imageMemory = allocate(needs, VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT);
    // >>> edit: bind
    // Connect `imageMemory` to `image`
    // <<< edit

    // Image view: how rendering looks at the image
    VkImageViewCreateInfo viewInfo{VK_STRUCTURE_TYPE_IMAGE_VIEW_CREATE_INFO};
    viewInfo.image = image;
    viewInfo.viewType = VK_IMAGE_VIEW_TYPE_2D;
    // >>> edit: view
    viewInfo.format = VK_FORMAT_R8_UNORM;
    // <<< edit
    viewInfo.subresourceRange = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1};
    VkImageView view;
    VK(vkCreateImageView(device, &viewInfo, nullptr, &view));
    std::printf("the image is ready\n");

    vkDestroyImageView(device, view, nullptr);
    vkDestroyImage(device, image, nullptr);
    vkFreeMemory(device, imageMemory, nullptr);
    vkDestroyDevice(device, nullptr);
    vkDestroyInstance(instance, nullptr);
}
