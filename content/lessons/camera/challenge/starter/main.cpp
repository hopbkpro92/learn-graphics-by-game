// Learner Renderer, step 18: 30 frames of a walk through the warehouse, 10 for each second.
#include "helpers.h"
#include "scene.h"

static const uint32_t FRAME_COUNT = 30, FRAMES_IN_FLIGHT = 2;
static const float SECONDS_PER_FRAME = 0.1f, SPEED = 2.5f; // Meters per second

// Yaw 0 looks along -z, and a positive yaw turns to the right. A positive pitch looks up. Both are in degrees.
struct Camera { glm::vec3 position; float yaw, pitch; };

// Turns and moves the camera by what the player did during one frame
static void update(Camera& camera, const Input& input) {
    // >>> edit: update
    // 1. Add input.turn to the yaw and input.look to the pitch. Keep the pitch between -89 and 89.
    // 2. From the new yaw: forward is (sin yaw, 0, -cos yaw), right is (cos yaw, 0, sin yaw)
    // 3. Add up the directions of all keys that are down
    // 4. Move SPEED * SECONDS_PER_FRAME in that direction, and not further when two keys are down
    // <<< edit
}

static glm::mat4 createView(const Camera& camera) {
    // >>> edit: view
    // 1. The direction the camera looks in, from yaw and pitch, with length 1
    // 2. glm::lookAt(where the camera is, a point it looks at, up)
    return glm::mat4(1);
    // <<< edit
}

static Mesh room, crate;
static Buffer models;
static uint32_t crateCount;
static VkPipelineLayout layout;
static VkPipeline pipeline;

// Lesson 15: everything that belongs to one frame, until the GPU has finished it
struct Frame {
    VkCommandBuffer cmd;
    VkFence finished;
    Buffer scene;
    Descriptors concrete, wood;
    GpuImage color, depth;
    Buffer pixels;
};

static Frame createFrame(const GpuImage& concrete, const GpuImage& wood, VkSampler sampler) {
    Frame frame;
    VkCommandBufferAllocateInfo info{VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO};
    info.commandPool = pool;
    info.commandBufferCount = 1;
    VK(vkAllocateCommandBuffers(device, &info, &frame.cmd));
    VkFenceCreateInfo fenceInfo{VK_STRUCTURE_TYPE_FENCE_CREATE_INFO};
    fenceInfo.flags = VK_FENCE_CREATE_SIGNALED_BIT;
    VK(vkCreateFence(device, &fenceInfo, nullptr, &frame.finished));
    frame.scene = createBuffer(sizeof(Scene), VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, CPU_CAN_WRITE);
    frame.concrete = createDescriptors(frame.scene, concrete, sampler);
    frame.wood = createDescriptors(frame.scene, wood, sampler);
    frame.color = createImage(FORMAT, VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT, VK_IMAGE_ASPECT_COLOR_BIT);
    frame.depth = createImage(DEPTH_FORMAT, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT, VK_IMAGE_ASPECT_DEPTH_BIT);
    frame.pixels = createBuffer(W * H * 4, VK_BUFFER_USAGE_TRANSFER_DST_BIT, CPU_CAN_WRITE);
    return frame;
}

static void destroy(const Frame& frame) {
    destroy(frame.pixels);
    destroy(frame.depth);
    destroy(frame.color);
    destroy(frame.wood);
    destroy(frame.concrete);
    destroy(frame.scene);
    vkDestroyFence(device, frame.finished, nullptr);
}

static void drawFrame(const Frame& frame, const Camera& camera) {
    VK(vkWaitForFences(device, 1, &frame.finished, VK_TRUE, UINT64_MAX));
    VK(vkResetFences(device, 1, &frame.finished));
    Scene scene{createProjection() * createView(camera)};
    fill(frame.scene, 0, &scene, sizeof(Scene));

    VkCommandBufferBeginInfo begin{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO};
    begin.flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT;
    VK(vkBeginCommandBuffer(frame.cmd, &begin));
    beginRendering(frame.cmd, frame.color, frame.depth);
    vkCmdBindPipeline(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    vkCmdBindDescriptorSets(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &frame.concrete.set, 0, nullptr);
    drawInstances(frame.cmd, room, models, 0, 1);
    vkCmdBindDescriptorSets(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &frame.wood.set, 0, nullptr);
    drawInstances(frame.cmd, crate, models, 1, crateCount);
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
    room = createRoom();
    crate = createCrate();
    GpuImage concrete = createTexture(loadImage("concrete.png")), wood = createTexture(loadImage("crate.png"));
    VkSampler sampler = createSampler();

    std::vector<glm::mat4> matrices = {glm::mat4(1)};
    const std::vector<glm::mat4> crates = placeCrates();
    matrices.insert(matrices.end(), crates.begin(), crates.end());
    crateCount = uint32_t(crates.size());
    models = upload(VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, matrices.data(), matrices.size() * sizeof(glm::mat4));

    Frame frames[FRAMES_IN_FLIGHT];
    for (Frame& frame : frames) frame = createFrame(concrete, wood, sampler);
    layout = createLayout(frames[0].wood.setLayout);
    pipeline = createPipeline(layout, describeVertexInput());

    Camera camera{glm::vec3(2.6f, 1.7f, 4.6f), -30, -5}; // The eyes are 1.7 meters above the floor
    for (uint32_t number = 0; number < FRAME_COUNT; number++) {
        update(camera, inputOf(number));
        drawFrame(frames[number % FRAMES_IN_FLIGHT], camera);
    }

    VK(vkDeviceWaitIdle(device)); // The last frames may still be running
    vkDestroyPipeline(device, pipeline, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    for (Frame& frame : frames) destroy(frame);
    destroy(models);
    vkDestroySampler(device, sampler, nullptr);
    for (const GpuImage& image : {wood, concrete}) destroy(image);
    for (const Mesh& mesh : {crate, room}) destroy(mesh);
    destroyDevice();
}
