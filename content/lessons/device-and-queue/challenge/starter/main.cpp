// Learner Renderer, step 2: connects to the GPU and gets a queue to send work to.
#include <vulkan/vulkan.h>
#include <cstdio>
#include <cstdlib>
#include <vector>

#define VK(call) do { VkResult r = (call); if (r != VK_SUCCESS) { \
    std::fprintf(stderr, "%s:%d: %s -> VkResult %d\n", __FILE__, __LINE__, #call, r); std::exit(1); } } while (0)

// Can this queue family run drawing commands?
static bool canDraw(const VkQueueFamilyProperties& family) {
    // >>> edit: queue-family
    return false;
    // <<< edit
}

// The GPU on this server has a single queue family. Graphics cards have more, so this tries your function on some
// of theirs too.
static void tryCanDraw() {
    struct Example { const char* supports; VkQueueFlags flags; bool expected; };
    const Example examples[] = {
        {"graphics, compute and transfer", VK_QUEUE_GRAPHICS_BIT | VK_QUEUE_COMPUTE_BIT | VK_QUEUE_TRANSFER_BIT, true},
        {"only compute and transfer", VK_QUEUE_COMPUTE_BIT | VK_QUEUE_TRANSFER_BIT, false},
        {"only transfer", VK_QUEUE_TRANSFER_BIT, false},
    };
    for (const Example& example : examples) {
        VkQueueFamilyProperties family{};
        family.queueFlags = example.flags;
        family.queueCount = 1;
        if (canDraw(family) == example.expected) continue;
        std::fprintf(stderr, "canDraw must return %s for a queue family that supports %s\n",
                     example.expected ? "true" : "false", example.supports);
        std::exit(1);
    }
}

int main() {
    tryCanDraw();

    // Instance: the connection between this program and Vulkan
    VkApplicationInfo app{VK_STRUCTURE_TYPE_APPLICATION_INFO};
    app.apiVersion = VK_API_VERSION_1_4;
    VkInstanceCreateInfo instanceInfo{VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO};
    instanceInfo.pApplicationInfo = &app;
    VkInstance instance;
    VK(vkCreateInstance(&instanceInfo, nullptr, &instance));

    // Physical device: take the first GPU
    VkPhysicalDevice gpu;
    uint32_t count = 1;
    VkResult found = vkEnumeratePhysicalDevices(instance, &count, &gpu);
    if (count == 0 || found < 0) { std::fprintf(stderr, "no Vulkan device\n"); return 1; }
    VkPhysicalDeviceProperties properties;
    vkGetPhysicalDeviceProperties(gpu, &properties);
    std::printf("physical device: %s\n", properties.deviceName);

    // Queue family: the first one that can draw
    uint32_t familyCount = 0;
    vkGetPhysicalDeviceQueueFamilyProperties(gpu, &familyCount, nullptr);
    std::vector<VkQueueFamilyProperties> families(familyCount);
    vkGetPhysicalDeviceQueueFamilyProperties(gpu, &familyCount, families.data());
    uint32_t family = 0;
    while (family < familyCount && !canDraw(families[family])) family++;
    if (family == familyCount) { std::fprintf(stderr, "no queue family can draw\n"); return 1; }
    std::printf("queue family: %u of %u\n", family, familyCount);

    // Device, with one queue of that family
    float priority = 1.0f;
    VkDeviceQueueCreateInfo queueInfo{VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO};
    queueInfo.queueFamilyIndex = family;
    queueInfo.queueCount = 1;
    queueInfo.pQueuePriorities = &priority;
    VkPhysicalDeviceVulkan13Features features{VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_VULKAN_1_3_FEATURES};
    VkDeviceCreateInfo deviceInfo{VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO};
    deviceInfo.queueCreateInfoCount = 1;
    deviceInfo.pQueueCreateInfos = &queueInfo;
    // >>> edit: features
    // 1. Turn on dynamicRendering and synchronization2 in `features`
    // 2. Make `deviceInfo` point to `features`
    // <<< edit
    VkDevice device;
    VK(vkCreateDevice(gpu, &deviceInfo, nullptr, &device));
    VkQueue queue;
    vkGetDeviceQueue(device, family, 0, &queue);

    // Try the queue: send it no work at all, and wait until it says it is done. vkQueueSubmit2 needs synchronization2.
    VkFenceCreateInfo fenceInfo{VK_STRUCTURE_TYPE_FENCE_CREATE_INFO};
    VkFence fence;
    VK(vkCreateFence(device, &fenceInfo, nullptr, &fence));
    VK(vkQueueSubmit2(queue, 0, nullptr, fence));
    VK(vkWaitForFences(device, 1, &fence, VK_TRUE, UINT64_MAX));
    std::printf("the queue works\n");

    vkDestroyFence(device, fence, nullptr);
    vkDestroyDevice(device, nullptr);
    vkDestroyInstance(instance, nullptr);
}
