// The parts of the renderer, from Lessons 2 to 29. The window and the loop are in main.cpp.
#pragma once
#define GLM_FORCE_DEPTH_ZERO_TO_ONE
#include <vulkan/vulkan.h>
#include <glm/glm.hpp>
#include <glm/gtc/matrix_transform.hpp>
#include "fail.h"
#include "load_image.h"
#include "load_model.h"
#define GLFW_INCLUDE_NONE
#include <GLFW/glfw3.h>
#include <algorithm>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <initializer_list>
#include <iterator>
#include <string>
#include <vector>

#define VK(call) do { VkResult r = (call); if (r != VK_SUCCESS) \
    fail(std::string(__FILE__) + ":" + std::to_string(__LINE__) + ": " #call " -> VkResult " + std::to_string(r)); } while (0)

static const uint32_t SHADOW_SIZE = 1024; // The shaders need it too: PIXEL is 1.0 / SHADOW_SIZE
// Lesson 20: textures hold sRGB colors, and the shaders calculate with linear ones
static const VkFormat TEXTURE_FORMAT = VK_FORMAT_R8G8B8A8_SRGB, DEPTH_FORMAT = VK_FORMAT_D32_SFLOAT;
static const VkMemoryPropertyFlags CPU_CAN_WRITE = VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT;

static VkInstance instance;
static VkSurfaceKHR surface;
static VkPhysicalDevice gpu;
static VkDevice device;
static VkQueue queue;
static uint32_t queueFamily;
static VkSurfaceFormatKHR surfaceFormat; // How the screen wants its colors
static VkCommandPool pool;

// The normal points away from the surface, and its length is 1.
struct Vertex { float position[3]; float normal[3]; float uv[2]; };

struct Buffer { VkBuffer buffer; VkDeviceMemory memory; };
// `Image` is a picture read from a file, from load_image.h. This one is in the GPU's memory.
struct GpuImage { VkImage image; VkDeviceMemory memory; VkImageView view; uint32_t width, height, levels; };
struct Mesh { Buffer vertices, indices; uint32_t indexCount; VkIndexType indexType = VK_INDEX_TYPE_UINT16; };

inline std::string versionText(uint32_t version) {
    return std::to_string(VK_API_VERSION_MAJOR(version)) + "." + std::to_string(VK_API_VERSION_MINOR(version));
}

// The instance and the surface of the window
inline void createInstance(GLFWwindow* window) {
    uint32_t version;
    VK(vkEnumerateInstanceVersion(&version));
    if (version < VK_API_VERSION_1_3) fail("This program needs Vulkan 1.3, but this computer has " + versionText(version) + ".\nPlease update the driver of your graphics card.");
    VkApplicationInfo app{VK_STRUCTURE_TYPE_APPLICATION_INFO};
    app.apiVersion = VK_API_VERSION_1_3;
    VkInstanceCreateInfo info{VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO};
    info.pApplicationInfo = &app;
    info.ppEnabledExtensionNames = glfwGetRequiredInstanceExtensions(&info.enabledExtensionCount);
#ifndef NDEBUG
    // In a Debug build, the validation layers of the Vulkan SDK write their errors to the console
    const char* validation = "VK_LAYER_KHRONOS_validation";
    uint32_t count;
    VK(vkEnumerateInstanceLayerProperties(&count, nullptr));
    std::vector<VkLayerProperties> layers(count);
    VK(vkEnumerateInstanceLayerProperties(&count, layers.data()));
    for (const VkLayerProperties& layer : layers) {
        if (std::strcmp(layer.layerName, validation) != 0) continue;
        info.enabledLayerCount = 1;
        info.ppEnabledLayerNames = &validation;
    }
    if (info.enabledLayerCount == 0) std::printf("The validation layers are not installed, so errors may go unnoticed.\n");
#endif
    VkResult created = vkCreateInstance(&info, nullptr, &instance);
    if (created == VK_ERROR_INCOMPATIBLE_DRIVER) fail("No graphics card here has a driver for Vulkan.\nPlease install the newest driver of your graphics card.");
    VK(created);
    VK(glfwCreateWindowSurface(instance, window, nullptr, &surface));
}

// What is missing on this GPU, or nothing. Also finds the queue family and the format to use with it.
inline std::string whatIsMissing(VkPhysicalDevice candidate, uint32_t& family, VkSurfaceFormatKHR& format) {
    VkPhysicalDeviceProperties properties;
    vkGetPhysicalDeviceProperties(candidate, &properties);
    if (properties.apiVersion < VK_API_VERSION_1_3) return "has only Vulkan " + versionText(properties.apiVersion);

    VkPhysicalDeviceVulkan13Features features13{VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_VULKAN_1_3_FEATURES};
    VkPhysicalDeviceFeatures2 features{VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_FEATURES_2, &features13};
    vkGetPhysicalDeviceFeatures2(candidate, &features);
    if (!features13.dynamicRendering || !features13.synchronization2) return "lacks dynamic rendering or synchronization2";

    VkFormatProperties depth;
    vkGetPhysicalDeviceFormatProperties(candidate, DEPTH_FORMAT, &depth);
    if (!(depth.optimalTilingFeatures & VK_FORMAT_FEATURE_SAMPLED_IMAGE_FILTER_LINEAR_BIT)) return "cannot blend the pixels of a shadow map";

    uint32_t count;
    VK(vkEnumerateDeviceExtensionProperties(candidate, nullptr, &count, nullptr));
    std::vector<VkExtensionProperties> extensions(count);
    VK(vkEnumerateDeviceExtensionProperties(candidate, nullptr, &count, extensions.data()));
    if (std::none_of(extensions.begin(), extensions.end(), [](auto& e) { return std::strcmp(e.extensionName, VK_KHR_SWAPCHAIN_EXTENSION_NAME) == 0; }))
        return "cannot show images in a window";

    vkGetPhysicalDeviceQueueFamilyProperties(candidate, &count, nullptr);
    std::vector<VkQueueFamilyProperties> families(count);
    vkGetPhysicalDeviceQueueFamilyProperties(candidate, &count, families.data());
    for (family = 0; family < count; family++) {
        VkBool32 canPresent;
        VK(vkGetPhysicalDeviceSurfaceSupportKHR(candidate, family, surface, &canPresent));
        // One queue that can draw and run compute shaders. Where one can draw, there is also one that can do both.
        const VkQueueFlags wanted = VK_QUEUE_GRAPHICS_BIT | VK_QUEUE_COMPUTE_BIT;
        if (canPresent && (families[family].queueFlags & wanted) == wanted) break;
    }
    if (family == count) return "cannot draw into this window";

    VK(vkGetPhysicalDeviceSurfaceFormatsKHR(candidate, surface, &count, nullptr));
    std::vector<VkSurfaceFormatKHR> formats(count);
    VK(vkGetPhysicalDeviceSurfaceFormatsKHR(candidate, surface, &count, formats.data()));
    auto found = std::find_if(formats.begin(), formats.end(), [](auto& f) { return f.format == VK_FORMAT_B8G8R8A8_SRGB || f.format == VK_FORMAT_R8G8B8A8_SRGB; });
    if (found == formats.end()) return "offers no color format this program knows";
    format = *found;
    return "";
}

// Lesson 2: picks a GPU, and creates the device and its queue. Also the command pool of Lesson 4.
inline std::string createDevice() {
    uint32_t count;
    VK(vkEnumeratePhysicalDevices(instance, &count, nullptr));
    std::vector<VkPhysicalDevice> candidates(count);
    if (count > 0) VK(vkEnumeratePhysicalDevices(instance, &count, candidates.data()));

    // A separate graphics card is usually the fastest, then the one inside the CPU, then anything else
    auto rank = [](VkPhysicalDeviceType type) { return type == VK_PHYSICAL_DEVICE_TYPE_DISCRETE_GPU ? 3 : type == VK_PHYSICAL_DEVICE_TYPE_INTEGRATED_GPU ? 2 : 1; };
    int best = 0;
    std::string name, problems;
    for (VkPhysicalDevice candidate : candidates) {
        VkPhysicalDeviceProperties properties;
        vkGetPhysicalDeviceProperties(candidate, &properties);
        uint32_t family;
        VkSurfaceFormatKHR format;
        std::string missing = whatIsMissing(candidate, family, format);
        if (!missing.empty()) problems += std::string("\n- ") + properties.deviceName + " " + missing;
        else if (rank(properties.deviceType) > best) {
            best = rank(properties.deviceType);
            gpu = candidate;
            queueFamily = family;
            surfaceFormat = format;
            name = properties.deviceName;
        }
    }
    if (best == 0) fail("No graphics card here can run this program. It needs Vulkan 1.3, so updating the driver may help." + (problems.empty() ? "\nVulkan found no graphics card at all." : problems));

    float priority = 1.0f;
    VkDeviceQueueCreateInfo queueInfo{VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO};
    queueInfo.queueFamilyIndex = queueFamily;
    queueInfo.queueCount = 1;
    queueInfo.pQueuePriorities = &priority;
    VkPhysicalDeviceVulkan13Features features{VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_VULKAN_1_3_FEATURES};
    features.dynamicRendering = VK_TRUE;
    features.synchronization2 = VK_TRUE;
    const char* extension = VK_KHR_SWAPCHAIN_EXTENSION_NAME;
    VkDeviceCreateInfo deviceInfo{VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO};
    deviceInfo.pNext = &features;
    deviceInfo.queueCreateInfoCount = 1;
    deviceInfo.pQueueCreateInfos = &queueInfo;
    deviceInfo.enabledExtensionCount = 1;
    deviceInfo.ppEnabledExtensionNames = &extension;
    VK(vkCreateDevice(gpu, &deviceInfo, nullptr, &device));
    vkGetDeviceQueue(device, queueFamily, 0, &queue);

    VkCommandPoolCreateInfo poolInfo{VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO};
    poolInfo.flags = VK_COMMAND_POOL_CREATE_RESET_COMMAND_BUFFER_BIT; // Its command buffers may be recorded again
    poolInfo.queueFamilyIndex = queueFamily;
    VK(vkCreateCommandPool(device, &poolInfo, nullptr, &pool));
    return name;
}

// Lesson 3: finds a kind of memory that fits, and allocates it
inline VkDeviceMemory allocate(VkMemoryRequirements needs, VkMemoryPropertyFlags wanted) {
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
    fail("This graphics card has no suitable kind of memory.");
}

// A buffer and its memory, created the same way as an image
inline Buffer createBuffer(VkDeviceSize size, VkBufferUsageFlags usage, VkMemoryPropertyFlags wanted) {
    VkBufferCreateInfo info{VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO};
    info.size = size;
    info.usage = usage;
    Buffer result;
    VK(vkCreateBuffer(device, &info, nullptr, &result.buffer));
    VkMemoryRequirements needs;
    vkGetBufferMemoryRequirements(device, result.buffer, &needs);
    result.memory = allocate(needs, wanted);
    VK(vkBindBufferMemory(device, result.buffer, result.memory, 0));
    return result;
}

// Lesson 9: copies data from the program into a buffer the CPU can write
inline void fill(const Buffer& to, VkDeviceSize offset, const void* data, VkDeviceSize size) {
    void* mapped;
    VK(vkMapMemory(device, to.memory, 0, VK_WHOLE_SIZE, 0, &mapped));
    std::memcpy(static_cast<char*>(mapped) + offset, data, size);
    vkUnmapMemory(device, to.memory);
}

// Lesson 3: an image, its memory and a view of it. `aspect` says whether it holds colors or depth.
inline GpuImage createImage(VkFormat format, VkImageUsageFlags usage, VkImageAspectFlags aspect,
                            uint32_t width, uint32_t height, uint32_t levels = 1) {
    VkImageCreateInfo info{VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO};
    info.imageType = VK_IMAGE_TYPE_2D;
    info.format = format;
    info.extent = {width, height, 1};
    info.mipLevels = levels;
    info.arrayLayers = 1;
    info.samples = VK_SAMPLE_COUNT_1_BIT;
    info.usage = usage;
    GpuImage result;
    result.width = width;
    result.height = height;
    result.levels = levels;
    VK(vkCreateImage(device, &info, nullptr, &result.image));
    VkMemoryRequirements needs;
    vkGetImageMemoryRequirements(device, result.image, &needs);
    result.memory = allocate(needs, VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT);
    VK(vkBindImageMemory(device, result.image, result.memory, 0));
    VkImageViewCreateInfo viewInfo{VK_STRUCTURE_TYPE_IMAGE_VIEW_CREATE_INFO};
    viewInfo.image = result.image;
    viewInfo.viewType = VK_IMAGE_VIEW_TYPE_2D;
    viewInfo.format = format;
    viewInfo.subresourceRange = {aspect, 0, levels, 0, 1};
    VK(vkCreateImageView(device, &viewInfo, nullptr, &result.view));
    return result;
}

inline VkShaderModule loadShader(const std::string& path) {
    std::ifstream file(path, std::ios::binary);
    std::vector<char> code((std::istreambuf_iterator<char>(file)), {});
    if (code.empty()) fail("Cannot read the shader " + path);
    VkShaderModuleCreateInfo info{VK_STRUCTURE_TYPE_SHADER_MODULE_CREATE_INFO};
    info.codeSize = code.size();
    info.pCode = reinterpret_cast<const uint32_t*>(code.data());
    VkShaderModule shader;
    VK(vkCreateShaderModule(device, &info, nullptr, &shader));
    return shader;
}

// Which vertex buffers there are, and where in them the vertex shader finds each of its inputs
struct VertexInput {
    std::vector<VkVertexInputBindingDescription> buffers;
    std::vector<VkVertexInputAttributeDescription> attributes;
};

// Lessons 9 and 17: buffer 0 holds the vertices of a mesh, buffer 1 one matrix for each instance
inline VertexInput describeVertexInput() {
    VertexInput input;
    input.buffers.push_back({0, sizeof(Vertex), VK_VERTEX_INPUT_RATE_VERTEX});
    input.attributes.push_back({0, 0, VK_FORMAT_R32G32B32_SFLOAT, offsetof(Vertex, position)});
    input.attributes.push_back({1, 0, VK_FORMAT_R32G32B32_SFLOAT, offsetof(Vertex, normal)});
    input.attributes.push_back({2, 0, VK_FORMAT_R32G32_SFLOAT, offsetof(Vertex, uv)});
    input.buffers.push_back({1, sizeof(glm::mat4), VK_VERTEX_INPUT_RATE_INSTANCE});
    for (uint32_t column = 0; column < 4; column++) {
        input.attributes.push_back({3 + column, 1, VK_FORMAT_R32G32B32A32_SFLOAT, uint32_t(column * sizeof(glm::vec4))});
    }
    return input;
}

// What differs between our graphics pipelines. Without changes, one draws solid objects: with a depth test, and without blending.
struct PipelineSettings {
    std::string shader = "shader"; // For shader.vertex.spv and shader.fragment.spv
    VertexInput input; // Empty when the vertex shader gets its data elsewhere
    bool forShadowMap = false;
    VkPipelineColorBlendAttachmentState colorTarget{};
    VkPipelineDepthStencilStateCreateInfo depth{VK_STRUCTURE_TYPE_PIPELINE_DEPTH_STENCIL_STATE_CREATE_INFO};
    PipelineSettings() {
        colorTarget.colorWriteMask = VK_COLOR_COMPONENT_R_BIT | VK_COLOR_COMPONENT_G_BIT | VK_COLOR_COMPONENT_B_BIT | VK_COLOR_COMPONENT_A_BIT;
        depth.depthTestEnable = VK_TRUE;
        depth.depthWriteEnable = VK_TRUE;
        depth.depthCompareOp = VK_COMPARE_OP_LESS;
    }
};

// Lessons 6, 7, 9 and 12: both shaders, and a pipeline that draws triangles with them.
// Lesson 23: the pipeline for the shadow map has the same vertex shader, but no fragment shader and no color. It only writes depth.
inline VkPipeline createPipeline(VkPipelineLayout layout, const PipelineSettings& settings) {
    const bool forShadowMap = settings.forShadowMap;
    const VertexInput& input = settings.input;
    VkShaderModule vertexShader = loadShader(settings.shader + ".vertex.spv"), fragmentShader = loadShader(settings.shader + ".fragment.spv");
    VkPipelineShaderStageCreateInfo stages[2] = {
        {VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO}, {VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO}};
    stages[0].stage = VK_SHADER_STAGE_VERTEX_BIT;
    stages[0].module = vertexShader;
    stages[0].pName = "main";
    stages[1].stage = VK_SHADER_STAGE_FRAGMENT_BIT;
    stages[1].module = fragmentShader;
    stages[1].pName = "main";

    VkPipelineVertexInputStateCreateInfo vertexInput{VK_STRUCTURE_TYPE_PIPELINE_VERTEX_INPUT_STATE_CREATE_INFO};
    vertexInput.vertexBindingDescriptionCount = uint32_t(input.buffers.size());
    vertexInput.pVertexBindingDescriptions = input.buffers.data();
    vertexInput.vertexAttributeDescriptionCount = uint32_t(input.attributes.size());
    vertexInput.pVertexAttributeDescriptions = input.attributes.data();
    VkPipelineInputAssemblyStateCreateInfo assembly{VK_STRUCTURE_TYPE_PIPELINE_INPUT_ASSEMBLY_STATE_CREATE_INFO};
    assembly.topology = VK_PRIMITIVE_TOPOLOGY_TRIANGLE_LIST;
    VkPipelineViewportStateCreateInfo viewportState{VK_STRUCTURE_TYPE_PIPELINE_VIEWPORT_STATE_CREATE_INFO};
    viewportState.viewportCount = 1;
    viewportState.scissorCount = 1;
    VkPipelineRasterizationStateCreateInfo raster{VK_STRUCTURE_TYPE_PIPELINE_RASTERIZATION_STATE_CREATE_INFO};
    raster.polygonMode = VK_POLYGON_MODE_FILL;
    raster.cullMode = VK_CULL_MODE_NONE;
    raster.lineWidth = 1.0f;
    raster.depthBiasEnable = forShadowMap; // vkCmdSetDepthBias sets how much
    VkPipelineMultisampleStateCreateInfo multisample{VK_STRUCTURE_TYPE_PIPELINE_MULTISAMPLE_STATE_CREATE_INFO};
    multisample.rasterizationSamples = VK_SAMPLE_COUNT_1_BIT;
    VkPipelineColorBlendStateCreateInfo blend{VK_STRUCTURE_TYPE_PIPELINE_COLOR_BLEND_STATE_CREATE_INFO};
    blend.attachmentCount = forShadowMap ? 0 : 1;
    blend.pAttachments = &settings.colorTarget;
    VkPipelineRenderingCreateInfo formats{VK_STRUCTURE_TYPE_PIPELINE_RENDERING_CREATE_INFO};
    formats.colorAttachmentCount = forShadowMap ? 0 : 1;
    formats.pColorAttachmentFormats = &surfaceFormat.format;
    formats.depthAttachmentFormat = DEPTH_FORMAT;
    // Set while drawing, because the size of the window can change. Only the shadow map has a depth bias.
    VkDynamicState dynamicStates[] = {VK_DYNAMIC_STATE_VIEWPORT, VK_DYNAMIC_STATE_SCISSOR, VK_DYNAMIC_STATE_DEPTH_BIAS};
    VkPipelineDynamicStateCreateInfo dynamic{VK_STRUCTURE_TYPE_PIPELINE_DYNAMIC_STATE_CREATE_INFO};
    dynamic.dynamicStateCount = forShadowMap ? 3 : 2;
    dynamic.pDynamicStates = dynamicStates;

    VkGraphicsPipelineCreateInfo info{VK_STRUCTURE_TYPE_GRAPHICS_PIPELINE_CREATE_INFO};
    info.pNext = &formats;
    info.stageCount = forShadowMap ? 1 : 2;
    info.pStages = stages;
    info.pVertexInputState = &vertexInput;
    info.pInputAssemblyState = &assembly;
    info.pViewportState = &viewportState;
    info.pRasterizationState = &raster;
    info.pMultisampleState = &multisample;
    info.pColorBlendState = &blend;
    info.pDepthStencilState = &settings.depth;
    info.pDynamicState = &dynamic;
    info.layout = layout;
    VkPipeline pipeline;
    VK(vkCreateGraphicsPipelines(device, VK_NULL_HANDLE, 1, &info, nullptr, &pipeline));
    vkDestroyShaderModule(device, vertexShader, nullptr); // The pipeline has its own copy
    vkDestroyShaderModule(device, fragmentShader, nullptr);
    return pipeline;
}

// Lesson 25: a pipeline that runs a compute shader
inline VkPipeline createComputePipeline(VkPipelineLayout layout, const std::string& shaderFile) {
    VkShaderModule shader = loadShader(shaderFile);
    VkComputePipelineCreateInfo info{VK_STRUCTURE_TYPE_COMPUTE_PIPELINE_CREATE_INFO};
    info.stage.sType = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO;
    info.stage.stage = VK_SHADER_STAGE_COMPUTE_BIT;
    info.stage.module = shader;
    info.stage.pName = "main";
    info.layout = layout;
    VkPipeline pipeline;
    VK(vkCreateComputePipelines(device, VK_NULL_HANDLE, 1, &info, nullptr, &pipeline));
    vkDestroyShaderModule(device, shader, nullptr);
    return pipeline;
}

// Lesson 18: yaw 0 looks along -z, and a positive yaw turns to the right. A positive pitch looks up. Both are in degrees.
struct Camera { glm::vec3 position; float yaw, pitch; };

inline glm::mat4 createView(const Camera& camera) {
    float yaw = glm::radians(camera.yaw), pitch = glm::radians(camera.pitch);
    glm::vec3 look(std::cos(pitch) * std::sin(yaw), std::sin(pitch), -std::cos(pitch) * std::cos(yaw));
    return glm::lookAt(camera.position, camera.position + look, glm::vec3(0, 1, 0));
}

// Lesson 11: perspective, with y pointing down as Vulkan wants it
inline glm::mat4 createProjection(float aspect) {
    glm::mat4 projection = glm::perspective(glm::radians(60.0f), aspect, 0.1f, 100.0f);
    projection[1][1] *= -1;
    return projection;
}

// Lesson 5: a barrier that also changes the layout of an image
inline void barrier(VkCommandBuffer cmd, VkImage image, VkImageLayout from, VkImageLayout to,
                    VkPipelineStageFlags2 srcStage, VkAccessFlags2 srcAccess,
                    VkPipelineStageFlags2 dstStage, VkAccessFlags2 dstAccess,
                    VkImageAspectFlags aspect = VK_IMAGE_ASPECT_COLOR_BIT, uint32_t level = 0) {
    VkImageMemoryBarrier2 info{VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER_2};
    info.srcStageMask = srcStage;
    info.srcAccessMask = srcAccess;
    info.dstStageMask = dstStage;
    info.dstAccessMask = dstAccess;
    info.oldLayout = from;
    info.newLayout = to;
    info.srcQueueFamilyIndex = info.dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
    info.image = image;
    info.subresourceRange = {aspect, level, 1, 0, 1};
    VkDependencyInfo dependency{VK_STRUCTURE_TYPE_DEPENDENCY_INFO};
    dependency.imageMemoryBarrierCount = 1;
    dependency.pImageMemoryBarriers = &info;
    vkCmdPipelineBarrier2(cmd, &dependency);
}

// Lesson 5: makes the commands in the stages `to` wait until the ones in the stages `from` have finished with any buffer
inline void memoryBarrier(VkCommandBuffer cmd, VkPipelineStageFlags2 from, VkAccessFlags2 written, VkPipelineStageFlags2 to, VkAccessFlags2 used) {
    VkMemoryBarrier2 info{VK_STRUCTURE_TYPE_MEMORY_BARRIER_2};
    info.srcStageMask = from;
    info.srcAccessMask = written;
    info.dstStageMask = to;
    info.dstAccessMask = used;
    VkDependencyInfo dependency{VK_STRUCTURE_TYPE_DEPENDENCY_INFO};
    dependency.memoryBarrierCount = 1;
    dependency.pMemoryBarriers = &info;
    vkCmdPipelineBarrier2(cmd, &dependency);
}

// Lesson 5: the same as `barrier` for one mip level of a texture. The layouts tell who uses it before and after.
inline void changeLayout(VkCommandBuffer cmd, const GpuImage& texture, uint32_t level, VkImageLayout from, VkImageLayout to) {
    struct Use { VkPipelineStageFlags2 stage; VkAccessFlags2 access; };
    auto useOf = [](VkImageLayout layout) -> Use {
        switch (layout) {
            case VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL: return {VK_PIPELINE_STAGE_2_ALL_TRANSFER_BIT, VK_ACCESS_2_TRANSFER_WRITE_BIT};
            case VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL: return {VK_PIPELINE_STAGE_2_ALL_TRANSFER_BIT, VK_ACCESS_2_TRANSFER_READ_BIT};
            case VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL: return {VK_PIPELINE_STAGE_2_FRAGMENT_SHADER_BIT, VK_ACCESS_2_SHADER_SAMPLED_READ_BIT};
            default: return {VK_PIPELINE_STAGE_2_NONE, VK_ACCESS_2_NONE};
        }
    };
    Use before = useOf(from), after = useOf(to);
    barrier(cmd, texture.image, from, to, before.stage, before.access, after.stage, after.access, VK_IMAGE_ASPECT_COLOR_BIT, level);
}

// Lesson 4: a command buffer that is ready to record
inline VkCommandBuffer beginCommands() {
    VkCommandBufferAllocateInfo info{VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO};
    info.commandPool = pool;
    info.level = VK_COMMAND_BUFFER_LEVEL_PRIMARY;
    info.commandBufferCount = 1;
    VkCommandBuffer cmd;
    VK(vkAllocateCommandBuffers(device, &info, &cmd));
    VkCommandBufferBeginInfo begin{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO};
    begin.flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT;
    VK(vkBeginCommandBuffer(cmd, &begin));
    return cmd;
}

// Lesson 4: submits the commands, and waits until the GPU has finished them
inline void submitAndWait(VkCommandBuffer cmd) {
    VK(vkEndCommandBuffer(cmd));
    VkFenceCreateInfo fenceInfo{VK_STRUCTURE_TYPE_FENCE_CREATE_INFO};
    VkFence fence;
    VK(vkCreateFence(device, &fenceInfo, nullptr, &fence));
    VkCommandBufferSubmitInfo cmdSubmit{VK_STRUCTURE_TYPE_COMMAND_BUFFER_SUBMIT_INFO};
    cmdSubmit.commandBuffer = cmd;
    VkSubmitInfo2 submit{VK_STRUCTURE_TYPE_SUBMIT_INFO_2};
    submit.commandBufferInfoCount = 1;
    submit.pCommandBufferInfos = &cmdSubmit;
    VK(vkQueueSubmit2(queue, 1, &submit, fence));
    VK(vkWaitForFences(device, 1, &fence, VK_TRUE, UINT64_MAX));
    vkDestroyFence(device, fence, nullptr);
}

inline void destroy(const Buffer& b) {
    vkDestroyBuffer(device, b.buffer, nullptr);
    vkFreeMemory(device, b.memory, nullptr);
}

// Lesson 10: a buffer in the GPU's memory, filled through a staging buffer
inline Buffer upload(VkBufferUsageFlags usage, const void* data, VkDeviceSize size) {
    Buffer staging = createBuffer(size, VK_BUFFER_USAGE_TRANSFER_SRC_BIT, CPU_CAN_WRITE);
    fill(staging, 0, data, size);
    Buffer result = createBuffer(size, usage | VK_BUFFER_USAGE_TRANSFER_DST_BIT, VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT);
    VkCommandBuffer cmd = beginCommands();
    VkBufferCopy region{0, 0, size};
    vkCmdCopyBuffer(cmd, staging.buffer, result.buffer, 1, &region);
    VkMemoryBarrier2 uploaded{VK_STRUCTURE_TYPE_MEMORY_BARRIER_2};
    uploaded.srcStageMask = VK_PIPELINE_STAGE_2_COPY_BIT;
    uploaded.srcAccessMask = VK_ACCESS_2_TRANSFER_WRITE_BIT;
    uploaded.dstStageMask = VK_PIPELINE_STAGE_2_VERTEX_INPUT_BIT | VK_PIPELINE_STAGE_2_COMPUTE_SHADER_BIT;
    uploaded.dstAccessMask = VK_ACCESS_2_VERTEX_ATTRIBUTE_READ_BIT | VK_ACCESS_2_INDEX_READ_BIT
                           | VK_ACCESS_2_SHADER_STORAGE_READ_BIT | VK_ACCESS_2_SHADER_STORAGE_WRITE_BIT;
    VkDependencyInfo dependency{VK_STRUCTURE_TYPE_DEPENDENCY_INFO};
    dependency.memoryBarrierCount = 1;
    dependency.pMemoryBarriers = &uploaded;
    vkCmdPipelineBarrier2(cmd, &dependency);
    submitAndWait(cmd);
    destroy(staging);
    return result;
}

// Lesson 9: the vertices and indices of one object
inline Mesh createMesh(const std::vector<Vertex>& vertices, const std::vector<uint16_t>& indices) {
    return {upload(VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, vertices.data(), vertices.size() * sizeof(Vertex)),
            upload(VK_BUFFER_USAGE_INDEX_BUFFER_BIT, indices.data(), indices.size() * sizeof(uint16_t)),
            uint32_t(indices.size())};
}

// Lesson 19: puts a model from a file into the GPU's memory
inline Mesh createModelMesh(const Model& model) {
    std::vector<Vertex> vertices;
    for (const ModelVertex& from : model.vertices) {
        vertices.push_back({{from.position[0], from.position[1], from.position[2]},
                            {from.normal[0], from.normal[1], from.normal[2]}, {from.uv[0], from.uv[1]}});
    }

    Mesh mesh{};
    mesh.vertices = upload(VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, vertices.data(), vertices.size() * sizeof(Vertex));
    mesh.indices = upload(VK_BUFFER_USAGE_INDEX_BUFFER_BIT, model.indices.data(), model.indices.size() * sizeof(uint32_t));
    mesh.indexCount = uint32_t(model.indices.size());
    mesh.indexType = VK_INDEX_TYPE_UINT32;
    return mesh;
}

// Lesson 17: draws `count` copies of a mesh at once. The first one uses matrix number `first` in the buffer `models`, and so on.
inline void drawInstances(VkCommandBuffer cmd, const Mesh& mesh, const Buffer& models, uint32_t first, uint32_t count) {
    VkBuffer buffers[] = {mesh.vertices.buffer, models.buffer};
    VkDeviceSize offsets[] = {0, 0};
    vkCmdBindVertexBuffers(cmd, 0, 2, buffers, offsets);
    vkCmdBindIndexBuffer(cmd, mesh.indices.buffer, 0, mesh.indexType);
    vkCmdDrawIndexed(cmd, mesh.indexCount, count, 0, 0, first);
}

// Lesson 14: fills every mip level from the one before it. Level 0 already holds the picture.
// Before: all levels are in VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL. After: all in VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL.
inline void createMipmaps(VkCommandBuffer cmd, const GpuImage& texture) {
    for (uint32_t level = 1; level < texture.levels; level++) {
        changeLayout(cmd, texture, level - 1, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL);
        VkImageBlit blit{};
        blit.srcSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, level - 1, 0, 1};
        blit.srcOffsets[1] = {int32_t(texture.width >> (level - 1)), int32_t(texture.height >> (level - 1)), 1};
        blit.dstSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, level, 0, 1};
        blit.dstOffsets[1] = {int32_t(texture.width >> level), int32_t(texture.height >> level), 1};
        vkCmdBlitImage(cmd, texture.image, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL,
                       texture.image, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, 1, &blit, VK_FILTER_LINEAR);
        changeLayout(cmd, texture, level - 1, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL);
    }
    changeLayout(cmd, texture, texture.levels - 1, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL);
}

