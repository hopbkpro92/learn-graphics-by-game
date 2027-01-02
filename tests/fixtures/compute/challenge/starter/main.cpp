// A compute shader changes a storage buffer, and a fragment shader reads it. Three frames, submitted without waiting in between.
#include <vulkan/vulkan.h>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <iterator>
#include <vector>
#define VK(call) do { VkResult r = (call); if (r != VK_SUCCESS) { \
    std::fprintf(stderr, "%d: %s -> VkResult %d\n", __LINE__, #call, r); std::exit(1); } } while (0)

static const uint32_t SIZE = 64, FRAMES = 3, BARS = 16;

int main() {
    VkApplicationInfo app{VK_STRUCTURE_TYPE_APPLICATION_INFO}; app.apiVersion = VK_API_VERSION_1_4;
    VkInstanceCreateInfo ii{VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO}; ii.pApplicationInfo = &app;
    VkInstance instance; VK(vkCreateInstance(&ii, nullptr, &instance));
    uint32_t one = 1; VkPhysicalDevice gpu; VK(vkEnumeratePhysicalDevices(instance, &one, &gpu));
    float priority = 1;
    VkDeviceQueueCreateInfo qi{VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO}; qi.queueCount = 1; qi.pQueuePriorities = &priority;
    VkPhysicalDeviceVulkan13Features f13{VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_VULKAN_1_3_FEATURES}; f13.synchronization2 = f13.dynamicRendering = VK_TRUE;
    VkPhysicalDeviceVulkan11Features f11{VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_VULKAN_1_1_FEATURES, &f13}; f11.shaderDrawParameters = VK_TRUE;
    VkPhysicalDeviceFeatures2 features{VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_FEATURES_2, &f11};
    VkDeviceCreateInfo di{VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO}; di.pNext = &features; di.queueCreateInfoCount = 1; di.pQueueCreateInfos = &qi;
    VkDevice device; VK(vkCreateDevice(gpu, &di, nullptr, &device));
    VkQueue queue; vkGetDeviceQueue(device, 0, 0, &queue);

    // lavapipe has one kind of memory, which the CPU can write
    auto allocate = [&](VkMemoryRequirements needs) {
        VkMemoryAllocateInfo ai{VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO}; ai.allocationSize = needs.size;
        VkDeviceMemory memory; VK(vkAllocateMemory(device, &ai, nullptr, &memory)); return memory;
    };
    VkMemoryRequirements needs;
    struct Buffer { VkBuffer buffer; VkDeviceMemory memory; };
    auto createBuffer = [&](VkDeviceSize size, VkBufferUsageFlags usage) {
        VkBufferCreateInfo bi{VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO}; bi.size = size; bi.usage = usage;
        Buffer b; VK(vkCreateBuffer(device, &bi, nullptr, &b.buffer));
        vkGetBufferMemoryRequirements(device, b.buffer, &needs); b.memory = allocate(needs);
        VK(vkBindBufferMemory(device, b.buffer, b.memory, 0)); return b;
    };
    Buffer bars = createBuffer(BARS * 4, VK_BUFFER_USAGE_STORAGE_BUFFER_BIT);
    void* mapped; VK(vkMapMemory(device, bars.memory, 0, VK_WHOLE_SIZE, 0, &mapped));
    for (uint32_t i = 0; i < BARS; i++) static_cast<uint32_t*>(mapped)[i] = 1;
    vkUnmapMemory(device, bars.memory);

    // The same buffer twice: one that the compute shader writes, and one that the fragment shader only reads
    VkDescriptorSetLayoutBinding bindings[] = {{0, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, 1, VK_SHADER_STAGE_COMPUTE_BIT, nullptr}, {1, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, 1, VK_SHADER_STAGE_FRAGMENT_BIT, nullptr}};
    VkDescriptorSetLayoutCreateInfo li{VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO}; li.bindingCount = 2; li.pBindings = bindings;
    VkDescriptorSetLayout setLayout; VK(vkCreateDescriptorSetLayout(device, &li, nullptr, &setLayout));
    VkDescriptorPoolSize ps{VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, 2};
    VkDescriptorPoolCreateInfo dpi{VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO}; dpi.maxSets = 1; dpi.poolSizeCount = 1; dpi.pPoolSizes = &ps;
    VkDescriptorPool descriptorPool; VK(vkCreateDescriptorPool(device, &dpi, nullptr, &descriptorPool));
    VkDescriptorSetAllocateInfo si{VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO}; si.descriptorPool = descriptorPool; si.descriptorSetCount = 1; si.pSetLayouts = &setLayout;
    VkDescriptorSet set; VK(vkAllocateDescriptorSets(device, &si, &set));
    VkDescriptorBufferInfo whole{bars.buffer, 0, VK_WHOLE_SIZE};
    for (uint32_t i = 0; i < 2; i++) {
        VkWriteDescriptorSet write{VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET}; write.dstSet = set; write.dstBinding = i; write.descriptorCount = 1;
        write.descriptorType = VK_DESCRIPTOR_TYPE_STORAGE_BUFFER; write.pBufferInfo = &whole;
        vkUpdateDescriptorSets(device, 1, &write, 0, nullptr);
    }
    VkPipelineLayoutCreateInfo pli{VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO}; pli.setLayoutCount = 1; pli.pSetLayouts = &setLayout;
    VkPipelineLayout layout; VK(vkCreatePipelineLayout(device, &pli, nullptr, &layout));

    auto load = [&](const char* name) {
        std::ifstream file(name, std::ios::binary); std::vector<char> code((std::istreambuf_iterator<char>(file)), {});
        VkShaderModuleCreateInfo mi{VK_STRUCTURE_TYPE_SHADER_MODULE_CREATE_INFO}; mi.codeSize = code.size(); mi.pCode = reinterpret_cast<const uint32_t*>(code.data());
        VkShaderModule module; VK(vkCreateShaderModule(device, &mi, nullptr, &module)); return module;
    };
    VkShaderModule shader = load("shader.spv"), grow = load("grow.spv");
    auto stage = [&](VkShaderModule from, VkShaderStageFlagBits which, const char* name) {
        VkPipelineShaderStageCreateInfo s{VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO}; s.stage = which; s.module = from; s.pName = name; return s;
    };
    VkComputePipelineCreateInfo ci{VK_STRUCTURE_TYPE_COMPUTE_PIPELINE_CREATE_INFO}; ci.stage = stage(grow, VK_SHADER_STAGE_COMPUTE_BIT, "computeMain"); ci.layout = layout;
    VkPipeline compute; VK(vkCreateComputePipelines(device, VK_NULL_HANDLE, 1, &ci, nullptr, &compute));
    VkPipelineShaderStageCreateInfo stages[] = {stage(shader, VK_SHADER_STAGE_VERTEX_BIT, "vertexMain"), stage(shader, VK_SHADER_STAGE_FRAGMENT_BIT, "fragmentMain")};
    VkPipelineVertexInputStateCreateInfo vertexInput{VK_STRUCTURE_TYPE_PIPELINE_VERTEX_INPUT_STATE_CREATE_INFO};
    VkPipelineInputAssemblyStateCreateInfo assembly{VK_STRUCTURE_TYPE_PIPELINE_INPUT_ASSEMBLY_STATE_CREATE_INFO}; assembly.topology = VK_PRIMITIVE_TOPOLOGY_TRIANGLE_LIST;
    VkViewport viewport{0, 0, SIZE, SIZE, 0, 1}; VkRect2D area{{0, 0}, {SIZE, SIZE}};
    VkPipelineViewportStateCreateInfo vp{VK_STRUCTURE_TYPE_PIPELINE_VIEWPORT_STATE_CREATE_INFO}; vp.viewportCount = vp.scissorCount = 1; vp.pViewports = &viewport; vp.pScissors = &area;
    VkPipelineRasterizationStateCreateInfo raster{VK_STRUCTURE_TYPE_PIPELINE_RASTERIZATION_STATE_CREATE_INFO}; raster.lineWidth = 1;
    VkPipelineMultisampleStateCreateInfo ms{VK_STRUCTURE_TYPE_PIPELINE_MULTISAMPLE_STATE_CREATE_INFO}; ms.rasterizationSamples = VK_SAMPLE_COUNT_1_BIT;
    VkPipelineColorBlendAttachmentState target{}; target.colorWriteMask = 15;
    VkPipelineColorBlendStateCreateInfo blend{VK_STRUCTURE_TYPE_PIPELINE_COLOR_BLEND_STATE_CREATE_INFO}; blend.attachmentCount = 1; blend.pAttachments = &target;
    VkFormat format = VK_FORMAT_R8G8B8A8_UNORM;
    VkPipelineRenderingCreateInfo formats{VK_STRUCTURE_TYPE_PIPELINE_RENDERING_CREATE_INFO}; formats.colorAttachmentCount = 1; formats.pColorAttachmentFormats = &format;
    VkGraphicsPipelineCreateInfo gi{VK_STRUCTURE_TYPE_GRAPHICS_PIPELINE_CREATE_INFO}; gi.pNext = &formats; gi.stageCount = 2; gi.pStages = stages;
    gi.pVertexInputState = &vertexInput; gi.pInputAssemblyState = &assembly; gi.pViewportState = &vp; gi.pRasterizationState = &raster;
    gi.pMultisampleState = &ms; gi.pColorBlendState = &blend; gi.layout = layout;
    VkPipeline draw; VK(vkCreateGraphicsPipelines(device, VK_NULL_HANDLE, 1, &gi, nullptr, &draw));
    vkDestroyShaderModule(device, shader, nullptr); vkDestroyShaderModule(device, grow, nullptr);

    VkCommandPoolCreateInfo pi{VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO}; VkCommandPool pool; VK(vkCreateCommandPool(device, &pi, nullptr, &pool));
    struct Frame { VkImage image; VkDeviceMemory memory; VkImageView view; Buffer pixels; } frames[FRAMES];
    for (Frame& frame : frames) {
        VkImageCreateInfo info{VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO}; info.imageType = VK_IMAGE_TYPE_2D; info.format = format; info.extent = {SIZE, SIZE, 1};
        info.mipLevels = info.arrayLayers = 1; info.samples = VK_SAMPLE_COUNT_1_BIT; info.usage = VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT;
        VK(vkCreateImage(device, &info, nullptr, &frame.image)); vkGetImageMemoryRequirements(device, frame.image, &needs);
        frame.memory = allocate(needs); VK(vkBindImageMemory(device, frame.image, frame.memory, 0));
        VkImageViewCreateInfo vi{VK_STRUCTURE_TYPE_IMAGE_VIEW_CREATE_INFO}; vi.image = frame.image; vi.viewType = VK_IMAGE_VIEW_TYPE_2D; vi.format = format;
        vi.subresourceRange = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1}; VK(vkCreateImageView(device, &vi, nullptr, &frame.view));
        frame.pixels = createBuffer(SIZE * SIZE * 4, VK_BUFFER_USAGE_TRANSFER_DST_BIT);
    }

    for (const Frame& frame : frames) {
        VkCommandBufferAllocateInfo ca{VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO}; ca.commandPool = pool; ca.commandBufferCount = 1;
        VkCommandBuffer cmd; VK(vkAllocateCommandBuffers(device, &ca, &cmd));
        VkCommandBufferBeginInfo begin{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO}; VK(vkBeginCommandBuffer(cmd, &begin));
        auto memoryBarrier = [&](VkPipelineStageFlags2 from, VkAccessFlags2 written, VkPipelineStageFlags2 to, VkAccessFlags2 used) {
            VkMemoryBarrier2 b{VK_STRUCTURE_TYPE_MEMORY_BARRIER_2, nullptr, from, written, to, used};
            VkDependencyInfo d{VK_STRUCTURE_TYPE_DEPENDENCY_INFO}; d.memoryBarrierCount = 1; d.pMemoryBarriers = &b; vkCmdPipelineBarrier2(cmd, &d);
        };
        auto imageBarrier = [&](VkImageLayout from, VkImageLayout to, VkPipelineStageFlags2 s1, VkAccessFlags2 a1, VkPipelineStageFlags2 s2, VkAccessFlags2 a2) {
            VkImageMemoryBarrier2 b{VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER_2, nullptr, s1, a1, s2, a2, from, to, VK_QUEUE_FAMILY_IGNORED, VK_QUEUE_FAMILY_IGNORED, frame.image, {VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1}};
            VkDependencyInfo d{VK_STRUCTURE_TYPE_DEPENDENCY_INFO}; d.imageMemoryBarrierCount = 1; d.pImageMemoryBarriers = &b; vkCmdPipelineBarrier2(cmd, &d);
        };
        // The frame before may still be reading and writing the buffer
        // >>> edit: after-last-frame
        // <<< edit
        vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, compute);
        vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, layout, 0, 1, &set, 0, nullptr);
        vkCmdDispatch(cmd, BARS / 4, 1, 1);
        // >>> edit: before-drawing
        // <<< edit
        imageBarrier(VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL, VK_PIPELINE_STAGE_2_NONE, VK_ACCESS_2_NONE, VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT, VK_ACCESS_2_COLOR_ATTACHMENT_WRITE_BIT);
        VkRenderingAttachmentInfo color{VK_STRUCTURE_TYPE_RENDERING_ATTACHMENT_INFO}; color.imageView = frame.view; color.imageLayout = VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL;
        color.loadOp = VK_ATTACHMENT_LOAD_OP_CLEAR; color.storeOp = VK_ATTACHMENT_STORE_OP_STORE;
        VkRenderingInfo rendering{VK_STRUCTURE_TYPE_RENDERING_INFO}; rendering.renderArea = area; rendering.layerCount = 1; rendering.colorAttachmentCount = 1; rendering.pColorAttachments = &color;
        vkCmdBeginRendering(cmd, &rendering);
        vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, draw);
        vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &set, 0, nullptr);
        vkCmdDraw(cmd, 3, 1, 0, 0);
        vkCmdEndRendering(cmd);
        imageBarrier(VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT, VK_ACCESS_2_COLOR_ATTACHMENT_WRITE_BIT, VK_PIPELINE_STAGE_2_COPY_BIT, VK_ACCESS_2_TRANSFER_READ_BIT);
        VkBufferImageCopy copy{}; copy.imageSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1}; copy.imageExtent = {SIZE, SIZE, 1};
        vkCmdCopyImageToBuffer(cmd, frame.image, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, frame.pixels.buffer, 1, &copy);
        VK(vkEndCommandBuffer(cmd));
        VkCommandBufferSubmitInfo cs{VK_STRUCTURE_TYPE_COMMAND_BUFFER_SUBMIT_INFO}; cs.commandBuffer = cmd;
        VkSubmitInfo2 submit{VK_STRUCTURE_TYPE_SUBMIT_INFO_2}; submit.commandBufferInfoCount = 1; submit.pCommandBufferInfos = &cs;
        VK(vkQueueSubmit2(queue, 1, &submit, VK_NULL_HANDLE));
    }
    VK(vkDeviceWaitIdle(device));

    auto destroyBuffer = [&](const Buffer& b) { vkDestroyBuffer(device, b.buffer, nullptr); vkFreeMemory(device, b.memory, nullptr); };
    for (const Frame& frame : frames) {
        destroyBuffer(frame.pixels); vkDestroyImageView(device, frame.view, nullptr); vkDestroyImage(device, frame.image, nullptr); vkFreeMemory(device, frame.memory, nullptr);
    }
    vkDestroyCommandPool(device, pool, nullptr);
    vkDestroyPipeline(device, compute, nullptr); vkDestroyPipeline(device, draw, nullptr); vkDestroyPipelineLayout(device, layout, nullptr);
    vkDestroyDescriptorPool(device, descriptorPool, nullptr); vkDestroyDescriptorSetLayout(device, setLayout, nullptr);
    destroyBuffer(bars);
    vkDestroyDevice(device, nullptr); vkDestroyInstance(instance, nullptr);
}
