// The warehouse of Lessons 17 to 24, with its lamps and shadows. You can read this file, but not change it.
#pragma once
#include "helpers.h"
#include "scene.h"

static const uint32_t FRAME_COUNT = 30, FRAMES_IN_FLIGHT = 2;
static const Material STEEL{3.0f, 24}, WOOD{0.06f, 12}, CONCRETE{0.08f, 20};

// Lesson 15: everything that belongs to one frame, until the GPU has finished it
struct Frame {
    VkCommandBuffer cmd;
    VkFence finished;
    Buffer scene, lamp;
    GpuImage color, depth, shadowMap;
    Descriptors fromLamp;
    std::vector<Objects> objects;
    Buffer pixels;
};

struct Warehouse {
    Mesh room, marking, crate, barrel, openBarrel;
    GpuImage concrete, wood, steel, yellow;
    VkSampler sampler, shadowSampler;
    Buffer matrices;
    Frame frames[FRAMES_IN_FLIGHT];
    VkPipelineLayout layout;
    VkPipeline pipeline, shadowPipeline;
    Scene scene{};
};

// Lesson 24: compares with the 4 nearest pixels of the shadow map, and blends the results
inline VkSampler createShadowSampler() {
    VkSamplerCreateInfo info{VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO};
    info.addressModeU = info.addressModeV = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_BORDER;
    info.borderColor = VK_BORDER_COLOR_FLOAT_OPAQUE_WHITE;
    info.compareEnable = VK_TRUE;
    info.compareOp = VK_COMPARE_OP_LESS_OR_EQUAL;
    info.magFilter = info.minFilter = VK_FILTER_LINEAR;
    VkSampler sampler;
    VK(vkCreateSampler(device, &info, nullptr, &sampler));
    return sampler;
}

inline Warehouse createWarehouse() {
    Warehouse w;
    w.room = createRoom();
    w.marking = createMarking();
    w.crate = createCrate();
    w.barrel = createModelMesh(loadModel("barrel.glb"));
    w.openBarrel = createModelMesh(loadModel("open-barrel.glb"));
    w.concrete = createTexture(loadImage("concrete.png"));
    w.wood = createTexture(loadImage("crate.png"));
    w.steel = createTexture(loadImage("barrel.png"));
    w.yellow = createTexture({1, 1, {0xF2, 0xB2, 0x1B, 255}});
    w.sampler = createSampler();
    w.shadowSampler = createShadowSampler();

    // The matrices of everything in the scene, one after another: the room, the crates, the barrels, and the open drum
    std::vector<glm::mat4> models = {glm::mat4(1)};
    const std::vector<glm::mat4> crates = placeCrates(), barrels = placeBarrels();
    models.insert(models.end(), crates.begin(), crates.end());
    models.insert(models.end(), barrels.begin(), barrels.end());
    models.push_back(glm::translate(glm::mat4(1), FIRE_DRUM));
    w.matrices = upload(VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, models.data(), models.size() * sizeof(glm::mat4));
    const uint32_t crateCount = uint32_t(crates.size()), barrelCount = uint32_t(barrels.size());

    w.scene.lights[0] = {{4.2f, 4.2f, 0.8f}, {7.0f, 6.8f, 6.6f}};    // The main lamp
    w.scene.lights[1] = {{-3.2f, 2.8f, 3.2f}, {0.6f, 2.2f, 5.0f}};   // A blue sign on the left
    w.scene.lights[2] = {FIRE_DRUM + glm::vec3(0, 1.6f, 0), {0, 0, 0}}; // The fire
    w.scene.lampMatrix = glm::perspective(glm::radians(100.0f), 1.0f, 0.5f, 20.0f)
                       * glm::lookAt(w.scene.lights[0].position, glm::vec3(-0.5f, 0.0f, -0.8f), glm::vec3(0, 1, 0));

    for (Frame& frame : w.frames) {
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
        frame.depth = createImage(DEPTH_FORMAT, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT | VK_IMAGE_USAGE_SAMPLED_BIT, VK_IMAGE_ASPECT_DEPTH_BIT);
        frame.shadowMap = createImage(DEPTH_FORMAT, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT | VK_IMAGE_USAGE_SAMPLED_BIT,
                                      VK_IMAGE_ASPECT_DEPTH_BIT, SHADOW_SIZE, SHADOW_SIZE);
        auto describe = [&](const Buffer& scene, const GpuImage& surface) {
            return createDescriptors({uniformBuffer(scene, VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT),
                                      texture(surface, w.sampler), texture(frame.shadowMap, w.shadowSampler)});
        };
        frame.fromLamp = describe(frame.lamp, w.concrete);
        frame.objects = {
            {w.room, 0, 1, describe(frame.scene, w.concrete), CONCRETE},
            {w.marking, 0, 1, describe(frame.scene, w.yellow), CONCRETE},
            {w.crate, 1, crateCount, describe(frame.scene, w.wood), WOOD},
            {w.barrel, 1 + crateCount, barrelCount, describe(frame.scene, w.steel), STEEL},
            {w.openBarrel, 1 + crateCount + barrelCount, 1, describe(frame.scene, w.steel), STEEL},
        };
        frame.pixels = createBuffer(W * H * 4, VK_BUFFER_USAGE_TRANSFER_DST_BIT, CPU_CAN_WRITE);
    }
    w.layout = createLayout(w.frames[0].fromLamp.setLayout, VK_SHADER_STAGE_FRAGMENT_BIT, sizeof(Material));
    PipelineSettings settings;
    settings.input = describeVertexInput();
    w.pipeline = createPipeline(w.layout, settings);
    settings.forShadowMap = true;
    w.shadowPipeline = createPipeline(w.layout, settings);
    return w;
}

