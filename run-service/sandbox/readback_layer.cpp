// A small Vulkan layer, used only while replaying a Run. After every submit it saves the image the GPU just copied
// into a buffer (vkCmdCopyImageToBuffer) as a PPM. It reads the buffer before anything recorded later is replayed,
// so pixels the Learner's program wrote into that memory itself never count.
// LGBG_FRAMES, as "width height count source", says what the Challenge expects. With one frame, the last submit that
// copies wins. With more, each such submit is one frame, and frames of another size or beyond the count are only counted.
// With the source "present" a frame is what the program presents, and its own copies do not count.
// It sits below the validation layers, which therefore do not see its own calls.
#include <vulkan/vk_layer.h>
#include <vulkan/vulkan.h>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <map>
#include <mutex>
#include <utility>
#include <vector>

#define EXPORT extern "C" __attribute__((visibility("default")))

namespace {

struct Expected { unsigned width = 0, height = 0, count = 1; bool presented = false; };
const Expected expected = [] {
    Expected e;
    char source[16] = "";
    if (const char* text = std::getenv("LGBG_FRAMES")) std::sscanf(text, "%u %u %u %15s", &e.width, &e.height, &e.count, source);
    e.presented = !std::strcmp(source, "present");
    return e;
}();
unsigned framesDrawn = 0;

struct Copy { VkBuffer buffer; VkDeviceSize offset; uint32_t width, height; };
struct Binding { VkDeviceMemory memory; VkDeviceSize offset; };
struct Device {
    VkDevice handle;
    PFN_vkGetDeviceProcAddr next;
    template <class F> F get(const char* name) const { return reinterpret_cast<F>(next(handle, name)); }
};

std::mutex lock;
std::map<void*, PFN_vkGetInstanceProcAddr> instances;
std::map<void*, Device> devices;
std::map<VkImage, VkFormat> images;
std::map<VkBuffer, VkDeviceSize> bufferSizes;
std::map<VkBuffer, Binding> bindings;
std::map<VkDeviceMemory, char*> mapped; // points at offset 0 of the memory
std::map<VkCommandBuffer, std::vector<Copy>> copies;
struct Swapchain { VkFormat format; VkExtent2D size; };
std::map<VkSwapchainKHR, Swapchain> swapchains;
std::map<VkQueue, uint32_t> queueFamilies;

// Every dispatchable handle of one device starts with the same pointer.
void* key(const void* handle) { return *static_cast<void* const*>(handle); }

Device deviceOf(const void* handle) {
    std::lock_guard guard(lock);
    return devices.at(key(handle));
}

/// `pixels` has 4 bytes per pixel, in the order red, green, blue, or blue, green, red.
void write(const char* pixels, uint32_t width, uint32_t height, bool blueFirst, unsigned index) {
    char path[64];
    std::snprintf(path, sizeof path, "/work/out/frame%u.ppm", index);
    std::FILE* file = std::fopen(path, "wb");
    if (!file) return;
    std::fprintf(file, "P6\n%u %u\n255\n", width, height);
    std::vector<char> row(width * 3);
    for (uint32_t y = 0; y < height; y++) {
        for (uint32_t x = 0; x < width; x++) {
            const char* pixel = pixels + (size_t(y) * width + x) * 4;
            for (int c = 0; c < 3; c++) row[x * 3 + c] = pixel[blueFirst ? 2 - c : c];
        }
        std::fwrite(row.data(), 1, row.size(), file);
    }
    std::fclose(file);
}

void save(const Device& device, const Copy& copy, unsigned index) {
    Binding binding;
    char* base = nullptr;
    {
        std::lock_guard guard(lock);
        const VkDeviceSize size = VkDeviceSize(copy.width) * copy.height * 4;
        if (size == 0 || size > (64u << 20) || copy.offset + size > bufferSizes[copy.buffer]) return;
        if (!bindings.count(copy.buffer)) return;
        binding = bindings[copy.buffer];
        if (auto it = mapped.find(binding.memory); it != mapped.end()) base = it->second;
    }
    const bool mapHere = base == nullptr;
    if (mapHere) {
        void* p;
        if (device.get<PFN_vkMapMemory>("vkMapMemory")(device.handle, binding.memory, 0, VK_WHOLE_SIZE, 0, &p) != VK_SUCCESS) return;
        base = static_cast<char*>(p);
    }
    write(base + binding.offset + copy.offset, copy.width, copy.height, false, index);
    if (mapHere) device.get<PFN_vkUnmapMemory>("vkUnmapMemory")(device.handle, binding.memory);
}

/// Which file this frame belongs in, or -1 for none. Also keeps the number of frames for the Run service.
int nextFrame(uint32_t width, uint32_t height) {
    std::lock_guard guard(lock);
    const unsigned index = framesDrawn++;
    if (std::FILE* file = std::fopen("/work/out/frames.txt", "wb")) {
        std::fprintf(file, "%u", framesDrawn);
        std::fclose(file);
    }
    if (expected.count == 1) return 0;
    return index < expected.count && width == expected.width && height == expected.height ? int(index) : -1;
}

void afterSubmit(VkQueue queue, const std::vector<VkCommandBuffer>& submitted) {
    if (expected.presented) return;
    std::vector<Copy> done;
    {
        std::lock_guard guard(lock);
        for (VkCommandBuffer cmd : submitted)
            if (auto it = copies.find(cmd); it != copies.end()) done.insert(done.end(), it->second.begin(), it->second.end());
    }
    if (done.empty()) return;
    const Device device = deviceOf(queue);
    if (device.get<PFN_vkQueueWaitIdle>("vkQueueWaitIdle")(queue) != VK_SUCCESS) return;
    const Copy& copy = done.back();
    if (const int index = nextFrame(copy.width, copy.height); index >= 0) save(device, copy, unsigned(index));
}

/// Copies an image that is about to be presented, and saves it. Everything that draws into it was submitted before.
void savePresented(VkQueue queue, VkSwapchainKHR handle, uint32_t imageIndex) {
    const Device device = deviceOf(queue);
    Swapchain swapchain;
    uint32_t family;
    {
        std::lock_guard guard(lock);
        if (!swapchains.count(handle) || !queueFamilies.count(queue)) return;
        swapchain = swapchains[handle];
        family = queueFamilies[queue];
    }
    const auto [width, height] = swapchain.size;
    const int frame = nextFrame(width, height);
    const bool rgb = swapchain.format == VK_FORMAT_R8G8B8A8_UNORM || swapchain.format == VK_FORMAT_R8G8B8A8_SRGB;
    const bool bgr = swapchain.format == VK_FORMAT_B8G8R8A8_UNORM || swapchain.format == VK_FORMAT_B8G8R8A8_SRGB;
    const VkDeviceSize size = VkDeviceSize(width) * height * 4;
    if (frame < 0 || !(rgb || bgr) || size > (64u << 20)) return;

    uint32_t count = 0;
    const auto getImages = device.get<PFN_vkGetSwapchainImagesKHR>("vkGetSwapchainImagesKHR");
    getImages(device.handle, handle, &count, nullptr);
    std::vector<VkImage> all(count);
    getImages(device.handle, handle, &count, all.data());
    if (imageIndex >= count) return;

    VkBuffer buffer = VK_NULL_HANDLE;
    VkDeviceMemory memory = VK_NULL_HANDLE;
    VkCommandPool pool = VK_NULL_HANDLE;
    const auto copy = [&]() -> bool {
        VkBufferCreateInfo bufferInfo{VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO};
        bufferInfo.size = size;
        bufferInfo.usage = VK_BUFFER_USAGE_TRANSFER_DST_BIT;
        if (device.get<PFN_vkCreateBuffer>("vkCreateBuffer")(device.handle, &bufferInfo, nullptr, &buffer) != VK_SUCCESS) return false;
        VkMemoryRequirements needs;
        device.get<PFN_vkGetBufferMemoryRequirements>("vkGetBufferMemoryRequirements")(device.handle, buffer, &needs);
        VkMemoryAllocateInfo memoryInfo{VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO}; // lavapipe's only memory type is 0
        memoryInfo.allocationSize = needs.size;
        if (device.get<PFN_vkAllocateMemory>("vkAllocateMemory")(device.handle, &memoryInfo, nullptr, &memory) != VK_SUCCESS) return false;
        if (device.get<PFN_vkBindBufferMemory>("vkBindBufferMemory")(device.handle, buffer, memory, 0) != VK_SUCCESS) return false;
        VkCommandPoolCreateInfo poolInfo{VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO};
        poolInfo.queueFamilyIndex = family;
        if (device.get<PFN_vkCreateCommandPool>("vkCreateCommandPool")(device.handle, &poolInfo, nullptr, &pool) != VK_SUCCESS) return false;
        VkCommandBufferAllocateInfo cmdInfo{VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO};
        cmdInfo.commandPool = pool;
        cmdInfo.commandBufferCount = 1;
        VkCommandBuffer cmd;
        if (device.get<PFN_vkAllocateCommandBuffers>("vkAllocateCommandBuffers")(device.handle, &cmdInfo, &cmd) != VK_SUCCESS) return false;

        VkCommandBufferBeginInfo begin{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO};
        device.get<PFN_vkBeginCommandBuffer>("vkBeginCommandBuffer")(cmd, &begin);
        VkImageMemoryBarrier barrier{VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER};
        barrier.srcAccessMask = barrier.dstAccessMask = VK_ACCESS_MEMORY_READ_BIT | VK_ACCESS_MEMORY_WRITE_BIT;
        barrier.oldLayout = VK_IMAGE_LAYOUT_PRESENT_SRC_KHR;
        barrier.newLayout = VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL;
        barrier.srcQueueFamilyIndex = barrier.dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
        barrier.image = all[imageIndex];
        barrier.subresourceRange = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1};
        const auto record = device.get<PFN_vkCmdPipelineBarrier>("vkCmdPipelineBarrier");
        const auto everything = VK_PIPELINE_STAGE_ALL_COMMANDS_BIT;
        record(cmd, everything, everything, 0, 0, nullptr, 0, nullptr, 1, &barrier);
        VkBufferImageCopy region{};
        region.imageSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1};
        region.imageExtent = {width, height, 1};
        device.get<PFN_vkCmdCopyImageToBuffer>("vkCmdCopyImageToBuffer")(cmd, all[imageIndex], VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, buffer, 1, &region);
        std::swap(barrier.oldLayout, barrier.newLayout);
        record(cmd, everything, everything, 0, 0, nullptr, 0, nullptr, 1, &barrier);
        device.get<PFN_vkEndCommandBuffer>("vkEndCommandBuffer")(cmd);