// Lessons 10 and 14: a picture in the GPU's memory, with all its mip levels
inline GpuImage createTexture(const Image& file) {
    // 256, 128, 64, ... down to 1 pixel
    uint32_t levels = 1;
    while (std::max(file.width, file.height) >> levels) levels++;
    GpuImage texture = createImage(TEXTURE_FORMAT, VK_IMAGE_USAGE_TRANSFER_DST_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT | VK_IMAGE_USAGE_SAMPLED_BIT,
                                   VK_IMAGE_ASPECT_COLOR_BIT, file.width, file.height, levels);

    Buffer staging = createBuffer(file.pixels.size(), VK_BUFFER_USAGE_TRANSFER_SRC_BIT, CPU_CAN_WRITE);
    fill(staging, 0, file.pixels.data(), file.pixels.size());
    VkCommandBuffer cmd = beginCommands();
    for (uint32_t level = 0; level < levels; level++)
        changeLayout(cmd, texture, level, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL);
    VkBufferImageCopy copy{};
    copy.imageSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1};
    copy.imageExtent = {file.width, file.height, 1};
    vkCmdCopyBufferToImage(cmd, staging.buffer, texture.image, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, 1, &copy);
    createMipmaps(cmd, texture);
    submitAndWait(cmd);
    destroy(staging);
    return texture;
}

