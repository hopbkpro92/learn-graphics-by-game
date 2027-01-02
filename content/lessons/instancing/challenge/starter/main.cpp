// Learner Renderer, step 17: a corner of a warehouse. One command draws all crates.
#include "helpers.h"
#include "scene.h"

// Where the vertex shader finds its inputs
static VertexInput describeVertexInput() {
    VertexInput input;
    // Buffer 0 holds the vertices of a mesh. The GPU moves on to the next element for each vertex.
    input.buffers.push_back({0, sizeof(Vertex), VK_VERTEX_INPUT_RATE_VERTEX});
    input.attributes.push_back({0, 0, VK_FORMAT_R32G32B32_SFLOAT, offsetof(Vertex, position)});
    input.attributes.push_back({1, 0, VK_FORMAT_R32G32B32_SFLOAT, offsetof(Vertex, color)});
    input.attributes.push_back({2, 0, VK_FORMAT_R32G32_SFLOAT, offsetof(Vertex, uv)});
    // >>> edit: instance-input
    // Buffer 1 holds one glm::mat4 for each object, and moves on for each instance:
    //   input.buffers.push_back({binding, size of one element, input rate});
    // The shader reads the 4 columns of that matrix at the locations 3, 4, 5 and 6. Each column is a glm::vec4:
    //   input.attributes.push_back({location, binding, format, offset});
    // <<< edit
    return input;
}

// Draws `count` copies of a mesh at once. The first one uses matrix number `first` in the buffer `models`, and so on.
static void drawInstances(VkCommandBuffer cmd, const Mesh& mesh, const Buffer& models, uint32_t first, uint32_t count) {
    // >>> edit: draw
    // 1. vkCmdBindVertexBuffers: mesh.vertices as buffer 0, models as buffer 1
    // 2. vkCmdBindIndexBuffer: mesh.indices, with VK_INDEX_TYPE_UINT16
    // 3. vkCmdDrawIndexed, only once
    // <<< edit
}

int main() {
    createDevice();
    GpuImage color = createImage(FORMAT, VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT, VK_IMAGE_ASPECT_COLOR_BIT);
    GpuImage depth = createImage(DEPTH_FORMAT, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT, VK_IMAGE_ASPECT_DEPTH_BIT);
    Mesh room = createRoom(), crate = createCrate();
    GpuImage concrete = createTexture(loadImage("concrete.png")), wood = createTexture(loadImage("crate.png"));
    VkSampler sampler = createSampler();

    // The matrices of everything in the scene, one after another: first the room, then the crates
    std::vector<glm::mat4> models = {glm::mat4(1)};
    const std::vector<glm::mat4> crates = placeCrates();
    models.insert(models.end(), crates.begin(), crates.end());
    Buffer modelBuffer = upload(VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, models.data(), models.size() * sizeof(glm::mat4));

    Scene scene{createViewProjection()};
    Buffer sceneBuffer = createBuffer(sizeof(Scene), VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, CPU_CAN_WRITE);
    fill(sceneBuffer, 0, &scene, sizeof(Scene));
    // The same camera with another texture, so each texture has its own set
    Descriptors concreteSet = createDescriptors(sceneBuffer, concrete, sampler), woodSet = createDescriptors(sceneBuffer, wood, sampler);
    VkPipelineLayout layout = createLayout(woodSet.setLayout);
    VkPipeline pipeline = createPipeline(layout, describeVertexInput());

    VkCommandBuffer cmd = beginCommands();
    beginRendering(cmd, color, depth);
    vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &concreteSet.set, 0, nullptr);
    drawInstances(cmd, room, modelBuffer, 0, 1);
    vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &woodSet.set, 0, nullptr);
    drawInstances(cmd, crate, modelBuffer, 1, uint32_t(crates.size()));
    vkCmdEndRendering(cmd);
    Buffer pixels = createBuffer(W * H * 4, VK_BUFFER_USAGE_TRANSFER_DST_BIT, CPU_CAN_WRITE);
    copyToBuffer(cmd, color, pixels);
    submitAndWait(cmd);

    destroy(pixels);
    vkDestroyPipeline(device, pipeline, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    for (const Descriptors& descriptors : {woodSet, concreteSet}) destroy(descriptors);
    destroy(sceneBuffer);
    destroy(modelBuffer);
    vkDestroySampler(device, sampler, nullptr);
    for (const GpuImage& image : {wood, concrete, depth, color}) destroy(image);
    for (const Mesh& mesh : {crate, room}) destroy(mesh);
    destroyDevice();
}
