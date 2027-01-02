// Learner Renderer, step 26: 10,000 sparks, moved by a compute shader. 30 frames make up one second.
#include "helpers.h"

static const uint32_t COUNT = 10000;

// 32 bytes, in the same order as in the shader
struct Particle {
    float position[3];
    float age; // In seconds. Below 0, the particle is still waiting for its start.
    float velocity[3]; // In meters per second
    float lifetime; // For Lesson 28
};

// Lesson 10: all particles start in the same place, each with its own speed. After this, only the GPU touches them.
static Buffer createParticles() {
    std::mt19937 numbers(26); // The same numbers in every Run
    auto random = [&](float low, float high) { return low + (high - low) * (float(numbers()) / 4294967296.0f); };
    std::vector<Particle> start(COUNT);
    for (Particle& p : start) {
        do { // Somewhere in a circle: sideways speed, seen from above
            p.velocity[0] = random(-1, 1);
            p.velocity[2] = random(-1, 1);
        } while (p.velocity[0] * p.velocity[0] + p.velocity[2] * p.velocity[2] > 1);
        float outward = p.velocity[0] * p.velocity[0] + p.velocity[2] * p.velocity[2];
        p.velocity[1] = random(0.7f, 1) * (4.8f - 1.6f * outward); // The middle flies highest
        for (int i = 0; i < 3; i++) p.position[i] = 0;
        p.age = random(-0.5f, 0);
        p.lifetime = 1;
    }
    // STORAGE: for the compute shader. VERTEX: to draw them.
    return upload(VK_BUFFER_USAGE_STORAGE_BUFFER_BIT | VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, start.data(), COUNT * sizeof(Particle));
}

int main() {
    createDevice();
    Buffer particles = createParticles();
    Descriptors descriptors = createDescriptors({storageBuffer(particles, VK_SHADER_STAGE_COMPUTE_BIT)});
    VkPipelineLayout layout = createLayout(descriptors.setLayout);
    VkPipeline compute = createComputePipeline(layout, "particles.spv");
    VkPipeline points = createPointPipeline(layout, "particles.spv", sizeof(Particle), offsetof(Particle, velocity));
    Frame frames[FRAMES_IN_FLIGHT];
    for (Frame& frame : frames) frame = createFrame();

    for (uint32_t number = 0; number < FRAME_COUNT; number++) {
        const Frame& frame = frames[number % FRAMES_IN_FLIGHT];
        VkCommandBuffer cmd = beginFrame(frame);

        // All frames share one buffer: first wait until the last frame has moved and drawn the particles
        memoryBarrier(cmd, VK_PIPELINE_STAGE_2_COMPUTE_SHADER_BIT | VK_PIPELINE_STAGE_2_VERTEX_INPUT_BIT, VK_ACCESS_2_SHADER_STORAGE_WRITE_BIT,
                      VK_PIPELINE_STAGE_2_COMPUTE_SHADER_BIT, VK_ACCESS_2_SHADER_STORAGE_READ_BIT | VK_ACCESS_2_SHADER_STORAGE_WRITE_BIT);
        vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, compute);
        vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, layout, 0, 1, &descriptors.set, 0, nullptr);
        // >>> edit: dispatch
        // One workgroup moves 64 particles. No particle may be left out.
        vkCmdDispatch(cmd, 1, 1, 1);
        // <<< edit
        // >>> edit: barrier
        // memoryBarrier(cmd, stage that writes, how it writes, stage that reads, how it reads);
        // <<< edit

        beginRendering(frame);
        vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, points);
        VkDeviceSize offset = 0;
        vkCmdBindVertexBuffers(cmd, 0, 1, &particles.buffer, &offset);
        vkCmdDraw(cmd, COUNT, 1, 0, 0);
        vkCmdEndRendering(cmd);
        endFrame(frame);
    }

    VK(vkDeviceWaitIdle(device));
    for (const Frame& frame : frames) destroy(frame);
    for (VkPipeline pipeline : {points, compute}) vkDestroyPipeline(device, pipeline, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    destroy(descriptors);
    destroy(particles);
    destroyDevice();
}
