// Learner Renderer: everything from Lessons 1 to 16, in a window.
#include "renderer.h"
#include <filesystem>

static const uint32_t FRAMES_IN_FLIGHT = 2;
static const float DEGREES_PER_SECOND = 45;

static Swapchain swapchain;
static bool swapchainIsOld = false;
static Mesh cube, ground;
static VkPipelineLayout layout;
static VkPipeline pipeline;

// Everything that belongs to one frame, until the GPU has finished it
struct Frame {
    VkCommandBuffer cmd;
    VkFence finished;
    VkSemaphore imageAvailable;
    Buffer scene;
    Descriptors descriptors;
    GpuImage depth; // As large as the window, so it is created again with the swapchain
};

static Frame createFrame(const GpuImage& texture, VkSampler sampler) {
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
    frame.descriptors = createDescriptors(frame.scene, texture, sampler);
    return frame;
}

static void destroy(const Frame& frame) {
    destroy(frame.depth);
    destroy(frame.descriptors);
    destroy(frame.scene);
    vkDestroySemaphore(device, frame.imageAvailable, nullptr);
    vkDestroyFence(device, frame.finished, nullptr);
}

static void recordFrame(const Frame& frame, const GpuImage& target, float seconds) {
    VkCommandBufferBeginInfo begin{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO};
    begin.flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT;
    VK(vkBeginCommandBuffer(frame.cmd, &begin));
    beginRendering(frame.cmd, target, frame.depth);
    vkCmdBindPipeline(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    vkCmdBindDescriptorSets(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &frame.descriptors.set, 0, nullptr);
    for (auto [mesh, degrees] : {std::pair{&ground, 0.0f}, {&cube, seconds * DEGREES_PER_SECOND}}) {
        glm::mat4 model = createModel(degrees);
        vkCmdPushConstants(frame.cmd, layout, VK_SHADER_STAGE_VERTEX_BIT, 0, sizeof(model), &model);
        drawMesh(frame.cmd, *mesh);
    }
    vkCmdEndRendering(frame.cmd);
    barrier(frame.cmd, target.image, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL, VK_IMAGE_LAYOUT_PRESENT_SRC_KHR,
            VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT, VK_ACCESS_2_COLOR_ATTACHMENT_WRITE_BIT,
            VK_PIPELINE_STAGE_2_NONE, VK_ACCESS_2_NONE);
    VK(vkEndCommandBuffer(frame.cmd));
}

static void drawFrame(const Frame& frame, float seconds) {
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
    Scene scene{createViewProjection(float(target.width) / target.height)};
    fill(frame.scene, 0, &scene, sizeof(scene));
    recordFrame(frame, target, seconds);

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
    // The shaders and the picture are next to the program, wherever it was started from
    std::filesystem::current_path(std::filesystem::absolute(arguments[0]).parent_path());

    glfwSetErrorCallback([](int, const char* message) { std::fprintf(stderr, "GLFW: %s\n", message); });
    if (!glfwInit()) fail("Cannot open a window.");
    if (!glfwVulkanSupported()) fail("Vulkan is not installed on this computer.\nPlease update the driver of your graphics card.");
    glfwWindowHint(GLFW_CLIENT_API, GLFW_NO_API); // No OpenGL: Vulkan draws into this window
    GLFWwindow* window = glfwCreateWindow(960, 720, "Learner Renderer", nullptr, nullptr);
    if (!window) fail("Cannot open a window.");

    createInstance(window);
    std::string gpuName = createDevice();
    std::printf("Drawing with %s\n", gpuName.c_str());
    glfwSetWindowTitle(window, ("Learner Renderer - " + gpuName).c_str());

    cube = createCube();
    ground = createFloor();
    GpuImage texture = createTexture(loadImage("crate.png"));
    VkSampler sampler = createSampler();
    Frame frames[FRAMES_IN_FLIGHT];
    for (Frame& frame : frames) frame = createFrame(texture, sampler);
    layout = createLayout(frames[0].descriptors.setLayout);
    pipeline = createPipeline(layout);

    for (uint32_t number = 0; !glfwWindowShouldClose(window); number++) {
        glfwPollEvents();
        if (glfwGetKey(window, GLFW_KEY_ESCAPE) == GLFW_PRESS) glfwSetWindowShouldClose(window, GLFW_TRUE);
        int width, height;
        glfwGetFramebufferSize(window, &width, &height);
        if (width == 0 || height == 0) { // Minimized: there is nothing to draw until something happens
            glfwWaitEvents();
            continue;
        }
        bool sizeChanged = swapchain.handle && (swapchain.images[0].width != uint32_t(width) || swapchain.images[0].height != uint32_t(height));
        if (!swapchain.handle || swapchainIsOld || sizeChanged) updateSwapchain(width, height, frames);
        if (swapchain.handle) drawFrame(frames[number % FRAMES_IN_FLIGHT], float(glfwGetTime()));
    }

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
    glfwDestroyWindow(window);
    glfwTerminate();
}
