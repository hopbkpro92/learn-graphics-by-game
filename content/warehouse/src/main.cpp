// Learner Renderer: everything from Lessons 1 to 24, in a window. Walk through the warehouse with W, A, S, D and the mouse.
#include "scene.h"
#include <filesystem>

static const uint32_t FRAMES_IN_FLIGHT = 2;
static const float SPEED = 2.5f;             // Meters per second
static const float DEGREES_PER_PIXEL = 0.1f; // How far the camera turns when the mouse moves
static const Material STEEL{3.0f, 24}, WOOD{0.06f, 12}, CONCRETE{0.08f, 20};

static Swapchain swapchain;
static bool swapchainIsOld = false;
static VkPipelineLayout layout;
static VkPipeline pipeline, shadowPipeline;
static Buffer matrices; // Where everything stands

// Everything that belongs to one frame, until the GPU has finished it
struct Frame {
    VkCommandBuffer cmd;
    VkFence finished;
    VkSemaphore imageAvailable;
    Buffer scene, lamp; // What the shaders need, once for the camera and once for the lamp
    GpuImage shadowMap;
    Descriptors fromLamp;
    std::vector<Objects> objects;
    GpuImage depth; // As large as the window, so it is created again with the swapchain
};

static Frame createFrame() {
    Frame frame{};
    VkCommandBufferAllocateInfo info{VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO};
    info.commandPool = pool;
    info.commandBufferCount = 1;
    VK(vkAllocateCommandBuffers(device, &info, &frame.cmd));
    // Created as already finished, because the first wait has nothing to wait for
    VkFenceCreateInfo fenceInfo{VK_STRUCTURE_TYPE_FENCE_CREATE_INFO};
    fenceInfo.flags = VK_FENCE_CREATE_SIGNALED_BIT;
    VK(vkCreateFence(device, &fenceInfo, nullptr, &frame.finished));
    frame.imageAvailable = createSemaphore();
    frame.scene = createBuffer(sizeof(Scene), VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, CPU_CAN_WRITE);
    frame.lamp = createBuffer(sizeof(Scene), VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, CPU_CAN_WRITE);
    frame.shadowMap = createImage(DEPTH_FORMAT, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT | VK_IMAGE_USAGE_SAMPLED_BIT,
                                  VK_IMAGE_ASPECT_DEPTH_BIT, SHADOW_SIZE, SHADOW_SIZE);
    return frame;
}

static void destroy(const Frame& frame) {
    destroy(frame.depth);
    for (const Objects& object : frame.objects) destroy(object.surface);
    destroy(frame.fromLamp);
    destroy(frame.shadowMap);
    destroy(frame.lamp);
    destroy(frame.scene);
    vkDestroySemaphore(device, frame.imageAvailable, nullptr);
    vkDestroyFence(device, frame.finished, nullptr);
}

// Lesson 18: turns and moves the camera by what the keyboard and the mouse did since the last frame
static void update(Camera& camera, GLFWwindow* window, float seconds) {
    static double lastX, lastY;
    const bool looking = glfwGetInputMode(window, GLFW_CURSOR) == GLFW_CURSOR_DISABLED;
    double x, y;
    glfwGetCursorPos(window, &x, &y);
    if (looking) {
        camera.yaw += float(x - lastX) * DEGREES_PER_PIXEL;
        camera.pitch = glm::clamp(camera.pitch - float(y - lastY) * DEGREES_PER_PIXEL, -89.0f, 89.0f);
    }
    lastX = x;
    lastY = y;

    float yaw = glm::radians(camera.yaw);
    glm::vec3 forward(std::sin(yaw), 0, -std::cos(yaw)), right(std::cos(yaw), 0, std::sin(yaw)), direction(0);
    if (glfwGetKey(window, GLFW_KEY_W) == GLFW_PRESS) direction += forward;
    if (glfwGetKey(window, GLFW_KEY_S) == GLFW_PRESS) direction -= forward;
    if (glfwGetKey(window, GLFW_KEY_D) == GLFW_PRESS) direction += right;
    if (glfwGetKey(window, GLFW_KEY_A) == GLFW_PRESS) direction -= right;
    // W and S together cancel out. Then there is no direction, and normalize would divide by 0.
    if (glm::length(direction) > 0.01f) camera.position += glm::normalize(direction) * SPEED * seconds;
    // Stay inside the walls. Crates and barrels do not stop you.
    camera.position = glm::clamp(camera.position, glm::vec3(-3.7f, 0, -3.7f), glm::vec3(7.7f, 6, 7.7f));
}

