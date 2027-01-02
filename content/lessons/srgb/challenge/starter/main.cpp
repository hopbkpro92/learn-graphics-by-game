// Learner Renderer, step 20: calculates with light, and not with the numbers in a picture file.
#include "helpers.h"
#include "scene.h"

// >>> edit: formats
// For the 3 textures, and for the picture the program draws. Both hold colors that were made for a screen.
static const VkFormat TEXTURE_FORMAT = VK_FORMAT_R8G8B8A8_UNORM;
static const VkFormat TARGET_FORMAT = VK_FORMAT_R8G8B8A8_UNORM;
// <<< edit

// From a color as you see it in a paint program to the amount of light it stands for. All parts are between 0 and 1.
static glm::vec3 toLinear(glm::vec3 color) {
    // >>> edit: to-linear
    // For each of color.r, color.g and color.b, here called c:
    //   up to 0.04045: c / 12.92
    //   above:         ((c + 0.055) / 1.055) to the power of 2.4, with std::pow
    return color;
    // <<< edit
}

int main() {
    createDevice();
    GpuImage color = createImage(TARGET_FORMAT, VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT, VK_IMAGE_ASPECT_COLOR_BIT);
    GpuImage depth = createImage(DEPTH_FORMAT, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT, VK_IMAGE_ASPECT_DEPTH_BIT);
    Mesh room = createRoom(), crate = createCrate(), barrel = createModelMesh(loadModel("barrel.glb"));
    // The yellow line on the floor, #F2B21B in a paint program
    Mesh marking = createMarking(toLinear(glm::vec3(0xF2, 0xB2, 0x1B) / 255.0f));
    GpuImage concrete = createTexture(loadImage("concrete.png"), TEXTURE_FORMAT), wood = createTexture(loadImage("crate.png"), TEXTURE_FORMAT);
    GpuImage steel = createTexture(loadImage("barrel.png"), TEXTURE_FORMAT);
    VkSampler sampler = createSampler();

    // The matrices of everything in the scene, one after another: the room, the crates, and the barrels
    std::vector<glm::mat4> models = {glm::mat4(1)};
    const std::vector<glm::mat4> crates = placeCrates();
    models.insert(models.end(), crates.begin(), crates.end());
    const uint32_t firstBarrel = uint32_t(models.size());
    const std::vector<glm::mat4> barrels = placeBarrels();
    models.insert(models.end(), barrels.begin(), barrels.end());
    Buffer modelBuffer = upload(VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, models.data(), models.size() * sizeof(glm::mat4));

    Camera camera{glm::vec3(3.0f, 2.5f, 4.4f), -36, -20};
    Scene scene{createProjection() * createView(camera)};
    Buffer sceneBuffer = createBuffer(sizeof(Scene), VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, CPU_CAN_WRITE);
    fill(sceneBuffer, 0, &scene, sizeof(Scene));
    // The same camera with another texture, so each texture has its own set
    Descriptors concreteSet = createDescriptors(sceneBuffer, concrete, sampler), woodSet = createDescriptors(sceneBuffer, wood, sampler);
    Descriptors steelSet = createDescriptors(sceneBuffer, steel, sampler);
    VkPipelineLayout layout = createLayout(woodSet.setLayout);
    VkPipeline pipeline = createPipeline(layout, describeVertexInput(), TARGET_FORMAT);

    VkCommandBuffer cmd = beginCommands();
    beginRendering(cmd, color, depth);
    vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &concreteSet.set, 0, nullptr);
    drawInstances(cmd, room, modelBuffer, 0, 1);
    drawInstances(cmd, marking, modelBuffer, 0, 1);
    vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &woodSet.set, 0, nullptr);
    drawInstances(cmd, crate, modelBuffer, 1, uint32_t(crates.size()));
    vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &steelSet.set, 0, nullptr);
    drawInstances(cmd, barrel, modelBuffer, firstBarrel, uint32_t(barrels.size()));
    vkCmdEndRendering(cmd);
    Buffer pixels = createBuffer(W * H * 4, VK_BUFFER_USAGE_TRANSFER_DST_BIT, CPU_CAN_WRITE);
    copyToBuffer(cmd, color, pixels);
    submitAndWait(cmd);

    destroy(pixels);
    vkDestroyPipeline(device, pipeline, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    for (const Descriptors& descriptors : {steelSet, woodSet, concreteSet}) destroy(descriptors);
    destroy(sceneBuffer);
    destroy(modelBuffer);
    vkDestroySampler(device, sampler, nullptr);
    for (const GpuImage& image : {steel, wood, concrete, depth, color}) destroy(image);
    for (const Mesh& mesh : {marking, barrel, crate, room}) destroy(mesh);
    destroyDevice();
}