// Lesson 14: how the shader reads the texture
inline VkSampler createSampler() {
    VkSamplerCreateInfo info{VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO};
    info.addressModeU = info.addressModeV = VK_SAMPLER_ADDRESS_MODE_REPEAT;
    info.magFilter = info.minFilter = VK_FILTER_LINEAR;
    info.mipmapMode = VK_SAMPLER_MIPMAP_MODE_LINEAR;
    info.maxLod = VK_LOD_CLAMP_NONE;
    VkSampler sampler;
    VK(vkCreateSampler(device, &info, nullptr, &sampler));
    return sampler;
}

// Lesson 24: compares with the 4 nearest pixels of the shadow map, and blends the results. Outside of the map, nothing is in shadow.
inline VkSampler createShadowSampler() {
    VkSamplerCreateInfo info{VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO};
    info.addressModeU = info.addressModeV = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_BORDER;
    info.borderColor = VK_BORDER_COLOR_FLOAT_OPAQUE_WHITE;
    info.compareEnable = VK_TRUE;
    info.compareOp = VK_COMPARE_OP_LESS_OR_EQUAL;
    info.magFilter = info.minFilter = VK_FILTER_LINEAR;
    VkSampler sampler;
    VK(vkCreateSampler(device, &info, nullptr, &sampler));
    return sampler;
}

