// Learner Renderer, step 29: smoke rises from the fire. This completes the scene.
#include "warehouse.h"

static const uint32_t FIRE_COUNT = 10000, SMOKE_COUNT = 300; // In one buffer: first the fire, then the smoke
static const uint32_t COUNT = FIRE_COUNT + SMOKE_COUNT;
static const uint32_t WARM_UP = 90; // The fire has been burning for 3 seconds before the first frame

// 32 bytes, in the same order as in the shader
struct Particle { glm::vec3 position; float age; glm::vec3 velocity; float lifetime; };
// What the shaders need to know about this frame
struct Constants { glm::mat4 viewProjection; glm::vec3 right; uint32_t frame; glm::vec3 up; float unused; };

// The particles begin below the floor. They end one after another, and then the shader lets them start in the drum.
static Buffer createParticles() {
    std::vector<Particle> start(COUNT);
    for (uint32_t i = 0; i < COUNT; i++) start[i] = {{0, -9, 0}, 0, {0, 0, 0}, 2.5f * float(i % 97) / 97};
    return upload(VK_BUFFER_USAGE_STORAGE_BUFFER_BIT, start.data(), COUNT * sizeof(Particle));
}

// The light of the fire. `time` is in seconds.
static glm::vec3 fireLight(float time) {
    const glm::vec3 color(9.0f, 3.4f, 0.8f);
    float flicker = 1 + 0.2f * std::sin(time * 17) + 0.15f * std::sin(time * 31);
    return color * flicker;
}

// Lesson 27: fire adds its light to the picture
static VkPipeline createFirePipeline(VkPipelineLayout layout) {
    PipelineSettings settings;
    settings.shader = "particles.spv";
    settings.colorTarget.blendEnable = VK_TRUE;
    settings.colorTarget.srcColorBlendFactor = VK_BLEND_FACTOR_ONE;
    settings.colorTarget.dstColorBlendFactor = VK_BLEND_FACTOR_ONE;
    settings.depth.depthWriteEnable = VK_FALSE;
    return createPipeline(layout, settings);
}

// Smoke covers what is behind it
static VkPipeline createSmokePipeline(VkPipelineLayout layout) {
    PipelineSettings settings;
    settings.shader = "smoke.spv";
    settings.colorTarget.blendEnable = VK_TRUE;
    settings.depth.depthWriteEnable = VK_FALSE;
    // >>> edit: smoke-blending
    // settings.colorTarget: alpha says how much of the new color is used. The rest comes from the old one.
    // <<< edit
    return createPipeline(layout, settings);
}

// The warehouse is finished. From now on, shaders may read its depth, and the depth test still works.
static void letShadersReadDepth(const Frame& frame) {
    // >>> edit: depth-barrier
    // barrier(frame.cmd, frame.depth.image, old layout, new layout,
    //         stages that wrote the depth, how, stages that use it now, how,
    //         VK_IMAGE_ASPECT_DEPTH_BIT);
    // The new layout is VK_IMAGE_LAYOUT_DEPTH_READ_ONLY_OPTIMAL. Two kinds of stages use the depth now:
    // DEPTH_TESTS (see helpers.h), and the fragment shader of the smoke.
    // <<< edit
}

// Continues to draw into the same picture: nothing is cleared, and nothing writes depth
static void continueRendering(const Frame& frame) {
    barrier(frame.cmd, frame.color.image, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL,
            VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT, VK_ACCESS_2_COLOR_ATTACHMENT_WRITE_BIT,
            VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT, VK_ACCESS_2_COLOR_ATTACHMENT_READ_BIT | VK_ACCESS_2_COLOR_ATTACHMENT_WRITE_BIT);
    VkRenderingAttachmentInfo color{VK_STRUCTURE_TYPE_RENDERING_ATTACHMENT_INFO};
    color.imageView = frame.color.view;
    color.imageLayout = VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL;
    color.loadOp = VK_ATTACHMENT_LOAD_OP_LOAD;
    color.storeOp = VK_ATTACHMENT_STORE_OP_STORE;
    VkRenderingAttachmentInfo depth{VK_STRUCTURE_TYPE_RENDERING_ATTACHMENT_INFO};
    depth.imageView = frame.depth.view;
    depth.imageLayout = VK_IMAGE_LAYOUT_DEPTH_READ_ONLY_OPTIMAL;
    depth.loadOp = VK_ATTACHMENT_LOAD_OP_LOAD;
    depth.storeOp = VK_ATTACHMENT_STORE_OP_NONE;
    VkRenderingInfo rendering{VK_STRUCTURE_TYPE_RENDERING_INFO};
    rendering.renderArea = {{0, 0}, {W, H}};
    rendering.layerCount = 1;
    rendering.colorAttachmentCount = 1;
    rendering.pColorAttachments = &color;
    rendering.pDepthAttachment = &depth;
    vkCmdBeginRendering(frame.cmd, &rendering);
}

