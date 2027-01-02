// Learner Renderer, step 23: the main lamp casts shadows.
#include "helpers.h"
#include "scene.h"

// Lesson 22: 32 bytes, as in the shader
struct Light { alignas(16) glm::vec3 position; alignas(16) glm::vec3 color; };

// What the shaders need to know about the whole picture
struct Scene {
    glm::mat4 viewProjection;
    glm::mat4 lampMatrix; // New: the same for a camera that hangs where the main lamp is
    glm::vec3 eye; // Where the camera is
    Light lights[3];
};

static const Material STEEL{3.0f, 24}, WOOD{0.06f, 12}, CONCRETE{0.08f, 20};

// Copies of one mesh, which are all made of the same material
struct Objects { Mesh mesh; uint32_t firstMatrix, count; Descriptors surface; Material material; };

// Draws the scene from the lamp into `shadowMap`, and then lets the fragment shader read it
static void drawShadowMap(VkCommandBuffer cmd, const GpuImage& shadowMap, VkPipeline pipeline, VkPipelineLayout layout,
                          const Descriptors& fromLamp, const std::vector<Objects>& scene, const Buffer& matrices) {
    barrier(cmd, shadowMap.image, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_DEPTH_ATTACHMENT_OPTIMAL,
            VK_PIPELINE_STAGE_2_NONE, VK_ACCESS_2_NONE,
            DEPTH_TESTS, VK_ACCESS_2_DEPTH_STENCIL_ATTACHMENT_READ_BIT | VK_ACCESS_2_DEPTH_STENCIL_ATTACHMENT_WRITE_BIT,
            VK_IMAGE_ASPECT_DEPTH_BIT);
    vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &fromLamp.set, 0, nullptr);
    vkCmdSetDepthBias(cmd, 2.0f, 0.0f, 3.0f); // Lesson 24 explains this line
    // >>> edit: shadow-pass
    // 1. Begin rendering into shadowMap.view only, without a color attachment. The area is SHADOW_SIZE x SHADOW_SIZE.
    //    Clear the depth to 1, and keep the result: this time, you need it afterwards.
    // 2. For each `object` in `scene`: drawInstances(cmd, object.mesh, matrices, object.firstMatrix, object.count)
    // 3. End rendering
    // <<< edit

    // >>> edit: shadow-barrier
    // The fragment shader may only read the map after the depth tests (DEPTH_TESTS) have written it.
    // Use barrier(), as above. The new layout is VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL.
    // <<< edit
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
    GpuImage shadowMap = createImage(DEPTH_FORMAT, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT | VK_IMAGE_USAGE_SAMPLED_BIT,
                                     VK_IMAGE_ASPECT_DEPTH_BIT, SHADOW_SIZE, SHADOW_SIZE);
    VkSampler sampler = createSampler(), shadowSampler = createShadowSampler();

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
    scene.eye = camera.position;
    scene.lights[0] = {{4.2f, 4.2f, 0.8f}, {18.0f, 16.6f, 14.4f}}; // The main lamp now hangs on the right, so that you can see the shadows
    scene.lights[1] = {{-3.2f, 2.8f, 3.2f}, {0.6f, 2.2f, 5.0f}};   // A blue sign on the left
    scene.lights[2] = {{4.8f, 1.6f, -2.6f}, {5.0f, 1.3f, 0.4f}};   // A red warning light on the right
    // The lamp looks down at the boxes. It sees 100 degrees, everything between 0.5 and 20 meters away.
    scene.lampMatrix = glm::perspective(glm::radians(100.0f), 1.0f, 0.5f, 20.0f)
                     * glm::lookAt(scene.lights[0].position, glm::vec3(-0.5f, 0.0f, -0.8f), glm::vec3(0, 1, 0));
    // Two uniform buffers: for the shadow map, the camera is where the lamp is
    Buffer lampBuffer = createBuffer(sizeof(Scene), VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, CPU_CAN_WRITE);
    scene.viewProjection = scene.lampMatrix;
    fill(lampBuffer, 0, &scene, sizeof(Scene));
    Buffer sceneBuffer = createBuffer(sizeof(Scene), VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, CPU_CAN_WRITE);
    scene.viewProjection = createProjection() * createView(camera);
    fill(sceneBuffer, 0, &scene, sizeof(Scene));
    auto surfaceOf = [&](const GpuImage& texture) { return createDescriptors(sceneBuffer, texture, sampler, shadowMap, shadowSampler); };
    const std::vector<Objects> objects = {
        {room, 0, 1, surfaceOf(concrete), CONCRETE},
        {marking, 0, 1, surfaceOf(yellow), CONCRETE},
        {crate, 1, uint32_t(crates.size()), surfaceOf(wood), WOOD},
        {barrel, firstBarrel, uint32_t(barrels.size()), surfaceOf(steel), STEEL},
    };
    Descriptors fromLamp = createDescriptors(lampBuffer, concrete, sampler, shadowMap, shadowSampler); // Only uses the buffer
    VkPipelineLayout layout = createLayout(fromLamp.setLayout);
    VkPipeline pipeline = createPipeline(layout, describeVertexInput()), shadowPipeline = createPipeline(layout, describeVertexInput(), true);

    VkCommandBuffer cmd = beginCommands();
    drawShadowMap(cmd, shadowMap, shadowPipeline, layout, fromLamp, objects, modelBuffer);
    beginRendering(cmd, color, depth);
    vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    for (const Objects& object : objects) {
        vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &object.surface.set, 0, nullptr);
        vkCmdPushConstants(cmd, layout, VK_SHADER_STAGE_FRAGMENT_BIT, 0, sizeof(Material), &object.material);
        drawInstances(cmd, object.mesh, modelBuffer, object.firstMatrix, object.count);
    }
    vkCmdEndRendering(cmd);
    Buffer pixels = createBuffer(W * H * 4, VK_BUFFER_USAGE_TRANSFER_DST_BIT, CPU_CAN_WRITE);
    copyToBuffer(cmd, color, pixels);
    submitAndWait(cmd);

    destroy(pixels);
    vkDestroyPipeline(device, shadowPipeline, nullptr);
    vkDestroyPipeline(device, pipeline, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    destroy(fromLamp);
    for (const Objects& object : objects) { destroy(object.surface); destroy(object.mesh); }
    for (const Buffer& buffer : {sceneBuffer, lampBuffer, modelBuffer}) destroy(buffer);
    for (VkSampler s : {shadowSampler, sampler}) vkDestroySampler(device, s, nullptr);
    for (const GpuImage& image : {shadowMap, yellow, steel, wood, concrete, depth, color}) destroy(image);
    destroyDevice();
}