// Lesson 22: 32 bytes, as in the shader
struct Light { alignas(16) glm::vec3 position; alignas(16) glm::vec3 color; };

// What the shaders need to know about the whole picture
struct Scene {
    glm::mat4 viewProjection;
    glm::mat4 lampMatrix; // The same for a camera that hangs where the main lamp is
    glm::vec3 eye; // Where the camera is
    Light lights[3];
};

// How much light the surfaces of an object reflect like a mirror, and how small the bright spot is
struct Material { float strength, shininess; };
struct Descriptors { VkDescriptorSetLayout setLayout; VkDescriptorPool pool; VkDescriptorSet set; };

// One thing that shaders read or write, and the shader stages that do so
struct Resource { VkDescriptorType type; VkShaderStageFlags stages; VkDescriptorBufferInfo buffer; VkDescriptorImageInfo image; };

inline Resource uniformBuffer(const Buffer& buffer, VkShaderStageFlags stages) {
    return {VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, stages, {buffer.buffer, 0, VK_WHOLE_SIZE}, {}};
}
inline Resource storageBuffer(const Buffer& buffer, VkShaderStageFlags stages) {
    return {VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, stages, {buffer.buffer, 0, VK_WHOLE_SIZE}, {}};
}
inline Resource texture(const GpuImage& image, VkSampler sampler, VkImageLayout layout = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL) {
    return {VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, VK_SHADER_STAGE_FRAGMENT_BIT, {}, {sampler, image.view, layout}};
}

