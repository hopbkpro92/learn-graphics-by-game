// Learner Renderer, step 15: 30 frames of a turning cube. The CPU prepares one frame while the GPU draws the one before.
#include "helpers.h"

static const uint32_t FRAME_COUNT = 30, FRAMES_IN_FLIGHT = 2;

// The GPU only reads these, so all frames can share them
static Mesh cube, ground;
static VkPipelineLayout layout;
static VkPipeline pipeline;

// Everything that belongs to one frame, until the GPU has finished it
struct Frame {
    VkCommandBuffer cmd;
    VkFence finished;
    Buffer scene;
    Descriptors descriptors;
    GpuImage color, depth;
    Buffer pixels;
};

static Frame createFrame(const GpuImage& texture, VkSampler sampler) {
    Frame frame;
    VkCommandBufferAllocateInfo info{VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO};
    info.commandPool = pool;
    info.commandBufferCount = 1;
    VK(vkAllocateCommandBuffers(device, &info, &frame.cmd));
    // Created as already finished, because the first wait has nothing to wait for
    VkFenceCreateInfo fenceInfo{VK_STRUCTURE_TYPE_FENCE_CREATE_INFO};
    fenceInfo.flags = VK_FENCE_CREATE_SIGNALED_BIT;
    VK(vkCreateFence(device, &fenceInfo, nullptr, &frame.finished));
    frame.scene = createBuffer(sizeof(Scene), VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, CPU_CAN_WRITE);
    frame.descriptors = createDescriptors(frame.scene, texture, sampler);
    frame.color = createImage(FORMAT, VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT, VK_IMAGE_ASPECT_COLOR_BIT);
    frame.depth = createImage(DEPTH_FORMAT, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT, VK_IMAGE_ASPECT_DEPTH_BIT);
    frame.pixels = createBuffer(W * H * 4, VK_BUFFER_USAGE_TRANSFER_DST_BIT, CPU_CAN_WRITE);
    return frame;
}

static void destroy(const Frame& frame) {
    destroy(frame.pixels);
    destroy(frame.depth);
    destroy(frame.color);
    destroy(frame.descriptors);
    destroy(frame.scene);
    vkDestroyFence(device, frame.finished, nullptr);
}

// Records the picture number `frameNumber` into the command buffer of `frame`
static void recordFrame(const Frame& frame, uint32_t frameNumber) {
    VkCommandBufferBeginInfo begin{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO};
    begin.flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT;
    VK(vkBeginCommandBuffer(frame.cmd, &begin)); // Also throws away what it held before
    beginRendering(frame.cmd, frame.color, frame.depth);
    vkCmdBindPipeline(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    vkCmdBindDescriptorSets(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &frame.descriptors.set, 0, nullptr);
    for (auto [mesh, degrees] : {std::pair{&ground, 0.0f}, {&cube, frameNumber * 12.0f}}) {
        glm::mat4 model = createModel(degrees);
        vkCmdPushConstants(frame.cmd, layout, VK_SHADER_STAGE_VERTEX_BIT, 0, sizeof(model), &model);
        drawMesh(frame.cmd, *mesh);
    }
    vkCmdEndRendering(frame.cmd);
    copyToBuffer(frame.cmd, frame.color, frame.pixels);
    VK(vkEndCommandBuffer(frame.cmd));
}

// Draws one picture with the resources of `frame`, which an earlier picture may still be using
static void drawFrame(const Frame& frame, uint32_t frameNumber) {
    // >>> edit: draw-frame
    // 1. Wait for the fence of this frame, and reset it
    // 2. Write Scene{createViewProjection(frameNumber)} into frame.scene with fill
    // 3. recordFrame
    // 4. Submit frame.cmd with vkQueueSubmit2, and let it signal the fence. Do not wait for it here.
    // <<< edit
}

int main() {
    createDevice();
    cube = createCube();
    ground = createFloor();
    GpuImage texture = createTexture(loadImage("crate.png"));
    VkSampler sampler = createSampler();
    Frame frames[FRAMES_IN_FLIGHT];
    for (Frame& frame : frames) frame = createFrame(texture, sampler);
    layout = createLayout(frames[0].descriptors.setLayout);
    pipeline = createPipeline(layout);

    // 0, 1, 0, 1, ...: each picture takes the resources of the one before last
    for (uint32_t number = 0; number < FRAME_COUNT; number++) drawFrame(frames[number % FRAMES_IN_FLIGHT], number);

    // At most 2 seconds each: if the GPU got stuck, the program ends with a message instead of hanging
    for (Frame& frame : frames) VK(vkWaitForFences(device, 1, &frame.finished, VK_TRUE, 2'000'000'000));
    VK(vkDeviceWaitIdle(device)); // The last frames may still be running
    vkDestroyPipeline(device, pipeline, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    for (Frame& frame : frames) destroy(frame);
    vkDestroySampler(device, sampler, nullptr);
    destroy(texture);
    destroy(ground);
    destroy(cube);
    destroyDevice();
}
