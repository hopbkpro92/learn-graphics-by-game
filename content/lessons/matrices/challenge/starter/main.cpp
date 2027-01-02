// Learner Renderer, step 11: a floor in 3D. A matrix in a push constant takes its vertices to the image.
#define GLM_FORCE_DEPTH_ZERO_TO_ONE // Depth in Vulkan goes from 0 to 1. GLM assumes -1 to 1, as in OpenGL.
#include "helpers.h"
#include <glm/glm.hpp>
#include <glm/gtc/matrix_transform.hpp>

// A floor of 8 x 8 tiles around the origin. In this world y goes up, so the floor is at y = 0.
static Mesh createFloor() {
    std::vector<Vertex> vertices;
    std::vector<uint16_t> indices;
    for (int z = -4; z < 4; z++) {
        for (int x = -4; x < 4; x++) {
            bool light = (x + z) % 2 == 0;
            float red = light ? 1.00f : 0.25f, green = light ? 0.75f : 0.30f, blue = light ? 0.35f : 0.60f;
            uint16_t first = uint16_t(vertices.size());
            for (auto [cornerX, cornerZ] : {std::pair{x, z}, {x + 1, z}, {x + 1, z + 1}, {x, z + 1}})
                vertices.push_back({{float(cornerX), 0, float(cornerZ)}, {red, green, blue}});
            for (int corner : {0, 1, 2, 2, 3, 0}) indices.push_back(uint16_t(first + corner));
        }
    }
    return createMesh(vertices, indices);
}

int main() {
    createDevice();
    ColorImage color = createColorImage();
    Mesh floor = createFloor();

    VkPipelineLayoutCreateInfo layoutInfo{VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO};
    VkPushConstantRange range{};
    // >>> edit: range
    // The vertex shader reads one mat4. Fill in `range`, then put it into layoutInfo.
    // <<< edit
    VkPipelineLayout layout;
    VK(vkCreatePipelineLayout(device, &layoutInfo, nullptr, &layout));
    VkPipeline pipeline = createPipeline(layout);

    // Where the floor is, where the camera is, and what its lens sees
    glm::mat4 model = glm::rotate(glm::mat4(1), glm::radians(30.0f), glm::vec3(0, 1, 0));
    glm::mat4 view = glm::lookAt(glm::vec3(0, 3, 8), glm::vec3(0, 0, 0), glm::vec3(0, 1, 0)); // from, to, up
    glm::mat4 projection = glm::perspective(glm::radians(60.0f), float(W) / H, 0.1f, 100.0f);
    glm::mat4 mvp(1);
    // >>> edit: matrices
    // 1. Flip the y axis of `projection`
    // 2. Combine the three matrices into `mvp`
    // <<< edit

    VkCommandBuffer cmd = beginCommands();
    beginRendering(cmd, color);
    vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    // >>> edit: push
    // Send `mvp` to the vertex shader
    // <<< edit
    drawMesh(cmd, floor);
    vkCmdEndRendering(cmd);
    Buffer pixels = copyToBuffer(cmd, color);
    submitAndWait(cmd);
    savePicture(pixels);

    destroy(pixels);
    vkDestroyPipeline(device, pipeline, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    destroy(floor);
    destroy(color);
    destroyDevice();
}