// Lessons 13 and 14: a descriptor set. The first resource gets binding 0, the next one binding 1, and so on.
inline Descriptors createDescriptors(const std::vector<Resource>& resources) {
    Descriptors result;
    std::vector<VkDescriptorSetLayoutBinding> bindings;
    std::vector<VkDescriptorPoolSize> sizes;
    for (const Resource& resource : resources) {
        bindings.push_back({uint32_t(bindings.size()), resource.type, 1, resource.stages, nullptr});
        sizes.push_back({resource.type, 1});
    }
    VkDescriptorSetLayoutCreateInfo layoutInfo{VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO};
    layoutInfo.bindingCount = uint32_t(bindings.size());
    layoutInfo.pBindings = bindings.data();
    VK(vkCreateDescriptorSetLayout(device, &layoutInfo, nullptr, &result.setLayout));
    VkDescriptorPoolCreateInfo poolInfo{VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO};
    poolInfo.maxSets = 1;
    poolInfo.poolSizeCount = uint32_t(sizes.size());
    poolInfo.pPoolSizes = sizes.data();
    VK(vkCreateDescriptorPool(device, &poolInfo, nullptr, &result.pool));
    VkDescriptorSetAllocateInfo setInfo{VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO};
    setInfo.descriptorPool = result.pool;
    setInfo.descriptorSetCount = 1;
    setInfo.pSetLayouts = &result.setLayout;
    VK(vkAllocateDescriptorSets(device, &setInfo, &result.set));

    for (uint32_t binding = 0; binding < resources.size(); binding++) {
        VkWriteDescriptorSet write{VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET};
        write.dstSet = result.set;
        write.dstBinding = binding;
        write.descriptorCount = 1;
        write.descriptorType = resources[binding].type;
        write.pBufferInfo = &resources[binding].buffer;
        write.pImageInfo = &resources[binding].image;
        vkUpdateDescriptorSets(device, 1, &write, 0, nullptr);
    }
    return result;
}