        const auto waitIdle = device.get<PFN_vkQueueWaitIdle>("vkQueueWaitIdle");
        VkSubmitInfo submit{VK_STRUCTURE_TYPE_SUBMIT_INFO};
        submit.commandBufferCount = 1;
        submit.pCommandBuffers = &cmd;
        if (waitIdle(queue) != VK_SUCCESS) return false;
        if (device.get<PFN_vkQueueSubmit>("vkQueueSubmit")(queue, 1, &submit, VK_NULL_HANDLE) != VK_SUCCESS) return false;
        return waitIdle(queue) == VK_SUCCESS;
    };
    void* pixels;
    if (copy() && device.get<PFN_vkMapMemory>("vkMapMemory")(device.handle, memory, 0, VK_WHOLE_SIZE, 0, &pixels) == VK_SUCCESS)
        write(static_cast<char*>(pixels), width, height, bgr, unsigned(frame));
    device.get<PFN_vkDestroyCommandPool>("vkDestroyCommandPool")(device.handle, pool, nullptr);
    device.get<PFN_vkDestroyBuffer>("vkDestroyBuffer")(device.handle, buffer, nullptr);
    device.get<PFN_vkFreeMemory>("vkFreeMemory")(device.handle, memory, nullptr);
}

void addCopy(VkCommandBuffer cmd, VkImage image, VkBuffer buffer, VkDeviceSize offset, uint32_t rowLength, VkOffset3D at, VkExtent3D size) {
    std::lock_guard guard(lock);
    const bool tight = rowLength == 0 || rowLength == size.width;
    const VkFormat format = images[image];
    const bool rgba8 = format == VK_FORMAT_R8G8B8A8_UNORM || format == VK_FORMAT_R8G8B8A8_SRGB;
    if (rgba8 && tight && at.x == 0 && at.y == 0) copies[cmd].push_back({buffer, offset, size.width, size.height});
}

