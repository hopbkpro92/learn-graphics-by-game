// Learner Renderer, step 24: clean shadows with soft edges, in 30 frames.
#include "helpers.h"
#include "scene.h"

static const uint32_t FRAME_COUNT = 30, FRAMES_IN_FLIGHT = 2;
static const Material STEEL{3.0f, 24}, WOOD{0.06f, 12}, CONCRETE{0.08f, 20};

// Pushes the surfaces in the shadow map a little away from the lamp
static void setDepthBias(VkCommandBuffer cmd) {
    // >>> edit: depth-bias
    // The first number (after cmd) is the same for every surface, the last one grows with its slope. Use 2 and 3.
    vkCmdSetDepthBias(cmd, 0.0f, 0.0f, 0.0f);
    // <<< edit
}

// How the shader reads the shadow map. Outside of the map, the depth is 1, as far away as possible.
static VkSampler createShadowSampler() {
    VkSamplerCreateInfo info{VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO};
    info.addressModeU = info.addressModeV = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_BORDER;
    info.borderColor = VK_BORDER_COLOR_FLOAT_OPAQUE_WHITE;
    // New: the sampler does the comparison. It gives 1 where the point is not deeper than the map, and 0 elsewhere.
    info.compareEnable = VK_TRUE;
    info.compareOp = VK_COMPARE_OP_LESS_OR_EQUAL;
    // >>> edit: shadow-sampler
    // Let the GPU compare with the 4 nearest pixels, and blend the 4 results
    info.magFilter = info.minFilter = VK_FILTER_NEAREST;
    // <<< edit
    VkSampler sampler;
    VK(vkCreateSampler(device, &info, nullptr, &sampler));
    return sampler;
}

// Lesson 15: everything that belongs to one frame, until the GPU has finished it. The shadow map is part of it.
struct Frame {
    VkCommandBuffer cmd;
    VkFence finished;
    Buffer scene, lamp;
    GpuImage color, depth, shadowMap;
    Descriptors fromLamp;
    std::vector<Objects> objects;
    Buffer pixels;
};

static VkPipelineLayout layout;
static VkPipeline pipeline, shadowPipeline;
static Buffer matrices;

