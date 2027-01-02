// Learner Renderer, step 22: three lamps, and steel that shines.
#include "helpers.h"
#include "scene.h"

// The shader has a struct with the same name, and reads one every 32 bytes: the position at byte 0, the color at byte 16.
struct Light {
    // >>> edit: light-struct
    glm::vec3 position;
    glm::vec3 color;
    // <<< edit
};

// What the shaders need to know about the whole picture
struct Scene {
    glm::mat4 viewProjection;
    glm::vec3 eye; // Where the camera is
    Light lights[3];
};

static const Material STEEL{3.0f, 24}, WOOD{0.06f, 12}, CONCRETE{0.08f, 20};

// Binds the texture of an object, and tells the fragment shader what it is made of
static void useSurface(VkCommandBuffer cmd, VkPipelineLayout layout, const Descriptors& texture, const Material& material) {
    vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &texture.set, 0, nullptr);
    vkCmdPushConstants(cmd, layout, VK_SHADER_STAGE_FRAGMENT_BIT, 0, sizeof(Material), &material);
}

int main() {
    createDevice();
    GpuImage color = createImage(FORMAT, VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT, VK_IMAGE_ASPECT_COLOR_BIT);
    GpuImage depth = createImage(DEPTH_FORMAT, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT, VK_IMAGE_ASPECT_DEPTH_BIT);
    Mesh room = createRoom(), crate = createCrate(), barrel = createModelMesh(loadModel("barrel.glb"));
    Mesh marking = createMarking();
    GpuImage concrete = createTexture(loadImage("concrete.png")), wood = createTexture(loadImage("crate.png"));
    GpuImage steel = createTexture(loadImage("barrel.png"));
    GpuImage yellow = createTexture({1, 1, {0xF2, 0xB2, 0x1B, 255}}); // One pixel is enough for the lines on the floor
    VkSampler sampler = createSampler();

    // The matrices of everything in the scene, one after another: the room, the crates, and the barrels
    std::vector<glm::mat4> models = {glm::mat4(1)};
    const std::vector<glm::mat4> crates = placeCrates();
    models.insert(models.end(), crates.begin(), crates.end());
    const uint32_t firstBarrel = uint32_t(models.size());
    const std::vector<glm::mat4> barrels = placeBarrels();
    models.insert(models.end(), barrels.begin(), barrels.end());
    Buffer modelBuffer = upload(VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, models.data(), models.size() * sizeof(glm::mat4));

    Camera camera{glm::vec3(3.0f, 2.5f, 4.6f), -31, -18};
    Scene scene{};
    scene.viewProjection = createProjection() * createView(camera);
    scene.eye = camera.position;
    scene.lights[0] = {{1.5f, 4.5f, 2.0f}, {10.0f, 9.2f, 8.0f}}; // The main lamp, a warm white
    scene.lights[1] = {{-3.2f, 2.8f, 3.2f}, {0.6f, 2.2f, 5.0f}};   // A blue sign on the left
    scene.lights[2] = {{4.8f, 1.6f, -2.6f}, {5.0f, 1.3f, 0.4f}};   // A red warning light on the right
    Buffer sceneBuffer = createBuffer(sizeof(Scene), VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, CPU_CAN_WRITE);
    fill(sceneBuffer, 0, &scene, sizeof(Scene));
    // The same scene with another texture, so each texture has its own set
    Descriptors concreteSet = createDescriptors(sceneBuffer, concrete, sampler), woodSet = createDescriptors(sceneBuffer, wood, sampler);
    Descriptors steelSet = createDescriptors(sceneBuffer, steel, sampler), yellowSet = createDescriptors(sceneBuffer, yellow, sampler);
    VkPipelineLayout layout = createLayout(woodSet.setLayout);
    VkPipeline pipeline = createPipeline(layout, describeVertexInput());

    VkCommandBuffer cmd = beginCommands();
    beginRendering(cmd, color, depth);
    vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    useSurface(cmd, layout, concreteSet, CONCRETE);
    drawInstances(cmd, room, modelBuffer, 0, 1);
    useSurface(cmd, layout, yellowSet, CONCRETE);
    drawInstances(cmd, marking, modelBuffer, 0, 1);
    useSurface(cmd, layout, woodSet, WOOD);
    drawInstances(cmd, crate, modelBuffer, 1, uint32_t(crates.size()));
    useSurface(cmd, layout, steelSet, STEEL);
    drawInstances(cmd, barrel, modelBuffer, firstBarrel, uint32_t(barrels.size()));
    vkCmdEndRendering(cmd);
    Buffer pixels = createBuffer(W * H * 4, VK_BUFFER_USAGE_TRANSFER_DST_BIT, CPU_CAN_WRITE);
    copyToBuffer(cmd, color, pixels);
    submitAndWait(cmd);

    destroy(pixels);
    vkDestroyPipeline(device, pipeline, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    for (const Descriptors& descriptors : {yellowSet, steelSet, woodSet, concreteSet}) destroy(descriptors);
    destroy(sceneBuffer);
    destroy(modelBuffer);
    vkDestroySampler(device, sampler, nullptr);
    for (const GpuImage& image : {yellow, steel, wood, concrete, depth, color}) destroy(image);
    for (const Mesh& mesh : {marking, barrel, crate, room}) destroy(mesh);
    destroyDevice();
}
