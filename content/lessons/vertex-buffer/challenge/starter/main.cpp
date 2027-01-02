// Learner Renderer, step 9: the vertices come from a vertex buffer, and an index buffer says how to connect them.
#include "helpers.h"
#include <cstddef>

struct Vertex {
    float position[2];
    float color[3];
};

// The four corners of a square. y goes down.
static const Vertex vertices[] = {
    {{-0.6f, -0.6f}, {0.95f, 0.25f, 0.30f}}, // 0: top left, red
    {{ 0.6f, -0.6f}, {1.00f, 0.80f, 0.25f}}, // 1: top right, yellow
    {{ 0.6f,  0.6f}, {0.20f, 0.75f, 0.55f}}, // 2: bottom right, green
    {{-0.6f,  0.6f}, {0.25f, 0.45f, 0.95f}}, // 3: bottom left, blue
};

static const uint16_t indices[] = {
    // >>> edit: indices
    0, 1, 2,
    // <<< edit
};

int main() {
    createDevice();
    ColorImage color = createColorImage();

    // Two buffers in memory the CPU can write
    Buffer vertexBuffer = createBuffer(sizeof(vertices), VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, CPU_CAN_WRITE);
    Buffer indexBuffer = createBuffer(sizeof(indices), VK_BUFFER_USAGE_INDEX_BUFFER_BIT, CPU_CAN_WRITE);
    void* mapped;
    VK(vkMapMemory(device, vertexBuffer.memory, 0, VK_WHOLE_SIZE, 0, &mapped));
    std::memcpy(mapped, vertices, sizeof(vertices));
    vkUnmapMemory(device, vertexBuffer.memory);
    // >>> edit: fill
    // Copy `indices` into indexBuffer in the same way
    // <<< edit

    // How to find the data of one vertex in the vertex buffer
    VkVertexInputBindingDescription binding{};
    binding.binding = 0;
    binding.stride = sizeof(Vertex);
    binding.inputRate = VK_VERTEX_INPUT_RATE_VERTEX;
    // location, binding, format, offset
    VkVertexInputAttributeDescription attributes[] = {
        {0, 0, VK_FORMAT_R32G32_SFLOAT, offsetof(Vertex, position)},
        // >>> edit: attribute
        // The color, for location 1
        // <<< edit
    };
    VkPipelineVertexInputStateCreateInfo vertexInput{VK_STRUCTURE_TYPE_PIPELINE_VERTEX_INPUT_STATE_CREATE_INFO};
    vertexInput.vertexBindingDescriptionCount = 1;
    vertexInput.pVertexBindingDescriptions = &binding;
    vertexInput.vertexAttributeDescriptionCount = std::size(attributes);
    vertexInput.pVertexAttributeDescriptions = attributes;

    VkPipelineLayoutCreateInfo layoutInfo{VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO};
    VkPipelineLayout layout;
    VK(vkCreatePipelineLayout(device, &layoutInfo, nullptr, &layout));
    VkPipeline pipeline = createPipeline(vertexInput, layout);

    VkCommandBuffer cmd = beginCommands();
    beginRendering(cmd, color);
    vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    VkDeviceSize start = 0;
    vkCmdBindVertexBuffers(cmd, 0, 1, &vertexBuffer.buffer, &start);
    // >>> edit: draw
    // 1. Bind indexBuffer
    // 2. Draw with all the indices
    // <<< edit
    vkCmdEndRendering(cmd);
    Buffer pixels = copyToBuffer(cmd, color);
    submitAndWait(cmd);
    savePicture(pixels);

    destroy(pixels);
    vkDestroyPipeline(device, pipeline, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    destroy(indexBuffer);
    destroy(vertexBuffer);
    destroy(color);
    destroyDevice();
}
