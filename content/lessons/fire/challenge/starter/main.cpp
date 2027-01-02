// Learner Renderer, step 28: a fire that never goes out, and lights the warehouse.
#include "warehouse.h"

static const uint32_t COUNT = 10000;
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
    // >>> edit: flicker
    // Its brightness is 1, plus two waves that do not fit together:
    // 0.2 times the sine of 17 * time, and 0.15 times the sine of 31 * time
    return color;
    // <<< edit
}

// Lesson 27: the sparks are added to the picture
static VkPipeline createFirePipeline(VkPipelineLayout layout) {
    PipelineSettings settings;
    settings.shader = "particles.spv";
    settings.colorTarget.blendEnable = VK_TRUE;
    settings.colorTarget.srcColorBlendFactor = VK_BLEND_FACTOR_ONE;
    settings.colorTarget.dstColorBlendFactor = VK_BLEND_FACTOR_ONE;
    settings.depth.depthWriteEnable = VK_FALSE;
    return createPipeline(layout, settings);
}

int main() {
    createDevice();
    Warehouse warehouse = createWarehouse();
    Buffer particles = createParticles();
    Descriptors descriptors = createDescriptors({storageBuffer(particles, VK_SHADER_STAGE_COMPUTE_BIT),
                                                 storageBuffer(particles, VK_SHADER_STAGE_VERTEX_BIT)});
    const VkShaderStageFlags STAGES = VK_SHADER_STAGE_COMPUTE_BIT | VK_SHADER_STAGE_VERTEX_BIT;
    VkPipelineLayout layout = createLayout(descriptors.setLayout, STAGES, sizeof(Constants));
    VkPipeline compute = createComputePipeline(layout, "particles.spv");
    VkPipeline fire = createFirePipeline(layout);

    for (uint32_t number = 0; number < FRAME_COUNT; number++) {
        const Frame& frame = warehouse.frames[number % FRAMES_IN_FLIGHT];
        VkCommandBuffer cmd = frame.cmd;
        beginFrame(frame);

        const Camera camera = cameraAt(float(number) / (FRAME_COUNT - 1));
        const glm::mat4 view = createView(camera);
        Constants constants{createProjection() * view};
        constants.right = {view[0][0], view[1][0], view[2][0]};
        constants.up = {view[0][1], view[1][1], view[2][1]};

        // Lesson 26: one step for each frame. Before the first frame, WARM_UP more, and each one waits for the one before.
        vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, compute);
        vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, layout, 0, 1, &descriptors.set, 0, nullptr);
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
        vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, fire);
        vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &descriptors.set, 0, nullptr);
        vkCmdPushConstants(cmd, layout, STAGES, 0, sizeof(Constants), &constants); // Drawing the warehouse has changed them
        vkCmdDraw(cmd, 6, COUNT, 0, 0);
        vkCmdEndRendering(cmd);
        endFrame(frame);
    }

    VK(vkDeviceWaitIdle(device));
    for (VkPipeline pipeline : {fire, compute}) vkDestroyPipeline(device, pipeline, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    destroy(descriptors);
    destroy(particles);
    destroy(warehouse);
    destroyDevice();
}