// Device functions

VKAPI_ATTR VkResult VKAPI_CALL CreateImage(VkDevice device, const VkImageCreateInfo* info, const VkAllocationCallbacks* alloc, VkImage* image) {
    VkResult r = deviceOf(device).get<PFN_vkCreateImage>("vkCreateImage")(device, info, alloc, image);
    std::lock_guard guard(lock);
    if (r == VK_SUCCESS) images[*image] = info->format;
    return r;
}
VKAPI_ATTR VkResult VKAPI_CALL CreateBuffer(VkDevice device, const VkBufferCreateInfo* info, const VkAllocationCallbacks* alloc, VkBuffer* buffer) {
    VkResult r = deviceOf(device).get<PFN_vkCreateBuffer>("vkCreateBuffer")(device, info, alloc, buffer);
    std::lock_guard guard(lock);
    if (r == VK_SUCCESS) { bufferSizes[*buffer] = info->size; bindings.erase(*buffer); }
    return r;
}
VKAPI_ATTR VkResult VKAPI_CALL BindBufferMemory(VkDevice device, VkBuffer buffer, VkDeviceMemory memory, VkDeviceSize offset) {
    VkResult r = deviceOf(device).get<PFN_vkBindBufferMemory>("vkBindBufferMemory")(device, buffer, memory, offset);
    std::lock_guard guard(lock);
    if (r == VK_SUCCESS) bindings[buffer] = {memory, offset};
    return r;
}
VKAPI_ATTR VkResult VKAPI_CALL BindBufferMemory2(VkDevice device, uint32_t count, const VkBindBufferMemoryInfo* infos) {
    VkResult r = deviceOf(device).get<PFN_vkBindBufferMemory2>("vkBindBufferMemory2")(device, count, infos);
    std::lock_guard guard(lock);
    for (uint32_t i = 0; r == VK_SUCCESS && i < count; i++) bindings[infos[i].buffer] = {infos[i].memory, infos[i].memoryOffset};
    return r;
}
VKAPI_ATTR void VKAPI_CALL FreeMemory(VkDevice device, VkDeviceMemory memory, const VkAllocationCallbacks* alloc) {
    { std::lock_guard guard(lock); mapped.erase(memory); }
    deviceOf(device).get<PFN_vkFreeMemory>("vkFreeMemory")(device, memory, alloc);
}
VKAPI_ATTR VkResult VKAPI_CALL MapMemory(VkDevice device, VkDeviceMemory memory, VkDeviceSize offset, VkDeviceSize size, VkMemoryMapFlags flags, void** data) {
    VkResult r = deviceOf(device).get<PFN_vkMapMemory>("vkMapMemory")(device, memory, offset, size, flags, data);
    std::lock_guard guard(lock);
    if (r == VK_SUCCESS) mapped[memory] = static_cast<char*>(*data) - offset;
    return r;
}
VKAPI_ATTR void VKAPI_CALL UnmapMemory(VkDevice device, VkDeviceMemory memory) {
    { std::lock_guard guard(lock); mapped.erase(memory); }
    deviceOf(device).get<PFN_vkUnmapMemory>("vkUnmapMemory")(device, memory);
}
VKAPI_ATTR VkResult VKAPI_CALL MapMemory2(VkDevice device, const VkMemoryMapInfo* info, void** data) {
    VkResult r = deviceOf(device).get<PFN_vkMapMemory2>("vkMapMemory2")(device, info, data);
    std::lock_guard guard(lock);
    if (r == VK_SUCCESS) mapped[info->memory] = static_cast<char*>(*data) - info->offset;
    return r;
}
VKAPI_ATTR VkResult VKAPI_CALL UnmapMemory2(VkDevice device, const VkMemoryUnmapInfo* info) {
    { std::lock_guard guard(lock); mapped.erase(info->memory); }
    return deviceOf(device).get<PFN_vkUnmapMemory2>("vkUnmapMemory2")(device, info);
}
VKAPI_ATTR VkResult VKAPI_CALL BeginCommandBuffer(VkCommandBuffer cmd, const VkCommandBufferBeginInfo* info) {
    { std::lock_guard guard(lock); copies.erase(cmd); }
    return deviceOf(cmd).get<PFN_vkBeginCommandBuffer>("vkBeginCommandBuffer")(cmd, info);
}
VKAPI_ATTR void VKAPI_CALL CmdCopyImageToBuffer(VkCommandBuffer cmd, VkImage image, VkImageLayout layout, VkBuffer buffer, uint32_t count, const VkBufferImageCopy* regions) {
    for (uint32_t i = 0; i < count; i++)
        addCopy(cmd, image, buffer, regions[i].bufferOffset, regions[i].bufferRowLength, regions[i].imageOffset, regions[i].imageExtent);
    deviceOf(cmd).get<PFN_vkCmdCopyImageToBuffer>("vkCmdCopyImageToBuffer")(cmd, image, layout, buffer, count, regions);
}
VKAPI_ATTR void VKAPI_CALL CmdCopyImageToBuffer2(VkCommandBuffer cmd, const VkCopyImageToBufferInfo2* info) {
    for (uint32_t i = 0; i < info->regionCount; i++) {
        const VkBufferImageCopy2& region = info->pRegions[i];
        addCopy(cmd, info->srcImage, info->dstBuffer, region.bufferOffset, region.bufferRowLength, region.imageOffset, region.imageExtent);
    }
    deviceOf(cmd).get<PFN_vkCmdCopyImageToBuffer2>("vkCmdCopyImageToBuffer2")(cmd, info);
}
VKAPI_ATTR VkResult VKAPI_CALL QueueSubmit(VkQueue queue, uint32_t count, const VkSubmitInfo* submits, VkFence fence) {
    VkResult r = deviceOf(queue).get<PFN_vkQueueSubmit>("vkQueueSubmit")(queue, count, submits, fence);
    std::vector<VkCommandBuffer> submitted;
    for (uint32_t i = 0; i < count; i++)
        submitted.insert(submitted.end(), submits[i].pCommandBuffers, submits[i].pCommandBuffers + submits[i].commandBufferCount);
    if (r == VK_SUCCESS) afterSubmit(queue, submitted);
    return r;
}
VKAPI_ATTR VkResult VKAPI_CALL QueueSubmit2(VkQueue queue, uint32_t count, const VkSubmitInfo2* submits, VkFence fence) {
    VkResult r = deviceOf(queue).get<PFN_vkQueueSubmit2>("vkQueueSubmit2")(queue, count, submits, fence);
    std::vector<VkCommandBuffer> submitted;
    for (uint32_t i = 0; i < count; i++)
        for (uint32_t j = 0; j < submits[i].commandBufferInfoCount; j++) submitted.push_back(submits[i].pCommandBufferInfos[j].commandBuffer);
    if (r == VK_SUCCESS) afterSubmit(queue, submitted);
    return r;
}

