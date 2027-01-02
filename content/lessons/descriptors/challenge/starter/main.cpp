// Learner Renderer, step 13: the camera is in a uniform buffer, which the shader reaches through a descriptor set.
#include "helpers.h"

struct Scene { glm::mat4 viewProjection; };

// Allocates one descriptor set from `descriptorPool`, and points its binding 0 at the buffer `scene`
static VkDescriptorSet createSceneSet(VkDescriptorPool descriptorPool, VkDescriptorSetLayout setLayout, const Buffer& scene) {
    VkDescriptorSet set = VK_NULL_HANDLE;
    // >>> edit: scene-set
    // 1. Allocate the set
    // 2. Describe the buffer: VkDescriptorBufferInfo
    // 3. Write that into binding 0 of the set: VkWriteDescriptorSet, vkUpdateDescriptorSets
    // <<< edit
    return set;
}

int main() {
    createDevice();
    Image color = createImage(FORMAT, VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT, VK_IMAGE_ASPECT_COLOR_BIT);
    Image depth = createImage(DEPTH_FORMAT, VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT, VK_IMAGE_ASPECT_DEPTH_BIT);
    Mesh cube = createCube();

    // The camera, in a buffer the CPU can write at any time
    Scene scene{createViewProjection()};
    Buffer sceneBuffer = createBuffer(sizeof(Scene), VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT, CPU_CAN_WRITE);
    fill(sceneBuffer, 0, &scene, sizeof(Scene));

    // What the shader expects: one uniform buffer at binding 0, read by the vertex shader
    VkDescriptorSetLayoutBinding binding{0, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, 1, VK_SHADER_STAGE_VERTEX_BIT, nullptr};
    VkDescriptorSetLayoutCreateInfo setLayoutInfo{VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO};
    setLayoutInfo.bindingCount = 1;
    setLayoutInfo.pBindings = &binding;
    VkDescriptorSetLayout setLayout;
    VK(vkCreateDescriptorSetLayout(device, &setLayoutInfo, nullptr, &setLayout));

    // Room for one set with one uniform buffer
    VkDescriptorPoolSize poolSize{VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, 1};
    VkDescriptorPoolCreateInfo poolInfo{VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO};
    poolInfo.maxSets = 1;
    poolInfo.poolSizeCount = 1;
    poolInfo.pPoolSizes = &poolSize;
    VkDescriptorPool descriptorPool;
    VK(vkCreateDescriptorPool(device, &poolInfo, nullptr, &descriptorPool));
    VkDescriptorSet sceneSet = createSceneSet(descriptorPool, setLayout, sceneBuffer);

    // The pipeline layout lists both ways data gets into the shaders
    VkPushConstantRange range{VK_SHADER_STAGE_VERTEX_BIT, 0, sizeof(glm::mat4)};
    VkPipelineLayoutCreateInfo layoutInfo{VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO};
    layoutInfo.setLayoutCount = 1;
    layoutInfo.pSetLayouts = &setLayout;
    layoutInfo.pushConstantRangeCount = 1;
    layoutInfo.pPushConstantRanges = &range;
    VkPipelineLayout layout;
    VK(vkCreatePipelineLayout(device, &layoutInfo, nullptr, &layout));
    VkPipeline pipeline = createPipeline(layout);

    VkCommandBuffer cmd = beginCommands();
    beginRendering(cmd, color, depth);
    vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
    // >>> edit: bind
    // Bind `sceneSet` as set 0
    // <<< edit
    glm::mat4 model = createModel(25);
    vkCmdPushConstants(cmd, layout, VK_SHADER_STAGE_VERTEX_BIT, 0, sizeof(model), &model);
    drawMesh(cmd, cube);
    vkCmdEndRendering(cmd);
    Buffer pixels = copyToBuffer(cmd, color);
    submitAndWait(cmd);
    savePicture(pixels);

    destroy(pixels);
    vkDestroyPipeline(device, pipeline, nullptr);
    vkDestroyPipelineLayout(device, layout, nullptr);
    vkDestroyDescriptorPool(device, descriptorPool, nullptr); // Also frees its sets
    vkDestroyDescriptorSetLayout(device, setLayout, nullptr);
    destroy(sceneBuffer);
    destroy(cube);
    destroy(depth);
    destroy(color);
    destroyDevice();
}
