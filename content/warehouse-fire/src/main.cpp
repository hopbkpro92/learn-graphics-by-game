// Learner Renderer: everything from Lessons 1 to 29, in a window. Walk around the fire with W, A, S, D and the mouse,
// and change the number of particles with the Up and Down keys.
#include "scene.h"
#include <filesystem>

static const uint32_t FRAMES_IN_FLIGHT = 2;
static const float SPEED = 2.5f;             // Meters per second
static const float DEGREES_PER_PIXEL = 0.1f; // How far the camera turns when the mouse moves
static const Material STEEL{3.0f, 24}, WOOD{0.06f, 12}, CONCRETE{0.08f, 20};
// In one buffer: first the smoke, then the fire, so that there can be more and more fire
static const uint32_t SMOKE_COUNT = 300, LEAST_FIRE = 1250, NORMAL_FIRE = 10000, MOST_FIRE = 2560000;
static const uint32_t PARTICLES_IN_GROUP = 64; // numthreads or local_size_x in the compute shader

static Swapchain swapchain;
static bool swapchainIsOld = false;
static VkPipelineLayout layout, particleLayout;
static VkPipeline pipeline, shadowPipeline, computePipeline, firePipeline, smokePipeline;
static Buffer matrices; // Where everything stands
static Buffer particles;
static uint32_t fireCount = NORMAL_FIRE; // The Up and Down keys change it

// 32 bytes, in the same order as in the shaders
struct Particle { glm::vec3 position; float age; glm::vec3 velocity; float lifetime; };
// What the shaders of the particles need to know about this frame
struct Constants { glm::mat4 viewProjection; glm::vec3 right; uint32_t frame; glm::vec3 up; float step, time; uint32_t count; float size; };
static const VkShaderStageFlags CONSTANTS_STAGES = VK_SHADER_STAGE_COMPUTE_BIT | VK_SHADER_STAGE_VERTEX_BIT;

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
    Descriptors particles; // The smoke reads the depth, so this belongs to it
    Stopwatch stopwatch;
    bool measured; // Whether the stopwatch has a result
};

static void createDepth(Frame& frame, VkSampler sampler, uint32_t width, uint32_t height) {
    destroy(frame.particles);
    destroy(frame.depth);
    frame.depth = createImage(DEPTH_FORMAT, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT | VK_IMAGE_USAGE_SAMPLED_BIT, VK_IMAGE_ASPECT_DEPTH_BIT, width, height);
    frame.particles = createDescriptors({storageBuffer(particles, VK_SHADER_STAGE_COMPUTE_BIT), storageBuffer(particles, VK_SHADER_STAGE_VERTEX_BIT),
                                         texture(frame.depth, sampler, VK_IMAGE_LAYOUT_DEPTH_READ_ONLY_OPTIMAL)});
}

static Frame createFrame(VkSampler sampler) {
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
    createDepth(frame, sampler, 1, 1); // Until the size of the window is known
    frame.stopwatch = createStopwatch();
    return frame;
}