// Lessons 11 and 13: a pipeline layout with one descriptor set, and `size` bytes of push constants for these shader stages
inline VkPipelineLayout createLayout(VkDescriptorSetLayout setLayout, VkShaderStageFlags stages, uint32_t size) {
    VkPushConstantRange constants{stages, 0, size};
    VkPipelineLayoutCreateInfo info{VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO};
    info.setLayoutCount = 1;
    info.pSetLayouts = &setLayout;
    info.pushConstantRangeCount = 1;
    info.pPushConstantRanges = &constants;
    VkPipelineLayout layout;
    VK(vkCreatePipelineLayout(device, &info, nullptr, &layout));
    return layout;
}

static const VkPipelineStageFlags2 DEPTH_TESTS = VK_PIPELINE_STAGE_2_EARLY_FRAGMENT_TESTS_BIT | VK_PIPELINE_STAGE_2_LATE_FRAGMENT_TESTS_BIT;

// The whole image of this size, for the pipelines that leave it open
inline void drawEverywhere(VkCommandBuffer cmd, uint32_t width, uint32_t height) {
    VkViewport viewport{0, 0, float(width), float(height), 0, 1};
    VkRect2D scissor{{0, 0}, {width, height}};
    vkCmdSetViewport(cmd, 0, 1, &viewport);
    vkCmdSetScissor(cmd, 0, 1, &scissor);
}

// Lessons 4, 5 and 12: makes both images ready, clears them, and starts rendering into them
inline void beginRendering(VkCommandBuffer cmd, const GpuImage& color, const GpuImage& depth) {
    barrier(cmd, depth.image, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_DEPTH_ATTACHMENT_OPTIMAL,
            VK_PIPELINE_STAGE_2_NONE, VK_ACCESS_2_NONE,
            DEPTH_TESTS, VK_ACCESS_2_DEPTH_STENCIL_ATTACHMENT_READ_BIT | VK_ACCESS_2_DEPTH_STENCIL_ATTACHMENT_WRITE_BIT,
            VK_IMAGE_ASPECT_DEPTH_BIT);
    // The semaphore makes this stage wait for the image, so the change of layout has to come after the same stage
    barrier(cmd, color.image, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL,
            VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT, VK_ACCESS_2_NONE,
            VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT, VK_ACCESS_2_COLOR_ATTACHMENT_WRITE_BIT);
    VkRenderingAttachmentInfo attachment{VK_STRUCTURE_TYPE_RENDERING_ATTACHMENT_INFO};
    attachment.imageView = color.view;
    attachment.imageLayout = VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL;
    attachment.loadOp = VK_ATTACHMENT_LOAD_OP_CLEAR;
    attachment.clearValue.color = {{0.004f, 0.004f, 0.007f, 1.0f}};
    attachment.storeOp = VK_ATTACHMENT_STORE_OP_STORE;
    VkRenderingAttachmentInfo depthAttachment{VK_STRUCTURE_TYPE_RENDERING_ATTACHMENT_INFO};
    depthAttachment.imageView = depth.view;
    depthAttachment.imageLayout = VK_IMAGE_LAYOUT_DEPTH_ATTACHMENT_OPTIMAL;
    depthAttachment.loadOp = VK_ATTACHMENT_LOAD_OP_CLEAR;
    depthAttachment.storeOp = VK_ATTACHMENT_STORE_OP_STORE; // The smoke reads it
    depthAttachment.clearValue.depthStencil.depth = 1.0f;
    VkRenderingInfo rendering{VK_STRUCTURE_TYPE_RENDERING_INFO};
    rendering.renderArea = {{0, 0}, {color.width, color.height}};
    rendering.layerCount = 1;
    rendering.colorAttachmentCount = 1;
    rendering.pColorAttachments = &attachment;
    rendering.pDepthAttachment = &depthAttachment;
    vkCmdBeginRendering(cmd, &rendering);
    drawEverywhere(cmd, color.width, color.height);
}