VKAPI_ATTR void VKAPI_CALL GetDeviceQueue(VkDevice device, uint32_t family, uint32_t index, VkQueue* queue) {
    deviceOf(device).get<PFN_vkGetDeviceQueue>("vkGetDeviceQueue")(device, family, index, queue);
    std::lock_guard guard(lock);
    queueFamilies[*queue] = family;
}
VKAPI_ATTR void VKAPI_CALL GetDeviceQueue2(VkDevice device, const VkDeviceQueueInfo2* info, VkQueue* queue) {
    deviceOf(device).get<PFN_vkGetDeviceQueue2>("vkGetDeviceQueue2")(device, info, queue);
    std::lock_guard guard(lock);
    queueFamilies[*queue] = info->queueFamilyIndex;
}
VKAPI_ATTR VkResult VKAPI_CALL CreateSwapchainKHR(VkDevice device, const VkSwapchainCreateInfoKHR* given, const VkAllocationCallbacks* alloc, VkSwapchainKHR* swapchain) {
    VkSwapchainCreateInfoKHR info = *given;
    info.imageUsage |= VK_IMAGE_USAGE_TRANSFER_SRC_BIT; // for savePresented
    VkResult r = deviceOf(device).get<PFN_vkCreateSwapchainKHR>("vkCreateSwapchainKHR")(device, &info, alloc, swapchain);
    std::lock_guard guard(lock);
    if (r == VK_SUCCESS) swapchains[*swapchain] = {info.imageFormat, info.imageExtent};
    return r;
}
VKAPI_ATTR VkResult VKAPI_CALL QueuePresentKHR(VkQueue queue, const VkPresentInfoKHR* info) {
    for (uint32_t i = 0; expected.presented && i < info->swapchainCount; i++) savePresented(queue, info->pSwapchains[i], info->pImageIndices[i]);
    return deviceOf(queue).get<PFN_vkQueuePresentKHR>("vkQueuePresentKHR")(queue, info);
}