static void destroy(const Frame& frame) {
    vkDestroyQueryPool(device, frame.stopwatch.times, nullptr);
    destroy(frame.particles);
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

// The particles begin below the floor. They end one after another, and then the shader lets them start in the drum.
static Buffer createParticles() {
    std::vector<Particle> start(SMOKE_COUNT + MOST_FIRE);
    for (size_t i = 0; i < start.size(); i++) start[i] = {{0, -9, 0}, 0, {0, 0, 0}, 2.5f * float(i % 97) / 97};
    return upload(VK_BUFFER_USAGE_STORAGE_BUFFER_BIT, start.data(), start.size() * sizeof(Particle));
}

// Lesson 28: the light of the fire flickers. `time` is in seconds, and the fire needs the first two to get going.
static glm::vec3 fireLight(float time) {
    const glm::vec3 color(9.0f, 3.4f, 0.8f);
    float flicker = 1 + 0.2f * std::sin(time * 17) + 0.15f * std::sin(time * 31);
    return color * flicker * std::min(time / 2, 1.0f);
}

// Lessons 27 and 29: fire adds its light to the picture, and smoke covers what is behind it
static VkPipeline createParticlePipeline(const char* shader, VkBlendFactor newColor, VkBlendFactor oldColor) {
    PipelineSettings settings;
    settings.shader = shader;
    settings.colorTarget.blendEnable = VK_TRUE;
    settings.colorTarget.srcColorBlendFactor = newColor;
    settings.colorTarget.dstColorBlendFactor = oldColor;
    settings.depth.depthWriteEnable = VK_FALSE;
    return createPipeline(particleLayout, settings);
}

// Lesson 26: moves all particles by one step
static void moveParticles(const Frame& frame, const Constants& constants) {
    memoryBarrier(frame.cmd, VK_PIPELINE_STAGE_2_COMPUTE_SHADER_BIT | VK_PIPELINE_STAGE_2_VERTEX_SHADER_BIT, VK_ACCESS_2_SHADER_STORAGE_WRITE_BIT,
                  VK_PIPELINE_STAGE_2_COMPUTE_SHADER_BIT, VK_ACCESS_2_SHADER_STORAGE_READ_BIT | VK_ACCESS_2_SHADER_STORAGE_WRITE_BIT);
    vkCmdBindPipeline(frame.cmd, VK_PIPELINE_BIND_POINT_COMPUTE, computePipeline);
    vkCmdBindDescriptorSets(frame.cmd, VK_PIPELINE_BIND_POINT_COMPUTE, particleLayout, 0, 1, &frame.particles.set, 0, nullptr);
    vkCmdPushConstants(frame.cmd, particleLayout, CONSTANTS_STAGES, 0, sizeof(constants), &constants);
    vkCmdDispatch(frame.cmd, (constants.count + PARTICLES_IN_GROUP - 1) / PARTICLES_IN_GROUP, 1, 1);
    memoryBarrier(frame.cmd, VK_PIPELINE_STAGE_2_COMPUTE_SHADER_BIT, VK_ACCESS_2_SHADER_STORAGE_WRITE_BIT,
                  VK_PIPELINE_STAGE_2_VERTEX_SHADER_BIT, VK_ACCESS_2_SHADER_STORAGE_READ_BIT);
}

// Lesson 29: the smoke dims what was drawn before it, so the fire comes last
static void drawParticles(const Frame& frame, const Constants& constants) {
    vkCmdBindDescriptorSets(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, particleLayout, 0, 1, &frame.particles.set, 0, nullptr);
    vkCmdPushConstants(frame.cmd, particleLayout, CONSTANTS_STAGES, 0, sizeof(constants), &constants); // Drawing the warehouse has changed them
    vkCmdBindPipeline(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, smokePipeline);
    vkCmdDraw(frame.cmd, 6, SMOKE_COUNT, 0, 0);
    vkCmdBindPipeline(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, firePipeline);
    vkCmdDraw(frame.cmd, 6, constants.count - SMOKE_COUNT, 0, SMOKE_COUNT); // The fire begins after the smoke
}

static void recordFrame(const Frame& frame, const GpuImage& target, const Constants& constants) {
    VkCommandBufferBeginInfo begin{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO};
    begin.flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT;
    VK(vkBeginCommandBuffer(frame.cmd, &begin));
    start(frame.cmd, frame.stopwatch);
    moveParticles(frame, constants);
    drawShadowMap(frame.cmd, frame.shadowMap, shadowPipeline, layout, frame.fromLamp, frame.objects, matrices);
    beginRendering(frame.cmd, target, frame.depth);
    vkCmdBindPipeline(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    for (const Objects& object : frame.objects) {
        vkCmdBindDescriptorSets(frame.cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &object.surface.set, 0, nullptr);
        vkCmdPushConstants(frame.cmd, layout, VK_SHADER_STAGE_FRAGMENT_BIT, 0, sizeof(Material), &object.material);
        drawInstances(frame.cmd, object.mesh, matrices, object.firstMatrix, object.count);
    }
    continueRendering(frame.cmd, target, frame.depth);
    drawParticles(frame, constants);
    vkCmdEndRendering(frame.cmd);
    barrier(frame.cmd, target.image, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL, VK_IMAGE_LAYOUT_PRESENT_SRC_KHR,
            VK_PIPELINE_STAGE_2_COLOR_ATTACHMENT_OUTPUT_BIT, VK_ACCESS_2_COLOR_ATTACHMENT_WRITE_BIT,
            VK_PIPELINE_STAGE_2_NONE, VK_ACCESS_2_NONE);
    stop(frame.cmd, frame.stopwatch);
    VK(vkEndCommandBuffer(frame.cmd));
}

// What the title says: how many particles there are, and how long the GPU needs for a frame, on average since the last time
static void updateTitle(GLFWwindow* window, const std::string& gpuName, const Frame& frame) {
    static double sum = 0, lastTime = 0;
    static uint32_t frames = 0;
    if (frame.measured) {
        sum += milliseconds(frame.stopwatch);
        frames++;
    }
    if (glfwGetTime() - lastTime < 0.5) return;
    std::string count = std::to_string(SMOKE_COUNT + fireCount);
    for (int i = int(count.size()) - 3; i > 0; i -= 3) count.insert(size_t(i), ",");
    char time[32] = "";
    if (frames > 0) std::snprintf(time, sizeof(time), " - GPU %.2f ms", sum / frames);
    glfwSetWindowTitle(window, ("Learner Renderer - " + count + " particles" + time + " - " + gpuName).c_str());
    sum = frames = 0;
    lastTime = glfwGetTime();
}

static void drawFrame(Frame& frame, Scene scene, Constants constants, const Camera& camera) {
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
    const glm::mat4 view = createView(camera);
    scene.viewProjection = constants.viewProjection = createProjection(float(target.width) / target.height) * view;
    constants.right = {view[0][0], view[1][0], view[2][0]};
    constants.up = {view[0][1], view[1][1], view[2][1]};
    fill(frame.scene, 0, &scene, sizeof(scene));
    scene.viewProjection = scene.lampMatrix;
    fill(frame.lamp, 0, &scene, sizeof(scene));
    recordFrame(frame, target, constants);

    VkSemaphoreSubmitInfo wait{VK_STRUCTURE_TYPE_SEMAPHORE_SUBMIT_INFO};
    wait.semaphore = frame.imageAvailable;
    wait.stageMask = VK_PIPELINE_STAGE_2_ALL_COMMANDS_BIT; // The stopwatch too: it must not measure the wait for the screen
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
    frame.measured = frame.stopwatch.times != VK_NULL_HANDLE;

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
static void updateSwapchain(int width, int height, Frame (&frames)[FRAMES_IN_FLIGHT], VkSampler sampler) {
    VK(vkDeviceWaitIdle(device)); // Nothing may still be using the old images
    Swapchain next = createSwapchain(width, height, swapchain.handle);
    destroy(swapchain);
    swapchain = next;
    swapchainIsOld = false;
    if (!swapchain.handle) return;
    for (Frame& frame : frames) createDepth(frame, sampler, swapchain.images[0].width, swapchain.images[0].height);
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
        if (key == GLFW_KEY_UP && action == GLFW_PRESS) fireCount = std::min(fireCount * 2, MOST_FIRE);
        if (key == GLFW_KEY_DOWN && action == GLFW_PRESS) fireCount = std::max(fireCount / 2, LEAST_FIRE);
    });

    createInstance(window);
    std::string gpuName = createDevice();
    std::printf("Drawing with %s\n", gpuName.c_str());
    std::printf("Up and Down change the number of particles. Click into the window to look around, Esc releases the mouse.\n");

    Mesh room = createRoom(), marking = createMarking(), crate = createCrate(), barrel = createModelMesh(loadModel("barrel.glb"));
    Mesh openBarrel = createModelMesh(loadModel("open-barrel.glb"));
    GpuImage concrete = createTexture(loadImage("concrete.png")), wood = createTexture(loadImage("crate.png"));
    GpuImage steel = createTexture(loadImage("barrel.png")), yellow = createTexture({1, 1, {0xF2, 0xB2, 0x1B, 255}});
    VkSampler sampler = createSampler(), shadowSampler = createShadowSampler();

    // The matrices of everything in the scene, one after another: the room, the crates, the barrels, and the open drum
    std::vector<glm::mat4> models = {glm::mat4(1)};
    const std::vector<glm::mat4> crates = placeCrates(), barrels = placeBarrels();
    models.insert(models.end(), crates.begin(), crates.end());
    models.insert(models.end(), barrels.begin(), barrels.end());
    models.push_back(glm::translate(glm::mat4(1), FIRE_DRUM));
    matrices = upload(VK_BUFFER_USAGE_VERTEX_BUFFER_BIT, models.data(), models.size() * sizeof(glm::mat4));
    const uint32_t crateCount = uint32_t(crates.size()), barrelCount = uint32_t(barrels.size());

    Scene scene{};
    scene.lights[0] = {{4.2f, 4.2f, 0.8f}, {7.0f, 6.8f, 6.6f}};    // The main lamp
    scene.lights[1] = {{-3.2f, 2.8f, 3.2f}, {0.6f, 2.2f, 5.0f}};   // A blue sign on the left
    scene.lights[2] = {FIRE_DRUM + glm::vec3(0, 1.6f, 0), {0, 0, 0}}; // The fire. Each frame gives it another color.
    scene.lampMatrix = glm::perspective(glm::radians(100.0f), 1.0f, 0.5f, 20.0f)
                     * glm::lookAt(scene.lights[0].position, glm::vec3(-0.5f, 0.0f, -0.8f), glm::vec3(0, 1, 0));

    particles = createParticles();
    Frame frames[FRAMES_IN_FLIGHT];
    for (Frame& frame : frames) {
        frame = createFrame(sampler);
        auto describe = [&](const Buffer& scene, const GpuImage& surface) {
            return createDescriptors({uniformBuffer(scene, VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT),
                                      texture(surface, sampler), texture(frame.shadowMap, shadowSampler)});
        };
        frame.fromLamp = describe(frame.lamp, concrete);
        frame.objects = {
            {room, 0, 1, describe(frame.scene, concrete), CONCRETE},
            {marking, 0, 1, describe(frame.scene, yellow), CONCRETE},
            {crate, 1, crateCount, describe(frame.scene, wood), WOOD},
            {barrel, 1 + crateCount, barrelCount, describe(frame.scene, steel), STEEL},
            {openBarrel, 1 + crateCount + barrelCount, 1, describe(frame.scene, steel), STEEL},
        };
    }
    layout = createLayout(frames[0].fromLamp.setLayout, VK_SHADER_STAGE_FRAGMENT_BIT, sizeof(Material));
    PipelineSettings settings;
    settings.input = describeVertexInput();
    pipeline = createPipeline(layout, settings);
    settings.forShadowMap = true;
    shadowPipeline = createPipeline(layout, settings);
    particleLayout = createLayout(frames[0].particles.setLayout, CONSTANTS_STAGES, sizeof(Constants));
    computePipeline = createComputePipeline(particleLayout, "particles.compute.spv");
    firePipeline = createParticlePipeline("particles", VK_BLEND_FACTOR_ONE, VK_BLEND_FACTOR_ONE);
    smokePipeline = createParticlePipeline("smoke", VK_BLEND_FACTOR_SRC_ALPHA, VK_BLEND_FACTOR_ONE_MINUS_SRC_ALPHA);

    Camera camera{{2.6f, 1.7f, 4.4f}, -25, -2};
    Constants constants{};
    double lastTime = glfwGetTime();
    for (uint32_t number = 0; !glfwWindowShouldClose(window); number++) {
        glfwPollEvents();
        // The time since the last frame, so that the speed does not depend on the graphics card. After a pause, at most a tenth of a second.
        const double now = glfwGetTime();
        constants.step = float(std::min(now - lastTime, 0.1));
        update(camera, window, constants.step);
        lastTime = now;
        int width, height;
        glfwGetFramebufferSize(window, &width, &height);
        if (width == 0 || height == 0) { // Minimized: there is nothing to draw until something happens
            glfwWaitEvents();
            continue;
        }
        bool sizeChanged = swapchain.handle && (swapchain.images[0].width != uint32_t(width) || swapchain.images[0].height != uint32_t(height));
        if (!swapchain.handle || swapchainIsOld || sizeChanged) updateSwapchain(width, height, frames, sampler);
        if (!swapchain.handle) continue;

        Frame& frame = frames[number % FRAMES_IN_FLIGHT];
        VK(vkWaitForFences(device, 1, &frame.finished, VK_TRUE, UINT64_MAX));
        updateTitle(window, gpuName, frame);
        constants.frame = number;
        constants.time += constants.step;
        constants.count = SMOKE_COUNT + fireCount;
        // Twice as many particles get half the area, so that the fire stays as bright
        constants.size = std::sqrt(float(NORMAL_FIRE) / float(fireCount));
        scene.lights[2].color = fireLight(constants.time);
        drawFrame(frame, scene, constants, camera);
    }

    VK(vkDeviceWaitIdle(device));
    for (VkPipeline p : {smokePipeline, firePipeline, computePipeline, shadowPipeline, pipeline}) vkDestroyPipeline(device, p, nullptr);
    for (VkPipelineLayout l : {particleLayout, layout}) vkDestroyPipelineLayout(device, l, nullptr);
    for (Frame& frame : frames) destroy(frame);
    destroy(particles);
    destroy(matrices);
    for (VkSampler s : {shadowSampler, sampler}) vkDestroySampler(device, s, nullptr);
    for (const GpuImage& image : {yellow, steel, wood, concrete}) destroy(image);
    for (const Mesh& mesh : {openBarrel, barrel, crate, marking, room}) destroy(mesh);
    destroy(swapchain);
    destroyDevice();
    glfwDestroyWindow(window);
    glfwTerminate();
}
