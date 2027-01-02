// Learner Renderer, step 25: the GPU calculates a picture without drawing a single triangle.
#include "helpers.h"

// A compute pipeline has one shader and a layout, and nothing else
static VkPipeline createComputePipeline(VkPipelineLayout layout) {
    VkShaderModule shader = loadShader("shader.spv");
    VkComputePipelineCreateInfo info{VK_STRUCTURE_TYPE_COMPUTE_PIPELINE_CREATE_INFO};
    info.stage.sType = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO;
    info.layout = layout;
    // >>> edit: pipeline
    // Fill in info.stage: its stage, its module, and the name of the function to run
    // <<< edit
    if (!info.stage.module || !info.stage.pName) {
        std::fprintf(stderr, "info.stage is not complete: the pipeline needs to know its shader\n");
        std::exit(1);
    }
    VkPipeline pipeline;
    VK(vkCreateComputePipelines(device, VK_NULL_HANDLE, 1, &info, nullptr, &pipeline));
    vkDestroyShaderModule(device, shader, nullptr);
    return pipeline;
}

int main() {
    createDevice();
    // STORAGE: shaders may write to any pixel of this image
    GpuImage picture = createImage(FORMAT, VK_IMAGE_USAGE_STORAGE_BIT | VK_IMAGE_USAGE_TRANSFER_DST_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT,
                                   VK_IMAGE_ASPECT_COLOR_BIT);
    Buffer pixels = createBuffer(W * H * 4, VK_BUFFER_USAGE_TRANSFER_DST_BIT, CPU_CAN_WRITE);
    Descriptors descriptors = createDescriptors(picture);
    VkPipelineLayout layout = createLayout(descriptors.setLayout);
    VkPipeline pipeline = createComputePipeline(layout);

    VkCommandBuffer cmd = beginCommands();
    clearToBlue(cmd, picture);
    vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, pipeline);
    vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, layout, 0, 1, &descriptors.set, 0, nullptr);
    // >>> edit: dispatch
    // One workgroup calculates 8 x 8 pixels. How many does a picture of W x H pixels need?
    vkCmdDispatch(cmd, 1, 1, 1);
    // <<< edit
    copyToBuffer(cmd, picture, pixels);
    submitAndWait(cmd);

    vkDestroyPipeline(device, pipeline, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    destroy(descriptors);
    destroy(pixels);
    destroy(picture);
    destroyDevice();
}
