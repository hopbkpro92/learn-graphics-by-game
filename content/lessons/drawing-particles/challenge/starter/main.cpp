// Learner Renderer, step 27: the sparks fly out of an open steel drum in the warehouse, and glow.
#include "warehouse.h"

static const uint32_t COUNT = 10000;

// 32 bytes, in the same order as in the shader
struct Particle { glm::vec3 position; float age; glm::vec3 velocity; float lifetime; };
// What the shaders need to know about the camera
struct Constants { glm::mat4 viewProjection; glm::vec3 right; float unused1; glm::vec3 up; float unused2; };

// Lesson 26: all particles wait inside of the drum for their start
static Buffer createParticles() {
    std::mt19937 numbers(27); // The same numbers in every Run
    auto random = [&](float low, float high) { return low + (high - low) * (float(numbers()) / 4294967296.0f); };
    std::vector<Particle> start(COUNT);
    for (Particle& p : start) {
        glm::vec2 side;
        do side = {random(-1, 1), random(-1, 1)}; while (glm::length(side) > 1);
        p.position = FIRE_DRUM + glm::vec3(side.x * 0.25f, 1.0f, side.y * 0.25f);
        p.velocity = {side.x * 0.9f, random(0.7f, 1) * (4.6f - 1.6f * glm::length(side)), side.y * 0.9f};
        p.age = random(-0.6f, 0);
        p.lifetime = random(0.6f, 1.1f);
    }
    return upload(VK_BUFFER_USAGE_STORAGE_BUFFER_BIT, start.data(), COUNT * sizeof(Particle));
}

static VkPipeline createSparkPipeline(VkPipelineLayout layout) {
    PipelineSettings settings; // See helpers.h. They start out right for solid objects.
    settings.shader = "particles.spv";
    // >>> edit: blending
    // settings.colorTarget: switch blending on, and add the color of the spark to what is already in the picture
    // settings.depth: the sparks are still hidden behind crates, but must not hide each other
    // <<< edit
    return createPipeline(layout, settings);
}

int main() {
    createDevice();
    Warehouse warehouse = createWarehouse();
    Buffer particles = createParticles();
    Descriptors descriptors = createDescriptors({storageBuffer(particles, VK_SHADER_STAGE_COMPUTE_BIT),
                                                 storageBuffer(particles, VK_SHADER_STAGE_VERTEX_BIT)});
    VkPipelineLayout layout = createLayout(descriptors.setLayout, VK_SHADER_STAGE_VERTEX_BIT, sizeof(Constants));
    VkPipeline compute = createComputePipeline(layout, "particles.spv");
    VkPipeline sparks = createSparkPipeline(layout);

    for (uint32_t number = 0; number < FRAME_COUNT; number++) {
        const Frame& frame = warehouse.frames[number % FRAMES_IN_FLIGHT];
        VkCommandBuffer cmd = frame.cmd;
        beginFrame(frame);

        // Lesson 26: move the particles, once the last frame no longer uses them
        memoryBarrier(cmd, VK_PIPELINE_STAGE_2_COMPUTE_SHADER_BIT | VK_PIPELINE_STAGE_2_VERTEX_SHADER_BIT, VK_ACCESS_2_SHADER_STORAGE_WRITE_BIT,
                      VK_PIPELINE_STAGE_2_COMPUTE_SHADER_BIT, VK_ACCESS_2_SHADER_STORAGE_READ_BIT | VK_ACCESS_2_SHADER_STORAGE_WRITE_BIT);
        vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, compute);
        vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, layout, 0, 1, &descriptors.set, 0, nullptr);
        vkCmdDispatch(cmd, (COUNT + 63) / 64, 1, 1);
        // >>> edit: barrier
        // This time there is no vertex buffer: the vertex shader itself reads the particles
        // <<< edit

        // Solid objects first. This leaves the rendering open, so that you can draw more into the same picture.
        const Camera camera = cameraAt(float(number) / (FRAME_COUNT - 1));
        drawWarehouse(warehouse, frame, camera, glm::vec3(0));

        // Then the sparks: two triangles for each one
        const glm::mat4 view = createView(camera);
        Constants constants{createProjection() * view};
        constants.right = {view[0][0], view[1][0], view[2][0]}; // The rows of the view matrix are the directions of the camera
        constants.up = {view[0][1], view[1][1], view[2][1]};
        vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, sparks);
        vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &descriptors.set, 0, nullptr);
        vkCmdPushConstants(cmd, layout, VK_SHADER_STAGE_VERTEX_BIT, 0, sizeof(Constants), &constants);
        vkCmdDraw(cmd, 6, COUNT, 0, 0);
        vkCmdEndRendering(cmd);
        endFrame(frame);
    }

    VK(vkDeviceWaitIdle(device));
    for (VkPipeline pipeline : {sparks, compute}) vkDestroyPipeline(device, pipeline, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    destroy(descriptors);
    destroy(particles);
    destroy(warehouse);
    destroyDevice();
}
