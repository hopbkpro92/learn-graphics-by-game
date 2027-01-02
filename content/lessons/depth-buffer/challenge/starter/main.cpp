// Learner Renderer, step 12: a cube, with a depth buffer that keeps the closest face of every pixel.
#include "helpers.h"

int main() {
    createDevice();
    Image color = createImage(FORMAT, VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT, VK_IMAGE_ASPECT_COLOR_BIT);
    Image depth = createImage(DEPTH_FORMAT, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT, VK_IMAGE_ASPECT_DEPTH_BIT);
    Mesh cube = createCube();

    VkPipelineDepthStencilStateCreateInfo depthState{VK_STRUCTURE_TYPE_PIPELINE_DEPTH_STENCIL_STATE_CREATE_INFO};
    // >>> edit: state
    // Turn on the depth test and depth writes, and choose how to compare
    // <<< edit
    VkPipelineLayout layout = createLayout();
    VkPipeline pipeline = createPipeline(layout, depthState);

    VkCommandBuffer cmd = beginCommands();
    // The depth is tested before and after the fragment shader, so the image must be ready for both stages
    const VkPipelineStageFlags2 DEPTH_TESTS = VK_PIPELINE_STAGE_2_EARLY_FRAGMENT_TESTS_BIT | VK_PIPELINE_STAGE_2_LATE_FRAGMENT_TESTS_BIT;
    barrier(cmd, depth.image, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_DEPTH_ATTACHMENT_OPTIMAL,
            VK_PIPELINE_STAGE_2_NONE, VK_ACCESS_2_NONE,
            DEPTH_TESTS, VK_ACCESS_2_DEPTH_STENCIL_ATTACHMENT_READ_BIT | VK_ACCESS_2_DEPTH_STENCIL_ATTACHMENT_WRITE_BIT,
            VK_IMAGE_ASPECT_DEPTH_BIT);

    VkRenderingAttachmentInfo depthAttachment{VK_STRUCTURE_TYPE_RENDERING_ATTACHMENT_INFO};
    // >>> edit: attachment
    // Render into the view of `depth`, and clear it first. Nobody needs its contents afterwards.
    // <<< edit
    beginRendering(cmd, color, depthAttachment);
    vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    glm::mat4 mvp = createMvp(-35);
    vkCmdPushConstants(cmd, layout, VK_SHADER_STAGE_VERTEX_BIT, 0, sizeof(mvp), &mvp);
    drawMesh(cmd, cube);
    vkCmdEndRendering(cmd);
    Buffer pixels = copyToBuffer(cmd, color);
    submitAndWait(cmd);
    savePicture(pixels);

    destroy(pixels);
    vkDestroyPipeline(device, pipeline, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    destroy(cube);
    destroy(depth);
    destroy(color);
    destroyDevice();
}