// Instance and device creation: the boilerplate every layer needs

template <class Link, class Info> Link* findLink(const Info* info, VkStructureType type) {
    auto* link = static_cast<Link*>(const_cast<void*>(info->pNext));
    while (link && !(link->sType == type && link->function == VK_LAYER_LINK_INFO)) link = static_cast<Link*>(const_cast<void*>(link->pNext));
    return link;
}

VKAPI_ATTR VkResult VKAPI_CALL CreateInstance(const VkInstanceCreateInfo* info, const VkAllocationCallbacks* alloc, VkInstance* instance) {
    auto* link = findLink<VkLayerInstanceCreateInfo>(info, VK_STRUCTURE_TYPE_LOADER_INSTANCE_CREATE_INFO);
    if (!link) return VK_ERROR_INITIALIZATION_FAILED;
    const auto next = link->u.pLayerInfo->pfnNextGetInstanceProcAddr;
    link->u.pLayerInfo = link->u.pLayerInfo->pNext;
    VkResult r = reinterpret_cast<PFN_vkCreateInstance>(next(VK_NULL_HANDLE, "vkCreateInstance"))(info, alloc, instance);
    std::lock_guard guard(lock);
    if (r == VK_SUCCESS) instances[key(*instance)] = next;
    return r;
}
VKAPI_ATTR VkResult VKAPI_CALL CreateDevice(VkPhysicalDevice gpu, const VkDeviceCreateInfo* info, const VkAllocationCallbacks* alloc, VkDevice* device) {
    auto* link = findLink<VkLayerDeviceCreateInfo>(info, VK_STRUCTURE_TYPE_LOADER_DEVICE_CREATE_INFO);
    if (!link) return VK_ERROR_INITIALIZATION_FAILED;
    const auto nextInstance = link->u.pLayerInfo->pfnNextGetInstanceProcAddr;
    const auto nextDevice = link->u.pLayerInfo->pfnNextGetDeviceProcAddr;
    link->u.pLayerInfo = link->u.pLayerInfo->pNext;
    VkResult r = reinterpret_cast<PFN_vkCreateDevice>(nextInstance(VK_NULL_HANDLE, "vkCreateDevice"))(gpu, info, alloc, device);
    std::lock_guard guard(lock);
    if (r == VK_SUCCESS) devices[key(*device)] = {*device, nextDevice};
    return r;
}