// Lesson 29: shaders may read the depth from now on, and the depth test still works. Continues to draw into the same
// picture: nothing is cleared, and nothing writes depth.
inline void continueRendering(VkCommandBuffer cmd, const GpuImage& color, const GpuImage& depth) {
    vkCmdEndRendering(cmd);
    barrier(cmd, depth.image, VK_IMAGE_LAYOUT_DEPTH_ATTACHMENT_OPTIMAL, VK_IMAGE_LAYOUT_DEPTH_READ_ONLY_OPTIMAL,
            DEPTH_TESTS, VK_ACCESS_2_DEPTH_STENCIL_ATTACHMENT_WRITE_BIT,
            DEPTH_TESTS | VK_PIPELINE_STAGE_2_FRAGMENT_SHADER_BIT,
            VK_ACCESS_2_DEPTH_STENCIL_ATTACHMENT_READ_BIT | VK_ACCESS_2_SHADER_SAMPLED_READ_BIT,
            VK_IMAGE_ASPECT_DEPTH_BIT);
    barrier(cmd, color.image, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL,
            VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT, VK_ACCESS_2_COLOR_ATTACHMENT_WRITE_BIT,
            VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT, VK_ACCESS_2_COLOR_ATTACHMENT_READ_BIT | VK_ACCESS_2_COLOR_ATTACHMENT_WRITE_BIT);
    VkRenderingAttachmentInfo colorAttachment{VK_STRUCTURE_TYPE_RENDERING_ATTACHMENT_INFO};
    colorAttachment.imageView = color.view;
    colorAttachment.imageLayout = VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL;
    colorAttachment.loadOp = VK_ATTACHMENT_LOAD_OP_LOAD;
    colorAttachment.storeOp = VK_ATTACHMENT_STORE_OP_STORE;
    VkRenderingAttachmentInfo depthAttachment{VK_STRUCTURE_TYPE_RENDERING_ATTACHMENT_INFO};
    depthAttachment.imageView = depth.view;
    depthAttachment.imageLayout = VK_IMAGE_LAYOUT_DEPTH_READ_ONLY_OPTIMAL;
    depthAttachment.loadOp = VK_ATTACHMENT_LOAD_OP_LOAD;
    depthAttachment.storeOp = VK_ATTACHMENT_STORE_OP_NONE;
    VkRenderingInfo rendering{VK_STRUCTURE_TYPE_RENDERING_INFO};
    rendering.renderArea = {{0, 0}, {color.width, color.height}};
    rendering.layerCount = 1;
    rendering.colorAttachmentCount = 1;
    rendering.pColorAttachments = &colorAttachment;
    rendering.pDepthAttachment = &depthAttachment;
    vkCmdBeginRendering(cmd, &rendering);
    drawEverywhere(cmd, color.width, color.height);
}

// Copies of one mesh, which are all made of the same material
struct Objects { Mesh mesh; uint32_t firstMatrix, count; Descriptors surface; Material material; };

// Lessons 23 and 24: draws the scene from the lamp into `shadowMap`, and then lets the fragment shader read it.
inline void drawShadowMap(VkCommandBuffer cmd, const GpuImage& shadowMap, VkPipeline pipeline, VkPipelineLayout layout,
                          const Descriptors& fromLamp, const std::vector<Objects>& scene, const Buffer& matrices) {
    barrier(cmd, shadowMap.image, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_DEPTH_ATTACHMENT_OPTIMAL,
            VK_PIPELINE_STAGE_2_NONE, VK_ACCESS_2_NONE,
            DEPTH_TESTS, VK_ACCESS_2_DEPTH_STENCIL_ATTACHMENT_READ_BIT | VK_ACCESS_2_DEPTH_STENCIL_ATTACHMENT_WRITE_BIT,
            VK_IMAGE_ASPECT_DEPTH_BIT);
    vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &fromLamp.set, 0, nullptr);
    VkRenderingAttachmentInfo depth{VK_STRUCTURE_TYPE_RENDERING_ATTACHMENT_INFO};
    depth.imageView = shadowMap.view;
    depth.imageLayout = VK_IMAGE_LAYOUT_DEPTH_ATTACHMENT_OPTIMAL;
    depth.loadOp = VK_ATTACHMENT_LOAD_OP_CLEAR;
    depth.storeOp = VK_ATTACHMENT_STORE_OP_STORE;
    depth.clearValue.depthStencil.depth = 1.0f;
    VkRenderingInfo rendering{VK_STRUCTURE_TYPE_RENDERING_INFO};
    rendering.renderArea = {{0, 0}, {SHADOW_SIZE, SHADOW_SIZE}};
    rendering.layerCount = 1;
    rendering.pDepthAttachment = &depth;
    vkCmdBeginRendering(cmd, &rendering);
    drawEverywhere(cmd, SHADOW_SIZE, SHADOW_SIZE);
    vkCmdSetDepthBias(cmd, 2.0f, 0.0f, 3.0f); // Pushes the surfaces a little away from the lamp, against stripes
    for (const Objects& object : scene) drawInstances(cmd, object.mesh, matrices, object.firstMatrix, object.count);
    vkCmdEndRendering(cmd);

    barrier(cmd, shadowMap.image, VK_IMAGE_LAYOUT_DEPTH_ATTACHMENT_OPTIMAL, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL,
            DEPTH_TESTS, VK_ACCESS_2_DEPTH_STENCIL_ATTACHMENT_WRITE_BIT,
            VK_PIPELINE_STAGE_2_FRAGMENT_SHADER_BIT, VK_ACCESS_2_SHADER_SAMPLED_READ_BIT,
            VK_IMAGE_ASPECT_DEPTH_BIT);
}

inline void destroy(const Mesh& m) {
    destroy(m.vertices);
    destroy(m.indices);
}

