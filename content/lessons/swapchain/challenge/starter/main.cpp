// Learner Renderer, step 16: the turning cube goes to a screen, through the images of a swapchain.
#include "helpers.h"

static const uint32_t FRAME_COUNT = 30, FRAMES_IN_FLIGHT = 2;

static Swapchain swapchain;
static Mesh cube, ground;
static VkPipelineLayout layout;
static VkPipeline pipeline;

// Everything that belongs to one frame, until the GPU has finished it
struct Frame {
    VkCommandBuffer cmd;
    VkFence finished;
    Buffer scene;
    Descriptors descriptors;
    VkSemaphore imageAvailable;
    GpuImage depth;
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
    frame.imageAvailable = createSemaphore();
    frame.depth = createImage(DEPTH_FORMAT, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT, VK_IMAGE_ASPECT_DEPTH_BIT);
    return frame;
}

static void destroy(const Frame& frame) {
    destroy(frame.depth);
    vkDestroySemaphore(device, frame.imageAvailable, nullptr);
    destroy(frame.descriptors);
    destroy(frame.scene);
    vkDestroyFence(device, frame.finished, nullptr);
}

// Records the picture number `frameNumber`, which is rendered into `target`, an image of the swapchain
static void recordFrame(const Frame& frame, const GpuImage& target, uint32_t frameNumber) {
    VkCommandBufferBeginInfo begin{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO};
    begin.flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT;
    VK(vkBeginCommandBuffer(frame.cmd, &begin));
    beginRendering(frame.cmd, target, frame.depth);
    vkCmdBindPipeline(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    vkCmdBindDescriptorSets(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &frame.descriptors.set, 0, nullptr);
    for (auto [mesh, degrees] : {std::pair{&ground, 0.0f}, {&cube, frameNumber * 12.0f}}) {
        glm::mat4 model = createModel(degrees);
        vkCmdPushConstants(frame.cmd, layout, VK_SHADER_STAGE_VERTEX_BIT, 0, sizeof(model), &model);
        drawMesh(frame.cmd, *mesh);
    }
    vkCmdEndRendering(frame.cmd);
    // >>> edit: to-present
    // A barrier that changes `target` to VK_IMAGE_LAYOUT_PRESENT_SRC_KHR
    // <<< edit
    VK(vkEndCommandBuffer(frame.cmd));
}

static void drawFrame(const Frame& frame, uint32_t frameNumber) {
    // Waits for 2 seconds at most, so a fence that nobody signals ends the program with a message
    VK(vkWaitForFences(device, 1, &frame.finished, VK_TRUE, 2'000'000'000));
    VK(vkResetFences(device, 1, &frame.finished));
    Scene scene{createViewProjection(frameNumber)};
    fill(frame.scene, 0, &scene, sizeof(scene));
    // >>> edit: draw-and-present
    // 1. vkAcquireNextImageKHR: get the index of an image. It signals frame.imageAvailable.
    // 2. recordFrame, with swapchain.images[index]
    // 3. vkQueueSubmit2: wait for frame.imageAvailable, signal swapchain.renderFinished[index] and the fence frame.finished
    // 4. vkQueuePresentKHR: wait for swapchain.renderFinished[index], then show the image
    // <<< edit
}

int main() {
    createDevice();
    swapchain = createSwapchain();
    cube = createCube();
    ground = createFloor();
    GpuImage texture = createTexture(loadImage("crate.png"));
    VkSampler sampler = createSampler();
    Frame frames[FRAMES_IN_FLIGHT];
    for (Frame& frame : frames) frame = createFrame(texture, sampler);
    layout = createLayout(frames[0].descriptors.setLayout);
    pipeline = createPipeline(layout);

    // A game runs this loop until the player closes the window
    for (uint32_t number = 0; number < FRAME_COUNT; number++) drawFrame(frames[number % FRAMES_IN_FLIGHT], number);

    // At most 2 seconds each: if the GPU got stuck, the program ends with a message instead of hanging
    for (Frame& frame : frames) VK(vkWaitForFences(device, 1, &frame.finished, VK_TRUE, 2'000'000'000));
    VK(vkDeviceWaitIdle(device));
    vkDestroyPipeline(device, pipeline, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    for (Frame& frame : frames) destroy(frame);
    vkDestroySampler(device, sampler, nullptr);
    destroy(texture);
    destroy(ground);
    destroy(cube);
    destroy(swapchain);
    destroyDevice();
}