PFN_vkVoidFunction find(const char* name) {
#define HOOK(f) if (!std::strcmp(name, "vk" #f)) return reinterpret_cast<PFN_vkVoidFunction>(f)
#define HOOK_KHR(f) HOOK(f); if (!std::strcmp(name, "vk" #f "KHR")) return reinterpret_cast<PFN_vkVoidFunction>(f)
    HOOK(CreateInstance); HOOK(CreateDevice); HOOK(CreateImage); HOOK(CreateBuffer); HOOK(FreeMemory);
    HOOK(BindBufferMemory); HOOK_KHR(BindBufferMemory2); HOOK(BeginCommandBuffer);
    HOOK(MapMemory); HOOK(UnmapMemory); HOOK_KHR(MapMemory2); HOOK_KHR(UnmapMemory2);
    HOOK(CmdCopyImageToBuffer); HOOK_KHR(CmdCopyImageToBuffer2); HOOK(QueueSubmit); HOOK_KHR(QueueSubmit2);
    HOOK(GetDeviceQueue); HOOK(GetDeviceQueue2); HOOK(CreateSwapchainKHR); HOOK(QueuePresentKHR);
    return nullptr;
}

} // namespace

EXPORT VKAPI_ATTR PFN_vkVoidFunction VKAPI_CALL readbackGetDeviceProcAddr(VkDevice device, const char* name) {
    if (!std::strcmp(name, "vkGetDeviceProcAddr")) return reinterpret_cast<PFN_vkVoidFunction>(readbackGetDeviceProcAddr);
    const Device d = deviceOf(device);
    PFN_vkVoidFunction next = d.next(d.handle, name);
    PFN_vkVoidFunction hook = next ? find(name) : nullptr; // never claim a function the driver does not have
    return hook ? hook : next;
}
EXPORT VKAPI_ATTR PFN_vkVoidFunction VKAPI_CALL readbackGetInstanceProcAddr(VkInstance instance, const char* name) {
    if (!std::strcmp(name, "vkGetInstanceProcAddr")) return reinterpret_cast<PFN_vkVoidFunction>(readbackGetInstanceProcAddr);
    if (!std::strcmp(name, "vkGetDeviceProcAddr")) return reinterpret_cast<PFN_vkVoidFunction>(readbackGetDeviceProcAddr);
    if (PFN_vkVoidFunction hook = find(name)) return hook;
    if (!instance) return nullptr;
    PFN_vkGetInstanceProcAddr next;
    { std::lock_guard guard(lock); next = instances.at(key(instance)); }
    return next(instance, name);
}
EXPORT VKAPI_ATTR VkResult VKAPI_CALL vkNegotiateLoaderLayerInterfaceVersion(VkNegotiateLayerInterface* version) {
    if (version->loaderLayerInterfaceVersion > 2) version->loaderLayerInterfaceVersion = 2;
    version->pfnGetInstanceProcAddr = readbackGetInstanceProcAddr;
    version->pfnGetDeviceProcAddr = readbackGetDeviceProcAddr;
    version->pfnGetPhysicalDeviceProcAddr = nullptr;
    return VK_SUCCESS;
}
