// What you wrote in Lessons 2 to 27, as functions. You can read this file, but not change it.
#pragma once
#define GLM_FORCE_DEPTH_ZERO_TO_ONE
#include <vulkan/vulkan.h>
#include <glm/glm.hpp>
#include <glm/gtc/matrix_transform.hpp>
#include <load_image.h>
#include <load_model.h>
#include <algorithm>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <iterator>
#include <random>
#include <vector>

#define VK(call) do { VkResult r = (call); if (r != VK_SUCCESS) { \
    std::fprintf(stderr, "%s:%d: %s -> VkResult %d\n", __FILE__, __LINE__, #call, r); std::exit(1); } } while (0)

static const uint32_t W = 320, H = 320, SHADOW_SIZE = 1024;
// Lesson 20: textures and the finished picture hold sRGB colors, and the shaders calculate with linear ones
static const VkFormat FORMAT = VK_FORMAT_R8G8B8A8_SRGB, DEPTH_FORMAT = VK_FORMAT_D32_SFLOAT;
static const VkMemoryPropertyFlags CPU_CAN_WRITE = VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT;

static VkInstance instance;
static VkPhysicalDevice gpu;
static VkDevice device;
static VkQueue queue;
static VkCommandPool pool;

// The normal points away from the surface, and its length is 1.
struct Vertex { float position[3]; float normal[3]; float uv[2]; };

struct Buffer { VkBuffer buffer; VkDeviceMemory memory; };
// `Image` is a picture read from a file, from load_image.h. This one is in the GPU's memory.
struct GpuImage { VkImage image; VkDeviceMemory memory; VkImageView view; uint32_t width, height, levels; };
struct Mesh { Buffer vertices, indices; uint32_t indexCount; VkIndexType indexType = VK_INDEX_TYPE_UINT16; };

// Lesson 2: instance, physical device, device and queue. Also the command pool of Lesson 4.
inline void createDevice() {
    VkApplicationInfo app{VK_STRUCTURE_TYPE_APPLICATION_INFO};
    app.apiVersion = VK_API_VERSION_1_4;
    VkInstanceCreateInfo instanceInfo{VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO};
    instanceInfo.pApplicationInfo = &app;
    VK(vkCreateInstance(&instanceInfo, nullptr, &instance));

    uint32_t count = 1;
    VkResult found = vkEnumeratePhysicalDevices(instance, &count, &gpu);
    if (count == 0 || found < 0) { std::fprintf(stderr, "no Vulkan device\n"); std::exit(1); }

    uint32_t familyCount = 0;
    vkGetPhysicalDeviceQueueFamilyProperties(gpu, &familyCount, nullptr);
    std::vector<VkQueueFamilyProperties> families(familyCount);
    vkGetPhysicalDeviceQueueFamilyProperties(gpu, &familyCount, families.data());
    uint32_t family = 0;
    const VkQueueFlags wanted = VK_QUEUE_GRAPHICS_BIT | VK_QUEUE_COMPUTE_BIT; // One queue that can draw and run compute shaders
    while ((families[family].queueFlags & wanted) != wanted) family++;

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
    vkGetDeviceQueue(device, family, 0, &queue);

    VkCommandPoolCreateInfo poolInfo{VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO};
    poolInfo.flags = VK_COMMAND_POOL_CREATE_RESET_COMMAND_BUFFER_BIT; // Its command buffers may be recorded again
    poolInfo.queueFamilyIndex = family;
    VK(vkCreateCommandPool(device, &poolInfo, nullptr, &pool));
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
    std::fprintf(stderr, "no suitable memory type\n");
    std::exit(1);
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
                            uint32_t width = W, uint32_t height = H, uint32_t levels = 1) {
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

// Lesson 6: a compiled shader file
inline VkShaderModule loadShader(const char* name) {
    std::ifstream file(name, std::ios::binary);
    std::vector<char> code((std::istreambuf_iterator<char>(file)), {});
    VkShaderModuleCreateInfo info{VK_STRUCTURE_TYPE_SHADER_MODULE_CREATE_INFO};
    info.codeSize = code.size();
    info.pCode = reinterpret_cast<const uint32_t*>(code.data());
    VkShaderModule shader;
    VK(vkCreateShaderModule(device, &info, nullptr, &shader));
    return shader;
}

// What differs between our graphics pipelines. Without changes, one draws solid objects: with a depth test, and without blending.
struct PipelineSettings {
    const char* shader = "shader.spv";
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

// Lessons 7, 9 and 12: a pipeline that draws triangles.
// Lesson 23: the one for the shadow map has no fragment shader and no color. It only writes depth.
inline VkPipeline createPipeline(VkPipelineLayout layout, const PipelineSettings& settings) {
    const bool forShadowMap = settings.forShadowMap;
    const VertexInput& input = settings.input;
    VkShaderModule shader = loadShader(settings.shader);
    VkPipelineShaderStageCreateInfo stages[2] = {
        {VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO}, {VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO}};
    stages[0].stage = VK_SHADER_STAGE_VERTEX_BIT;
    stages[0].module = shader;
    stages[0].pName = "vertexMain";
    stages[1].stage = VK_SHADER_STAGE_FRAGMENT_BIT;
    stages[1].module = shader;
    stages[1].pName = "fragmentMain";

    VkPipelineVertexInputStateCreateInfo vertexInput{VK_STRUCTURE_TYPE_PIPELINE_VERTEX_INPUT_STATE_CREATE_INFO};
    vertexInput.vertexBindingDescriptionCount = uint32_t(input.buffers.size());
    vertexInput.pVertexBindingDescriptions = input.buffers.data();
    vertexInput.vertexAttributeDescriptionCount = uint32_t(input.attributes.size());
    vertexInput.pVertexAttributeDescriptions = input.attributes.data();
    VkPipelineInputAssemblyStateCreateInfo assembly{VK_STRUCTURE_TYPE_PIPELINE_INPUT_ASSEMBLY_STATE_CREATE_INFO};
    assembly.topology = VK_PRIMITIVE_TOPOLOGY_TRIANGLE_LIST;
    VkExtent2D size = forShadowMap ? VkExtent2D{SHADOW_SIZE, SHADOW_SIZE} : VkExtent2D{W, H};
    VkViewport viewport{0, 0, float(size.width), float(size.height), 0, 1};
    VkRect2D scissor{{0, 0}, size};
    VkPipelineViewportStateCreateInfo viewportState{VK_STRUCTURE_TYPE_PIPELINE_VIEWPORT_STATE_CREATE_INFO};
    viewportState.viewportCount = 1;
    viewportState.pViewports = &viewport;
    viewportState.scissorCount = 1;
    viewportState.pScissors = &scissor;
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
    formats.pColorAttachmentFormats = &FORMAT;
    formats.depthAttachmentFormat = DEPTH_FORMAT;
    VkDynamicState depthBias = VK_DYNAMIC_STATE_DEPTH_BIAS;
    VkPipelineDynamicStateCreateInfo dynamic{VK_STRUCTURE_TYPE_PIPELINE_DYNAMIC_STATE_CREATE_INFO};
    dynamic.dynamicStateCount = forShadowMap ? 1 : 0;
    dynamic.pDynamicStates = &depthBias;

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
    vkDestroyShaderModule(device, shader, nullptr); // The pipeline has its own copy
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
inline glm::mat4 createProjection() {
    glm::mat4 projection = glm::perspective(glm::radians(60.0f), float(W) / H, 0.1f, 100.0f);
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

// Lesson 5: the same for one mip level of a texture. The layouts tell who uses it before and after.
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

// Lesson 25: a pipeline that runs `computeMain`
inline VkPipeline createComputePipeline(VkPipelineLayout layout, const char* shaderFile) {
    VkShaderModule shader = loadShader(shaderFile);
    VkComputePipelineCreateInfo info{VK_STRUCTURE_TYPE_COMPUTE_PIPELINE_CREATE_INFO};
    info.stage.sType = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO;
    info.stage.stage = VK_SHADER_STAGE_COMPUTE_BIT;
    info.stage.module = shader;
    info.stage.pName = "computeMain";
    info.layout = layout;
    VkPipeline pipeline;
    VK(vkCreateComputePipelines(device, VK_NULL_HANDLE, 1, &info, nullptr, &pipeline));
    vkDestroyShaderModule(device, shader, nullptr);
    return pipeline;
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
    GpuImage texture = createImage(FORMAT, VK_IMAGE_USAGE_TRANSFER_DST_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT | VK_IMAGE_USAGE_SAMPLED_BIT,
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

// Lessons 4, 5 and 12: makes both images ready, clears them, and starts rendering into them
inline void beginRendering(VkCommandBuffer cmd, const GpuImage& color, const GpuImage& depth) {
    barrier(cmd, depth.image, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_DEPTH_ATTACHMENT_OPTIMAL,
            VK_PIPELINE_STAGE_2_NONE, VK_ACCESS_2_NONE,
            DEPTH_TESTS, VK_ACCESS_2_DEPTH_STENCIL_ATTACHMENT_READ_BIT | VK_ACCESS_2_DEPTH_STENCIL_ATTACHMENT_WRITE_BIT,
            VK_IMAGE_ASPECT_DEPTH_BIT);
    barrier(cmd, color.image, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL,
            VK_PIPELINE_STAGE_2_NONE, VK_ACCESS_2_NONE,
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
    depthAttachment.storeOp = VK_ATTACHMENT_STORE_OP_STORE;
    depthAttachment.clearValue.depthStencil.depth = 1.0f;
    VkRenderingInfo rendering{VK_STRUCTURE_TYPE_RENDERING_INFO};
    rendering.renderArea = {{0, 0}, {W, H}};
    rendering.layerCount = 1;
    rendering.colorAttachmentCount = 1;
    rendering.pColorAttachments = &attachment;
    rendering.pDepthAttachment = &depthAttachment;
    vkCmdBeginRendering(cmd, &rendering);
}

// Copies of one mesh, which are all made of the same material
struct Objects { Mesh mesh; uint32_t firstMatrix, count; Descriptors surface; Material material; };

// Lesson 23: draws the scene from the lamp into `shadowMap`, and then lets the fragment shader read it.
// Before you call it, set the depth bias.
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
    for (const Objects& object : scene) drawInstances(cmd, object.mesh, matrices, object.firstMatrix, object.count);
    vkCmdEndRendering(cmd);

    barrier(cmd, shadowMap.image, VK_IMAGE_LAYOUT_DEPTH_ATTACHMENT_OPTIMAL, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL,
            DEPTH_TESTS, VK_ACCESS_2_DEPTH_STENCIL_ATTACHMENT_WRITE_BIT,
            VK_PIPELINE_STAGE_2_FRAGMENT_SHADER_BIT, VK_ACCESS_2_SHADER_SAMPLED_READ_BIT,
            VK_IMAGE_ASPECT_DEPTH_BIT);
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

// Lessons 3 and 5: copies the finished image into a buffer the CPU can read
inline void copyToBuffer(VkCommandBuffer cmd, const GpuImage& color, const Buffer& to) {
    barrier(cmd, color.image, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL,
            VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT, VK_ACCESS_2_COLOR_ATTACHMENT_WRITE_BIT,
            VK_PIPELINE_STAGE_2_COPY_BIT, VK_ACCESS_2_TRANSFER_READ_BIT);
    VkBufferImageCopy copy{};
    copy.imageSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1};
    copy.imageExtent = {W, H, 1};
    vkCmdCopyImageToBuffer(cmd, color.image, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, to.buffer, 1, &copy);
    VkMemoryBarrier2 toHost{VK_STRUCTURE_TYPE_MEMORY_BARRIER_2};
    toHost.srcStageMask = VK_PIPELINE_STAGE_2_COPY_BIT;
    toHost.srcAccessMask = VK_ACCESS_2_TRANSFER_WRITE_BIT;
    toHost.dstStageMask = VK_PIPELINE_STAGE_2_HOST_BIT;
    toHost.dstAccessMask = VK_ACCESS_2_HOST_READ_BIT;
    VkDependencyInfo dependency{VK_STRUCTURE_TYPE_DEPENDENCY_INFO};
    dependency.memoryBarrierCount = 1;
    dependency.pMemoryBarriers = &toHost;
    vkCmdPipelineBarrier2(cmd, &dependency);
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

inline void destroyDevice() {
    vkDestroyCommandPool(device, pool, nullptr);
    vkDestroyDevice(device, nullptr);
    vkDestroyInstance(instance, nullptr);
}
