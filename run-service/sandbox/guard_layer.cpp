// A small Vulkan layer, used only while replaying a Run. It sits above the validation layers and protects their report:
// - A program can configure the validation layers, or switch them off, through the pNext chain of vkCreateInstance.
//   This removes everything from that chain that the loader did not put there itself.
// - Every new instance starts an empty report. This first moves the report of the previous instance aside.
#include <vulkan/vk_layer.h>
#include <vulkan/vulkan.h>
#include <cstdio>
#include <cstring>
#include <map>
#include <mutex>
#include <string>

#define EXPORT extern "C" __attribute__((visibility("default")))

namespace {

std::mutex lock;
std::map<void*, PFN_vkGetInstanceProcAddr> instances;
int reports = 0;

void* key(const void* handle) { return *static_cast<void* const*>(handle); }

VKAPI_ATTR VkResult VKAPI_CALL CreateInstance(const VkInstanceCreateInfo* given, const VkAllocationCallbacks* alloc, VkInstance* instance) {
    VkInstanceCreateInfo info = *given;
    VkLayerInstanceCreateInfo* link = nullptr;
    info.pNext = nullptr;
    VkBaseOutStructure* last = nullptr;
    for (auto* next = static_cast<VkBaseOutStructure*>(const_cast<void*>(given->pNext)); next; next = next->pNext) {
        if (next->sType != VK_STRUCTURE_TYPE_LOADER_INSTANCE_CREATE_INFO) continue;
        auto* loader = reinterpret_cast<VkLayerInstanceCreateInfo*>(next);
        if (loader->function == VK_LAYER_LINK_INFO && !link) link = loader;
        if (last) last->pNext = next; else info.pNext = next;
        last = next;
    }
    if (last) last->pNext = nullptr;
    if (!link) return VK_ERROR_INITIALIZATION_FAILED;

    std::lock_guard guard(lock);
    std::rename("/work/out/validation.txt", ("/work/out/validation-" + std::to_string(++reports) + ".txt").c_str());
    const auto next = link->u.pLayerInfo->pfnNextGetInstanceProcAddr;
    link->u.pLayerInfo = link->u.pLayerInfo->pNext;
    VkResult r = reinterpret_cast<PFN_vkCreateInstance>(next(VK_NULL_HANDLE, "vkCreateInstance"))(&info, alloc, instance);
    if (r == VK_SUCCESS) instances[key(*instance)] = next;
    return r;
}

} // namespace

EXPORT VKAPI_ATTR PFN_vkVoidFunction VKAPI_CALL guardGetInstanceProcAddr(VkInstance instance, const char* name) {
    if (!std::strcmp(name, "vkGetInstanceProcAddr")) return reinterpret_cast<PFN_vkVoidFunction>(guardGetInstanceProcAddr);
    if (!std::strcmp(name, "vkCreateInstance")) return reinterpret_cast<PFN_vkVoidFunction>(CreateInstance);
    if (!instance) return nullptr;
    PFN_vkGetInstanceProcAddr next;
    { std::lock_guard guard(lock); next = instances.at(key(instance)); }
    return next(instance, name);
}
EXPORT VKAPI_ATTR VkResult VKAPI_CALL vkNegotiateLoaderLayerInterfaceVersion(VkNegotiateLayerInterface* version) {
    if (version->loaderLayerInterfaceVersion > 2) version->loaderLayerInterfaceVersion = 2;
    version->pfnGetInstanceProcAddr = guardGetInstanceProcAddr;
    version->pfnGetDeviceProcAddr = nullptr; // Instance functions only.
    version->pfnGetPhysicalDeviceProcAddr = nullptr;
    return VK_SUCCESS;
}
