// What you wrote in Lessons 2 to 25, as functions. You can read this file, but not change it.
#pragma once
#include <vulkan/vulkan.h>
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

static const uint32_t W = 320, H = 320, FRAME_COUNT = 30, FRAMES_IN_FLIGHT = 2;
static const VkFormat FORMAT = VK_FORMAT_R8G8B8A8_SRGB;
static const VkMemoryPropertyFlags CPU_CAN_WRITE = VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT;

static VkInstance instance;
static VkPhysicalDevice gpu;
static VkDevice device;
static VkQueue queue;
static VkCommandPool pool;

struct Buffer { VkBuffer buffer; VkDeviceMemory memory; };
struct GpuImage { VkImage image; VkDeviceMemory memory; VkImageView view; uint32_t width, height, levels; };
struct Descriptors { VkDescriptorSetLayout setLayout; VkDescriptorPool pool; VkDescriptorSet set; };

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

// Lesson 13: a pipeline layout with one descriptor set
inline VkPipelineLayout createLayout(VkDescriptorSetLayout setLayout) {
    VkPipelineLayoutCreateInfo info{VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO};
    info.setLayoutCount = 1;
    info.pSetLayouts = &setLayout;
    VkPipelineLayout layout;
    VK(vkCreatePipelineLayout(device, &info, nullptr, &layout));
    return layout;
}

// Lesson 7: this time, every vertex is drawn as one pixel. `vertexSize` is how many bytes one vertex has. The vertex
// shader gets two of its parts: three numbers at the start of the vertex, and three more at `second`.
inline VkPipeline createPointPipeline(VkPipelineLayout layout, const char* shaderFile, uint32_t vertexSize, uint32_t second) {
    VkShaderModule shader = loadShader(shaderFile);
    VkPipelineShaderStageCreateInfo stages[2] = {
        {VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO}, {VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO}};
    stages[0].stage = VK_SHADER_STAGE_VERTEX_BIT;
    stages[0].module = shader;
    stages[0].pName = "vertexMain";
    stages[1].stage = VK_SHADER_STAGE_FRAGMENT_BIT;
    stages[1].module = shader;
    stages[1].pName = "fragmentMain";

    VkVertexInputBindingDescription buffer{0, vertexSize, VK_VERTEX_INPUT_RATE_VERTEX};
    VkVertexInputAttributeDescription attributes[2] = {
        {0, 0, VK_FORMAT_R32G32B32_SFLOAT, 0}, {1, 0, VK_FORMAT_R32G32B32_SFLOAT, second}};
    VkPipelineVertexInputStateCreateInfo vertexInput{VK_STRUCTURE_TYPE_PIPELINE_VERTEX_INPUT_STATE_CREATE_INFO};
    vertexInput.vertexBindingDescriptionCount = 1;
    vertexInput.pVertexBindingDescriptions = &buffer;
    vertexInput.vertexAttributeDescriptionCount = 2;
    vertexInput.pVertexAttributeDescriptions = attributes;
    VkPipelineInputAssemblyStateCreateInfo assembly{VK_STRUCTURE_TYPE_PIPELINE_INPUT_ASSEMBLY_STATE_CREATE_INFO};
    assembly.topology = VK_PRIMITIVE_TOPOLOGY_POINT_LIST;
    VkViewport viewport{0, 0, W, H, 0, 1};
    VkRect2D scissor{{0, 0}, {W, H}};
    VkPipelineViewportStateCreateInfo viewportState{VK_STRUCTURE_TYPE_PIPELINE_VIEWPORT_STATE_CREATE_INFO};
    viewportState.viewportCount = 1;
    viewportState.pViewports = &viewport;
    viewportState.scissorCount = 1;
    viewportState.pScissors = &scissor;
    VkPipelineRasterizationStateCreateInfo raster{VK_STRUCTURE_TYPE_PIPELINE_RASTERIZATION_STATE_CREATE_INFO};
    raster.lineWidth = 1.0f;
    VkPipelineMultisampleStateCreateInfo multisample{VK_STRUCTURE_TYPE_PIPELINE_MULTISAMPLE_STATE_CREATE_INFO};
    multisample.rasterizationSamples = VK_SAMPLE_COUNT_1_BIT;
    VkPipelineColorBlendAttachmentState colorTarget{};
    colorTarget.colorWriteMask = VK_COLOR_COMPONENT_R_BIT | VK_COLOR_COMPONENT_G_BIT | VK_COLOR_COMPONENT_B_BIT | VK_COLOR_COMPONENT_A_BIT;
    VkPipelineColorBlendStateCreateInfo blend{VK_STRUCTURE_TYPE_PIPELINE_COLOR_BLEND_STATE_CREATE_INFO};
    blend.attachmentCount = 1;
    blend.pAttachments = &colorTarget;
    VkPipelineRenderingCreateInfo formats{VK_STRUCTURE_TYPE_PIPELINE_RENDERING_CREATE_INFO};
    formats.colorAttachmentCount = 1;
    formats.pColorAttachmentFormats = &FORMAT;

    VkGraphicsPipelineCreateInfo info{VK_STRUCTURE_TYPE_GRAPHICS_PIPELINE_CREATE_INFO};
    info.pNext = &formats;
    info.stageCount = 2;
    info.pStages = stages;
    info.pVertexInputState = &vertexInput;
    info.pInputAssemblyState = &assembly;
    info.pViewportState = &viewportState;
    info.pRasterizationState = &raster;
    info.pMultisampleState = &multisample;
    info.pColorBlendState = &blend;
    info.layout = layout;
    VkPipeline pipeline;
    VK(vkCreateGraphicsPipelines(device, VK_NULL_HANDLE, 1, &info, nullptr, &pipeline));
    vkDestroyShaderModule(device, shader, nullptr);
    return pipeline;
}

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