inline void destroy(const GpuImage& i) {
    vkDestroyImageView(device, i.view, nullptr);
    vkDestroyImage(device, i.image, nullptr);
    vkFreeMemory(device, i.memory, nullptr);
}

inline void destroy(const Descriptors& d) {
    vkDestroyDescriptorPool(device, d.pool, nullptr); // Also frees its set
    vkDestroyDescriptorSetLayout(device, d.setLayout, nullptr);
}

inline VkSemaphore createSemaphore() {
    VkSemaphoreCreateInfo info{VK_STRUCTURE_TYPE_SEMAPHORE_CREATE_INFO};
    VkSemaphore semaphore;
    VK(vkCreateSemaphore(device, &info, nullptr, &semaphore));
    return semaphore;
}

// Measures how long the GPU works on one frame. It writes down the time at the start and at the end.
struct Stopwatch { VkQueryPool times = VK_NULL_HANDLE; double millisecondsPerTick = 0; uint64_t mask = 0; };

// Not every GPU has such a clock. Then the stopwatch stays empty, and does nothing.
inline Stopwatch createStopwatch() {
    uint32_t count;
    vkGetPhysicalDeviceQueueFamilyProperties(gpu, &count, nullptr);
    std::vector<VkQueueFamilyProperties> families(count);
    vkGetPhysicalDeviceQueueFamilyProperties(gpu, &count, families.data());
    const uint32_t bits = families[queueFamily].timestampValidBits;
    Stopwatch result;
    if (bits == 0) return result;
    VkPhysicalDeviceProperties properties;
    vkGetPhysicalDeviceProperties(gpu, &properties);
    result.millisecondsPerTick = properties.limits.timestampPeriod / 1e6; // The period is in nanoseconds
    result.mask = bits == 64 ? UINT64_MAX : (uint64_t(1) << bits) - 1;
    VkQueryPoolCreateInfo info{VK_STRUCTURE_TYPE_QUERY_POOL_CREATE_INFO};
    info.queryType = VK_QUERY_TYPE_TIMESTAMP;
    info.queryCount = 2;
    VK(vkCreateQueryPool(device, &info, nullptr, &result.times));
    return result;
}

inline void start(VkCommandBuffer cmd, const Stopwatch& s) {
    if (!s.times) return;
    vkCmdResetQueryPool(cmd, s.times, 0, 2);
    vkCmdWriteTimestamp2(cmd, VK_PIPELINE_STAGE_2_ALL_COMMANDS_BIT, s.times, 0); // When everything before has finished
}

inline void stop(VkCommandBuffer cmd, const Stopwatch& s) {
    if (s.times) vkCmdWriteTimestamp2(cmd, VK_PIPELINE_STAGE_2_ALL_COMMANDS_BIT, s.times, 1);
}

// Only after the GPU has finished the frame
inline double milliseconds(const Stopwatch& s) {
    uint64_t ticks[2];
    VK(vkGetQueryPoolResults(device, s.times, 0, 2, sizeof(ticks), ticks, sizeof(ticks[0]), VK_QUERY_RESULT_64_BIT));
    return double((ticks[1] - ticks[0]) & s.mask) * s.millisecondsPerTick;
}

// Lesson 16: the images that go to the screen. Each one has its own semaphore for presenting it.
struct Swapchain {
    VkSwapchainKHR handle = VK_NULL_HANDLE;
    std::vector<GpuImage> images;
    std::vector<VkSemaphore> renderFinished;
};

inline void destroy(const Swapchain& s) {
    for (VkSemaphore semaphore : s.renderFinished) vkDestroySemaphore(device, semaphore, nullptr);
    for (const GpuImage& image : s.images) vkDestroyImageView(device, image.view, nullptr);
    vkDestroySwapchainKHR(device, s.handle, nullptr); // Also destroys its images
}

// A swapchain of the window's size. It takes over from `old`, which may still be showing its last image.
inline Swapchain createSwapchain(int windowWidth, int windowHeight, VkSwapchainKHR old) {
    VkSurfaceCapabilitiesKHR can;
    VK(vkGetPhysicalDeviceSurfaceCapabilitiesKHR(gpu, surface, &can));
    VkExtent2D size = can.currentExtent;
    if (size.width == UINT32_MAX) // The surface leaves the size to us
        size = {std::clamp(uint32_t(windowWidth), can.minImageExtent.width, can.maxImageExtent.width),
                std::clamp(uint32_t(windowHeight), can.minImageExtent.height, can.maxImageExtent.height)};
    Swapchain result;
    if (size.width == 0 || size.height == 0) return result; // The window has just been minimized

    VkSwapchainCreateInfoKHR info{VK_STRUCTURE_TYPE_SWAPCHAIN_CREATE_INFO_KHR};
    info.surface = surface;
    info.minImageCount = can.minImageCount + 1; // One more, so that there is usually a free one
    if (can.maxImageCount) info.minImageCount = std::min(info.minImageCount, can.maxImageCount);
    info.imageFormat = surfaceFormat.format;
    info.imageColorSpace = surfaceFormat.colorSpace;
    info.imageExtent = size;
    info.imageArrayLayers = 1;
    info.imageUsage = VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT;
    info.preTransform = can.currentTransform;
    info.compositeAlpha = VK_COMPOSITE_ALPHA_OPAQUE_BIT_KHR;
    info.presentMode = VK_PRESENT_MODE_FIFO_KHR; // Every GPU has this one
    info.clipped = VK_TRUE;
    info.oldSwapchain = old;
    VkResult created = vkCreateSwapchainKHR(device, &info, nullptr, &result.handle);
    if (created == VK_ERROR_OUT_OF_DATE_KHR) { // The size changed again in the meantime
        result.handle = VK_NULL_HANDLE;
        return result;
    }
    VK(created);

    uint32_t count;
    VK(vkGetSwapchainImagesKHR(device, result.handle, &count, nullptr));
    std::vector<VkImage> images(count);
    VK(vkGetSwapchainImagesKHR(device, result.handle, &count, images.data()));
    for (VkImage image : images) {
        VkImageViewCreateInfo viewInfo{VK_STRUCTURE_TYPE_IMAGE_VIEW_CREATE_INFO};
        viewInfo.image = image;
        viewInfo.viewType = VK_IMAGE_VIEW_TYPE_2D;
        viewInfo.format = surfaceFormat.format;
        viewInfo.subresourceRange = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1};
        VkImageView view;
        VK(vkCreateImageView(device, &viewInfo, nullptr, &view));
        result.images.push_back({image, VK_NULL_HANDLE, view, size.width, size.height, 1}); // Its memory belongs to the swapchain
        result.renderFinished.push_back(createSemaphore());
    }
    return result;
}

inline void destroyDevice() {
    vkDestroyCommandPool(device, pool, nullptr);
    vkDestroyDevice(device, nullptr);
    vkDestroySurfaceKHR(instance, surface, nullptr);
    vkDestroyInstance(instance, nullptr);
}
