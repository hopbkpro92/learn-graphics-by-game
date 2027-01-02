// Learner Renderer, step 14: a picture of a crate on the cube and on the floor, with smaller copies for the distance.
#include "helpers.h"

// Fills every mip level from the one before it. Level 0 already holds the picture.
// Before: all levels are in VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL. After: all in VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL.
static void createMipmaps(VkCommandBuffer cmd, const GpuImage& texture) {
    // >>> edit: mipmaps
    // For each level from 1 to texture.levels - 1:
    //   1. changeLayout: the level before it becomes a source
    //   2. VkImageBlit, vkCmdBlitImage: shrink the level before it into this one, with VK_FILTER_LINEAR
    //   3. changeLayout: the level before it is finished, so the shader may read it
    // At the end, the last level is still a destination
    // <<< edit
}

static GpuImage createTexture(const Image& file) {
    // 256, 128, 64, ... down to 1 pixel
    uint32_t levels = 1;
    while (std::max(file.width, file.height) >> levels) levels++;
    GpuImage texture = createImage(FORMAT, VK_IMAGE_USAGE_TRANSFER_DST_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT | VK_IMAGE_USAGE_SAMPLED_BIT,
                                   VK_IMAGE_ASPECT_COLOR_BIT, file.width, file.height, levels);

    Buffer staging = createBuffer(file.pixels.size(), VK_BUFFER_USAGE_TRANSFER_SRC_BIT, CPU_CAN_WRITE);
    fill(staging, 0, file.pixels.data(), file.pixels.size());
    VkCommandBuffer cmd = beginCommands();
    for (uint32_t level = 0; level < levels; level++)
        changeLayout(cmd, texture, level, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL);
    VkBufferImageCopy copy{};
    copy.imageSubresource = {VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1};
    copy.imageExtent = {file.width, file.height, 1};
    vkCmdCopyBufferToImage(cmd, staging.buffer, texture.image, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, 1, &copy);
    createMipmaps(cmd, texture);
    submitAndWait(cmd);
    destroy(staging);
    return texture;
}

static VkSampler createSampler() {
    VkSamplerCreateInfo info{VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO};
    info.addressModeU = info.addressModeV = VK_SAMPLER_ADDRESS_MODE_REPEAT;
    // >>> edit: sampler
    // Blend between neighboring pixels and between levels, and allow every level
    // <<< edit
    VkSampler sampler;
    VK(vkCreateSampler(device, &info, nullptr, &sampler));
    return sampler;
}

int main() {
    createDevice();
    GpuImage color = createImage(FORMAT, VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT, VK_IMAGE_ASPECT_COLOR_BIT);
    GpuImage depth = createImage(DEPTH_FORMAT, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT, VK_IMAGE_ASPECT_DEPTH_BIT);
    Mesh cube = createCube(), ground = createFloor();
    GpuImage texture = createTexture(loadImage("crate.png"));
    VkSampler sampler = createSampler();

    Scene scene{createViewProjection()};
    Buffer sceneBuffer = createBuffer(sizeof(Scene), VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, CPU_CAN_WRITE);
    fill(sceneBuffer, 0, &scene, sizeof(Scene));
    Descriptors descriptors = createDescriptors(sceneBuffer, texture, sampler);
    VkPipelineLayout layout = createLayout(descriptors.setLayout);
    VkPipeline pipeline = createPipeline(layout);

    VkCommandBuffer cmd = beginCommands();
    beginRendering(cmd, color, depth);
    vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, layout, 0, 1, &descriptors.set, 0, nullptr);
    for (auto [mesh, degrees] : {std::pair{&ground, 0.0f}, {&cube, 25.0f}}) {
        glm::mat4 model = createModel(degrees);
        vkCmdPushConstants(cmd, layout, VK_SHADER_STAGE_VERTEX_BIT, 0, sizeof(model), &model);
        drawMesh(cmd, *mesh);
    }
    vkCmdEndRendering(cmd);
    Buffer pixels = copyToBuffer(cmd, color);
    submitAndWait(cmd);
    savePicture(pixels);

    destroy(pixels);
    vkDestroyPipeline(device, pipeline, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    destroy(descriptors);
    destroy(sceneBuffer);
    vkDestroySampler(device, sampler, nullptr);
    destroy(texture);
    destroy(ground);
    destroy(cube);
    destroy(depth);
    destroy(color);
    destroyDevice();
}
