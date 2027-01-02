// Learner Renderer, step 10: the vertices travel through a staging buffer into memory of the GPU.
#include "helpers.h"
#include <cmath>
#include <cstddef>

struct Vertex {
    float position[2];
    float color[3];
};

int main() {
    // A color wheel: one vertex in the middle, and CORNERS around it
    const uint16_t CORNERS = 96;
    std::vector<Vertex> vertices = {{{0, 0}, {1, 1, 1}}};
    std::vector<uint16_t> indices;
    for (uint16_t i = 0; i < CORNERS; i++) {
        float angle = 6.2831853f * i / CORNERS;
        auto wave = [&](float shift) { return 0.5f + 0.5f * std::cos(angle - shift); };
        vertices.push_back({{0.8f * std::cos(angle), 0.8f * std::sin(angle)}, {wave(0), wave(2.0944f), wave(4.1888f)}});
        for (int corner : {0, 1 + i, 1 + (i + 1) % CORNERS}) indices.push_back(uint16_t(corner));
    }
    const VkDeviceSize vertexBytes = vertices.size() * sizeof(Vertex);
    const VkDeviceSize indexBytes = indices.size() * sizeof(uint16_t);

    createDevice();
    ColorImage color = createColorImage();

    // The staging buffer holds both: first the vertices, then the indices
    Buffer staging = createBuffer(vertexBytes + indexBytes, VK_BUFFER_USAGE_TRANSFER_SRC_BIT, CPU_CAN_WRITE);
    fill(staging, 0, vertices.data(), vertexBytes);
    fill(staging, vertexBytes, indices.data(), indexBytes);

    // >>> edit: buffers
    Buffer vertexBuffer = createBuffer(vertexBytes, VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, CPU_CAN_WRITE);
    Buffer indexBuffer = createBuffer(indexBytes, VK_BUFFER_USAGE_INDEX_BUFFER_BIT, CPU_CAN_WRITE);
    // <<< edit

    VkVertexInputBindingDescription binding{0, sizeof(Vertex), VK_VERTEX_INPUT_RATE_VERTEX};
    VkVertexInputAttributeDescription attributes[] = {
        {0, 0, VK_FORMAT_R32G32_SFLOAT, offsetof(Vertex, position)},
        {1, 0, VK_FORMAT_R32G32B32_SFLOAT, offsetof(Vertex, color)},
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
    // >>> edit: copy
    // 1. Copy the vertices from staging into vertexBuffer
    // 2. Copy the indices from staging into indexBuffer
    // <<< edit

    VkMemoryBarrier2 uploaded{VK_STRUCTURE_TYPE_MEMORY_BARRIER_2};
    // >>> edit: barrier
    // The draw command must wait for the copies: fill in the stages and accesses
    // <<< edit
    VkDependencyInfo dependency{VK_STRUCTURE_TYPE_DEPENDENCY_INFO};
    dependency.memoryBarrierCount = 1;
    dependency.pMemoryBarriers = &uploaded;
    vkCmdPipelineBarrier2(cmd, &dependency);

    beginRendering(cmd, color);
    vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    VkDeviceSize start = 0;
    vkCmdBindVertexBuffers(cmd, 0, 1, &vertexBuffer.buffer, &start);
    vkCmdBindIndexBuffer(cmd, indexBuffer.buffer, 0, VK_INDEX_TYPE_UINT16);
    vkCmdDrawIndexed(cmd, uint32_t(indices.size()), 1, 0, 0, 0);
    vkCmdEndRendering(cmd);
    Buffer pixels = copyToBuffer(cmd, color);
    submitAndWait(cmd);
    savePicture(pixels);

    destroy(pixels);
    vkDestroyPipeline(device, pipeline, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    destroy(indexBuffer);
    destroy(vertexBuffer);
    destroy(staging); // Only now: the GPU was still reading it until submitAndWait returned
    destroy(color);
    destroyDevice();
}