int main() {
    createDevice();
    Warehouse warehouse = createWarehouse();
    Buffer particles = createParticles();
    Descriptors sets[FRAMES_IN_FLIGHT]; // Each frame has its own depth image
    for (uint32_t i = 0; i < FRAMES_IN_FLIGHT; i++) {
        sets[i] = createDescriptors({storageBuffer(particles, VK_SHADER_STAGE_COMPUTE_BIT), storageBuffer(particles, VK_SHADER_STAGE_VERTEX_BIT),
                                     texture(warehouse.frames[i].depth, warehouse.sampler, VK_IMAGE_LAYOUT_DEPTH_READ_ONLY_OPTIMAL)});
    }
    const VkShaderStageFlags STAGES = VK_SHADER_STAGE_COMPUTE_BIT | VK_SHADER_STAGE_VERTEX_BIT;
    VkPipelineLayout layout = createLayout(sets[0].setLayout, STAGES, sizeof(Constants));
    VkPipeline compute = createComputePipeline(layout, "particles.spv");
    VkPipeline fire = createFirePipeline(layout), smoke = createSmokePipeline(layout);

    for (uint32_t number = 0; number < FRAME_COUNT; number++) {
        const Frame& frame = warehouse.frames[number % FRAMES_IN_FLIGHT];
        const VkDescriptorSet set = sets[number % FRAMES_IN_FLIGHT].set;
        VkCommandBuffer cmd = frame.cmd;
        beginFrame(frame);

        const Camera camera = cameraAt(float(number) / (FRAME_COUNT - 1));
        const glm::mat4 view = createView(camera);
        Constants constants{createProjection() * view};
        constants.right = {view[0][0], view[1][0], view[2][0]};
        constants.up = {view[0][1], view[1][1], view[2][1]};

        // Lesson 26: one step for each frame. Before the first frame, WARM_UP more, and each one waits for the one before.
        vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, compute);
        vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, layout, 0, 1, &set, 0, nullptr);
        for (uint32_t step = number == 0 ? 0 : WARM_UP; step <= WARM_UP; step++) {
            constants.frame = number + step;
            vkCmdPushConstants(cmd, layout, STAGES, 0, sizeof(Constants), &constants);
            memoryBarrier(cmd, VK_PIPELINE_STAGE_2_COMPUTE_SHADER_BIT | VK_PIPELINE_STAGE_2_VERTEX_SHADER_BIT, VK_ACCESS_2_SHADER_STORAGE_WRITE_BIT,
                          VK_PIPELINE_STAGE_2_COMPUTE_SHADER_BIT, VK_ACCESS_2_SHADER_STORAGE_READ_BIT | VK_ACCESS_2_SHADER_STORAGE_WRITE_BIT);
            vkCmdDispatch(cmd, (COUNT + 63) / 64, 1, 1);
        }
        memoryBarrier(cmd, VK_PIPELINE_STAGE_2_COMPUTE_SHADER_BIT, VK_ACCESS_2_SHADER_STORAGE_WRITE_BIT,
                      VK_PIPELINE_STAGE_2_VERTEX_SHADER_BIT, VK_ACCESS_2_SHADER_STORAGE_READ_BIT);

        drawWarehouse(warehouse, frame, camera, fireLight(float(number) / 30));
        vkCmdEndRendering(cmd);
        letShadersReadDepth(frame);
        continueRendering(frame);
        vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &set, 0, nullptr);
        vkCmdPushConstants(cmd, layout, STAGES, 0, sizeof(Constants), &constants); // Drawing the warehouse has changed them
        vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, smoke);
        vkCmdDraw(cmd, 6, SMOKE_COUNT, 0, FIRE_COUNT); // The smoke begins after the fire
        vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, fire);
        vkCmdDraw(cmd, 6, FIRE_COUNT, 0, 0);
        vkCmdEndRendering(cmd);
        endFrame(frame);
    }

    VK(vkDeviceWaitIdle(device));
    for (VkPipeline pipeline : {smoke, fire, compute}) vkDestroyPipeline(device, pipeline, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    for (const Descriptors& set : sets) destroy(set);
    destroy(particles);
    destroy(warehouse);
    destroyDevice();
}