// Lesson 15: everything that belongs to one frame, until the GPU has finished it
struct Frame {
    VkCommandBuffer cmd;
    VkFence finished;
    GpuImage color;
    Buffer pixels;
};

inline Frame createFrame() {
    Frame frame;
    VkCommandBufferAllocateInfo info{VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO};
    info.commandPool = pool;
    info.commandBufferCount = 1;
    VK(vkAllocateCommandBuffers(device, &info, &frame.cmd));
    VkFenceCreateInfo fenceInfo{VK_STRUCTURE_TYPE_FENCE_CREATE_INFO};
    fenceInfo.flags = VK_FENCE_CREATE_SIGNALED_BIT;
    VK(vkCreateFence(device, &fenceInfo, nullptr, &frame.finished));
    frame.color = createImage(FORMAT, VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT, VK_IMAGE_ASPECT_COLOR_BIT);
    frame.pixels = createBuffer(W * H * 4, VK_BUFFER_USAGE_TRANSFER_DST_BIT, CPU_CAN_WRITE);
    return frame;
}

// Lesson 15: waits until the GPU has finished what used this frame before, and starts to record it again
inline VkCommandBuffer beginFrame(const Frame& frame) {
    VK(vkWaitForFences(device, 1, &frame.finished, VK_TRUE, UINT64_MAX));
    VK(vkResetFences(device, 1, &frame.finished));
    VkCommandBufferBeginInfo begin{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO};
    begin.flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT;
    VK(vkBeginCommandBuffer(frame.cmd, &begin));
    return frame.cmd;
}

// Lessons 4 and 5: makes the image ready, clears it, and starts rendering into it
inline void beginRendering(const Frame& frame) {
    barrier(frame.cmd, frame.color.image, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL,
            VK_PIPELINE_STAGE_2_NONE, VK_ACCESS_2_NONE,
            VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT, VK_ACCESS_2_COLOR_ATTACHMENT_WRITE_BIT);
    VkRenderingAttachmentInfo attachment{VK_STRUCTURE_TYPE_RENDERING_ATTACHMENT_INFO};
    attachment.imageView = frame.color.view;
    attachment.imageLayout = VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL;
    attachment.loadOp = VK_ATTACHMENT_LOAD_OP_CLEAR;
    attachment.clearValue.color = {{0.01f, 0.01f, 0.02f, 1.0f}};
    attachment.storeOp = VK_ATTACHMENT_STORE_OP_STORE;
    VkRenderingInfo rendering{VK_STRUCTURE_TYPE_RENDERING_INFO};
    rendering.renderArea = {{0, 0}, {W, H}};
    rendering.layerCount = 1;
    rendering.colorAttachmentCount = 1;
    rendering.pColorAttachments = &attachment;
    vkCmdBeginRendering(frame.cmd, &rendering);
}

// Copies the finished picture, and submits everything
inline void endFrame(const Frame& frame) {
    copyToBuffer(frame.cmd, frame.color, frame.pixels);
    VK(vkEndCommandBuffer(frame.cmd));
    VkCommandBufferSubmitInfo cmdInfo{VK_STRUCTURE_TYPE_COMMAND_BUFFER_SUBMIT_INFO};
    cmdInfo.commandBuffer = frame.cmd;
    VkSubmitInfo2 submit{VK_STRUCTURE_TYPE_SUBMIT_INFO_2};
    submit.commandBufferInfoCount = 1;
    submit.pCommandBufferInfos = &cmdInfo;
    VK(vkQueueSubmit2(queue, 1, &submit, frame.finished));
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

inline void destroy(const Frame& frame) {
    destroy(frame.pixels);
    destroy(frame.color);
    vkDestroyFence(device, frame.finished, nullptr);
}

inline void destroyDevice() {
    vkDestroyCommandPool(device, pool, nullptr);
    vkDestroyDevice(device, nullptr);
    vkDestroyInstance(instance, nullptr);
}