// Lesson 15: waits until the GPU has finished what used this frame before, and starts to record it again
inline void beginFrame(const Frame& frame) {
    VK(vkWaitForFences(device, 1, &frame.finished, VK_TRUE, UINT64_MAX));
    VK(vkResetFences(device, 1, &frame.finished));
    VkCommandBufferBeginInfo begin{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO};
    begin.flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT;
    VK(vkBeginCommandBuffer(frame.cmd, &begin));
}

// Draws the shadow map, and then the warehouse. Afterwards you can draw more into the picture, until vkCmdEndRendering.
inline void drawWarehouse(const Warehouse& w, const Frame& frame, const Camera& camera, glm::vec3 fireLight) {
    Scene scene = w.scene;
    scene.eye = camera.position;
    scene.lights[2].color = fireLight;
    scene.viewProjection = createProjection() * createView(camera);
    fill(frame.scene, 0, &scene, sizeof(Scene));
    scene.viewProjection = scene.lampMatrix;
    fill(frame.lamp, 0, &scene, sizeof(Scene));

    vkCmdSetDepthBias(frame.cmd, 2.0f, 0.0f, 3.0f);
    drawShadowMap(frame.cmd, frame.shadowMap, w.shadowPipeline, w.layout, frame.fromLamp, frame.objects, w.matrices);
    beginRendering(frame.cmd, frame.color, frame.depth);
    vkCmdBindPipeline(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, w.pipeline);
    for (const Objects& object : frame.objects) {
        vkCmdBindDescriptorSets(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, w.layout, 0, 1, &object.surface.set, 0, nullptr);
        vkCmdPushConstants(frame.cmd, w.layout, VK_SHADER_STAGE_FRAGMENT_BIT, 0, sizeof(Material), &object.material);
        drawInstances(frame.cmd, object.mesh, w.matrices, object.firstMatrix, object.count);
    }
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

inline void destroy(const Warehouse& w) {
    for (VkPipeline p : {w.shadowPipeline, w.pipeline}) vkDestroyPipeline(device, p, nullptr);
    vkDestroyPipelineLayout(device, w.layout, nullptr);
    for (const Frame& frame : w.frames) {
        for (const Objects& object : frame.objects) destroy(object.surface);
        destroy(frame.fromLamp);
        for (const GpuImage& image : {frame.shadowMap, frame.depth, frame.color}) destroy(image);
        for (const Buffer& buffer : {frame.pixels, frame.lamp, frame.scene}) destroy(buffer);
        vkDestroyFence(device, frame.finished, nullptr);
    }
    destroy(w.matrices);
    for (VkSampler s : {w.shadowSampler, w.sampler}) vkDestroySampler(device, s, nullptr);
    for (const GpuImage& image : {w.yellow, w.steel, w.wood, w.concrete}) destroy(image);
    for (const Mesh& mesh : {w.openBarrel, w.barrel, w.crate, w.marking, w.room}) destroy(mesh);
}