static void recordFrame(const Frame& frame, const GpuImage& target) {
    VkCommandBufferBeginInfo begin{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO};
    begin.flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT;
    VK(vkBeginCommandBuffer(frame.cmd, &begin));
    drawShadowMap(frame.cmd, frame.shadowMap, shadowPipeline, layout, frame.fromLamp, frame.objects, matrices);
    beginRendering(frame.cmd, target, frame.depth);
    vkCmdBindPipeline(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    for (const Objects& object : frame.objects) {
        vkCmdBindDescriptorSets(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &object.surface.set, 0, nullptr);
        vkCmdPushConstants(frame.cmd, layout, VK_SHADER_STAGE_FRAGMENT_BIT, 0, sizeof(Material), &object.material);
        drawInstances(frame.cmd, object.mesh, matrices, object.firstMatrix, object.count);
    }
    vkCmdEndRendering(frame.cmd);
    barrier(frame.cmd, target.image, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL, VK_IMAGE_LAYOUT_PRESENT_SRC_KHR,
            VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT, VK_ACCESS_2_COLOR_ATTACHMENT_WRITE_BIT,
            VK_PIPELINE_STAGE_2_NONE, VK_ACCESS_2_NONE);
    VK(vkEndCommandBuffer(frame.cmd));
}

static void drawFrame(const Frame& frame, Scene scene, const Camera& camera) {
    VK(vkWaitForFences(device, 1, &frame.finished, VK_TRUE, UINT64_MAX));
    uint32_t index;
    VkResult acquired = vkAcquireNextImageKHR(device, swapchain.handle, UINT64_MAX, frame.imageAvailable, VK_NULL_HANDLE, &index);
    if (acquired == VK_ERROR_OUT_OF_DATE_KHR) { // The window has another size now
        swapchainIsOld = true;
        return;
    }
    if (acquired != VK_SUBOPTIMAL_KHR) VK(acquired); // Suboptimal still gives us an image, so this frame goes on
    // Only now is it certain that something will signal the fence again
    VK(vkResetFences(device, 1, &frame.finished));

    const GpuImage& target = swapchain.images[index];
    scene.eye = camera.position;
    scene.viewProjection = createProjection(float(target.width) / target.height) * createView(camera);
    fill(frame.scene, 0, &scene, sizeof(scene));
    scene.viewProjection = scene.lampMatrix;
    fill(frame.lamp, 0, &scene, sizeof(scene));
    recordFrame(frame, target);

    VkSemaphoreSubmitInfo wait{VK_STRUCTURE_TYPE_SEMAPHORE_SUBMIT_INFO};
    wait.semaphore = frame.imageAvailable;
    wait.stageMask = VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT;
    VkSemaphoreSubmitInfo signal{VK_STRUCTURE_TYPE_SEMAPHORE_SUBMIT_INFO};
    signal.semaphore = swapchain.renderFinished[index];
    signal.stageMask = VK_PIPELINE_STAGE_2_ALL_COMMANDS_BIT;
    VkCommandBufferSubmitInfo cmdSubmit{VK_STRUCTURE_TYPE_COMMAND_BUFFER_SUBMIT_INFO};
    cmdSubmit.commandBuffer = frame.cmd;
    VkSubmitInfo2 submit{VK_STRUCTURE_TYPE_SUBMIT_INFO_2};
    submit.waitSemaphoreInfoCount = 1;
    submit.pWaitSemaphoreInfos = &wait;
    submit.commandBufferInfoCount = 1;
    submit.pCommandBufferInfos = &cmdSubmit;
    submit.signalSemaphoreInfoCount = 1;
    submit.pSignalSemaphoreInfos = &signal;
    VK(vkQueueSubmit2(queue, 1, &submit, frame.finished));

    VkPresentInfoKHR present{VK_STRUCTURE_TYPE_PRESENT_INFO_KHR};
    present.waitSemaphoreCount = 1;
    present.pWaitSemaphores = &swapchain.renderFinished[index];
    present.swapchainCount = 1;
    present.pSwapchains = &swapchain.handle;
    present.pImageIndices = &index;
    VkResult presented = vkQueuePresentKHR(queue, &present);
    if (presented == VK_ERROR_OUT_OF_DATE_KHR || presented == VK_SUBOPTIMAL_KHR) swapchainIsOld = true;
    else VK(presented);
}

// Called at the start, and whenever the size of the window changes
static void updateSwapchain(int width, int height, Frame (&frames)[FRAMES_IN_FLIGHT]) {
    VK(vkDeviceWaitIdle(device)); // Nothing may still be using the old images
    Swapchain next = createSwapchain(width, height, swapchain.handle);
    destroy(swapchain);
    swapchain = next;
    swapchainIsOld = false;
    for (Frame& frame : frames) {
        destroy(frame.depth);
        frame.depth = {};
        if (swapchain.handle) frame.depth = createImage(DEPTH_FORMAT, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT, VK_IMAGE_ASPECT_DEPTH_BIT, swapchain.images[0].width, swapchain.images[0].height);
    }
}

int main(int, char** arguments) {
    // The shaders, the pictures and the model are next to the program, wherever it was started from
    std::filesystem::current_path(std::filesystem::absolute(arguments[0]).parent_path());

    glfwSetErrorCallback([](int, const char* message) { std::fprintf(stderr, "GLFW: %s\n", message); });
    if (!glfwInit()) fail("Cannot open a window.");
    if (!glfwVulkanSupported()) fail("Vulkan is not installed on this computer.\nPlease update the driver of your graphics card.");
    glfwWindowHint(GLFW_CLIENT_API, GLFW_NO_API); // No OpenGL: Vulkan draws into this window
    GLFWwindow* window = glfwCreateWindow(1280, 720, "Learner Renderer", nullptr, nullptr);
    if (!window) fail("Cannot open a window.");

    glfwSetMouseButtonCallback(window, [](GLFWwindow* clicked, int, int action, int) {
        // Hides the mouse, and keeps it from leaving the window
        if (action == GLFW_PRESS) glfwSetInputMode(clicked, GLFW_CURSOR, GLFW_CURSOR_DISABLED);
    });
    glfwSetKeyCallback(window, [](GLFWwindow* pressed, int key, int, int action, int) {
        if (key == GLFW_KEY_ESCAPE && action == GLFW_PRESS) glfwSetInputMode(pressed, GLFW_CURSOR, GLFW_CURSOR_NORMAL);
    });

    createInstance(window);
    std::string gpuName = createDevice();
    std::printf("Drawing with %s\n", gpuName.c_str());
    glfwSetWindowTitle(window, ("Learner Renderer - " + gpuName + " - click to look around, Esc to release the mouse").c_str());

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
        frame = createFrame();
        frame.fromLamp = createDescriptors(frame.lamp, concrete, sampler, frame.shadowMap, shadowSampler);
        auto surfaceOf = [&](const GpuImage& texture) { return createDescriptors(frame.scene, texture, sampler, frame.shadowMap, shadowSampler); };
        frame.objects = {
            {room, 0, 1, surfaceOf(concrete), CONCRETE},
            {marking, 0, 1, surfaceOf(yellow), CONCRETE},
            {crate, 1, crateCount, surfaceOf(wood), WOOD},
            {barrel, 1 + crateCount, barrelCount, surfaceOf(steel), STEEL},
        };
    }
    layout = createLayout(frames[0].fromLamp.setLayout);
    pipeline = createPipeline(layout, describeVertexInput());
    shadowPipeline = createPipeline(layout, describeVertexInput(), true);

    Camera camera{{3.0f, 1.7f, 4.6f}, -31, -10};
    double lastTime = glfwGetTime();
    for (uint32_t number = 0; !glfwWindowShouldClose(window); number++) {
        glfwPollEvents();
        // The time since the last frame, so that the speed does not depend on the graphics card. After a pause, at most a tenth of a second.
        const double now = glfwGetTime();
        update(camera, window, float(std::min(now - lastTime, 0.1)));
        lastTime = now;
        int width, height;
        glfwGetFramebufferSize(window, &width, &height);
        if (width == 0 || height == 0) { // Minimized: there is nothing to draw until something happens
            glfwWaitEvents();
            continue;
        }
        bool sizeChanged = swapchain.handle && (swapchain.images[0].width != uint32_t(width) || swapchain.images[0].height != uint32_t(height));
        if (!swapchain.handle || swapchainIsOld || sizeChanged) updateSwapchain(width, height, frames);
        if (swapchain.handle) drawFrame(frames[number % FRAMES_IN_FLIGHT], scene, camera);
    }

    VK(vkDeviceWaitIdle(device));
    for (VkPipeline p : {shadowPipeline, pipeline}) vkDestroyPipeline(device, p, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    for (Frame& frame : frames) destroy(frame);
    destroy(matrices);
    for (VkSampler s : {shadowSampler, sampler}) vkDestroySampler(device, s, nullptr);
    for (const GpuImage& image : {yellow, steel, wood, concrete}) destroy(image);
    for (const Mesh& mesh : {barrel, crate, marking, room}) destroy(mesh);
    destroy(swapchain);
    destroyDevice();
    glfwDestroyWindow(window);
    glfwTerminate();
}