static void drawFrame(const Frame& frame, Scene scene, const Camera& camera) {
    VK(vkWaitForFences(device, 1, &frame.finished, VK_TRUE, UINT64_MAX));
    VK(vkResetFences(device, 1, &frame.finished));
    scene.eye = camera.position;
    scene.viewProjection = createProjection() * createView(camera);
    fill(frame.scene, 0, &scene, sizeof(Scene));
    scene.viewProjection = scene.lampMatrix;
    fill(frame.lamp, 0, &scene, sizeof(Scene));

    VkCommandBufferBeginInfo begin{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO};
    begin.flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT;
    VK(vkBeginCommandBuffer(frame.cmd, &begin));
    setDepthBias(frame.cmd);
    drawShadowMap(frame.cmd, frame.shadowMap, shadowPipeline, layout, frame.fromLamp, frame.objects, matrices);
    beginRendering(frame.cmd, frame.color, frame.depth);
    vkCmdBindPipeline(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    for (const Objects& object : frame.objects) {
        vkCmdBindDescriptorSets(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &object.surface.set, 0, nullptr);
        vkCmdPushConstants(frame.cmd, layout, VK_SHADER_STAGE_FRAGMENT_BIT, 0, sizeof(Material), &object.material);
        drawInstances(frame.cmd, object.mesh, matrices, object.firstMatrix, object.count);
    }
    vkCmdEndRendering(frame.cmd);
    copyToBuffer(frame.cmd, frame.color, frame.pixels);
    VK(vkEndCommandBuffer(frame.cmd));

    VkCommandBufferSubmitInfo cmdInfo{VK_STRUCTURE_TYPE_COMMAND_BUFFER_SUBMIT_INFO};
    cmdInfo.commandBuffer = frame.cmd;
    VkSubmitInfo2 submit{VK_STRUCTURE_TYPE_SUBMIT_INFO_2};
    submit.commandBufferInfoCount = 1;
    submit.pCommandBufferInfos = &cmdInfo;
    VK(vkQueueSubmit2(queue, 1, &submit, frame.finished));
}

int main() {
    createDevice();
    Mesh room = createRoom(), marking = createMarking(), crate = createCrate(), barrel = createModelMesh(loadModel("barrel.glb"));
    GpuImage concrete = createTexture(loadImage("concrete.png")), wood = createTexture(loadImage("crate.png"));
    GpuImage steel = createTexture(loadImage("barrel.png")), yellow = createTexture({1, 1, {0xF2, 0xB2, 0x1B, 255}});
    VkSampler sampler = createSampler(), shadowSampler = createShadowSampler();

    // The matrices of everything in the scene, one after another: the room, the crates, and the barrels
    std::vector<glm::mat4> models = {glm::mat4(1)};
    const std::vector<glm::mat4> crates = placeCrates(), barrels = placeBarrels();
    models.insert(models.end(), crates.begin(), crates.end());
    models.insert(models.end(), barrels.begin(), barrels.end());
    matrices = upload(VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, models.data(), models.size() * sizeof(glm::mat4));
    const uint32_t crateCount = uint32_t(crates.size()), barrelCount = uint32_t(barrels.size());

    Scene scene{};
    scene.lights[0] = {{4.2f, 4.2f, 0.8f}, {18.0f, 16.6f, 14.4f}}; // The main lamp
    scene.lights[1] = {{-3.2f, 2.8f, 3.2f}, {0.6f, 2.2f, 5.0f}};   // A blue sign on the left
    scene.lights[2] = {{4.8f, 1.6f, -2.6f}, {5.0f, 1.3f, 0.4f}};   // A red warning light on the right
    scene.lampMatrix = glm::perspective(glm::radians(100.0f), 1.0f, 0.5f, 20.0f)
                     * glm::lookAt(scene.lights[0].position, glm::vec3(-0.5f, 0.0f, -0.8f), glm::vec3(0, 1, 0));

    Frame frames[FRAMES_IN_FLIGHT];
    for (Frame& frame : frames) {
        VkCommandBufferAllocateInfo info{VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO};
        info.commandPool = pool;
        info.commandBufferCount = 1;
        VK(vkAllocateCommandBuffers(device, &info, &frame.cmd));
        VkFenceCreateInfo fenceInfo{VK_STRUCTURE_TYPE_FENCE_CREATE_INFO};
        fenceInfo.flags = VK_FENCE_CREATE_SIGNALED_BIT;
        VK(vkCreateFence(device, &fenceInfo, nullptr, &frame.finished));
        frame.scene = createBuffer(sizeof(Scene), VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, CPU_CAN_WRITE);
        frame.lamp = createBuffer(sizeof(Scene), VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, CPU_CAN_WRITE);
        frame.color = createImage(FORMAT, VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT, VK_IMAGE_ASPECT_COLOR_BIT);
        frame.depth = createImage(DEPTH_FORMAT, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT, VK_IMAGE_ASPECT_DEPTH_BIT);
        frame.shadowMap = createImage(DEPTH_FORMAT, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT | VK_IMAGE_USAGE_SAMPLED_BIT,
                                      VK_IMAGE_ASPECT_DEPTH_BIT, SHADOW_SIZE, SHADOW_SIZE);
        frame.fromLamp = createDescriptors(frame.lamp, concrete, sampler, frame.shadowMap, shadowSampler);
        auto surfaceOf = [&](const GpuImage& texture) { return createDescriptors(frame.scene, texture, sampler, frame.shadowMap, shadowSampler); };
        frame.objects = {
            {room, 0, 1, surfaceOf(concrete), CONCRETE},
            {marking, 0, 1, surfaceOf(yellow), CONCRETE},
            {crate, 1, crateCount, surfaceOf(wood), WOOD},
            {barrel, 1 + crateCount, barrelCount, surfaceOf(steel), STEEL},
        };
        frame.pixels = createBuffer(W * H * 4, VK_BUFFER_USAGE_TRANSFER_DST_BIT, CPU_CAN_WRITE);
    }
    layout = createLayout(frames[0].fromLamp.setLayout);
    pipeline = createPipeline(layout, describeVertexInput());
    shadowPipeline = createPipeline(layout, describeVertexInput(), true);

    for (uint32_t number = 0; number < FRAME_COUNT; number++)
        drawFrame(frames[number % FRAMES_IN_FLIGHT], scene, cameraAt(float(number) / (FRAME_COUNT - 1)));

    VK(vkDeviceWaitIdle(device)); // The last frames may still be running
    for (VkPipeline p : {shadowPipeline, pipeline}) vkDestroyPipeline(device, p, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    for (const Frame& frame : frames) {
        for (const Objects& object : frame.objects) destroy(object.surface);
        destroy(frame.fromLamp);
        for (const GpuImage& image : {frame.shadowMap, frame.depth, frame.color}) destroy(image);
        for (const Buffer& buffer : {frame.pixels, frame.lamp, frame.scene}) destroy(buffer);
        vkDestroyFence(device, frame.finished, nullptr);
    }
    destroy(matrices);
    for (VkSampler s : {shadowSampler, sampler}) vkDestroySampler(device, s, nullptr);
    for (const GpuImage& image : {yellow, steel, wood, concrete}) destroy(image);
    for (const Mesh& mesh : {barrel, crate, marking, room}) destroy(mesh);
    destroyDevice();
}
