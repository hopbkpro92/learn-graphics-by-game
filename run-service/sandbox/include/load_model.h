// Reads the triangles of a 3D model from a glTF file (.glb). Given to every Learner's program.
#pragma once
#include <cstdint>
#include <vector>

struct ModelVertex {
    float position[3]; // y points up
    float normal[3];   // Length 1, pointing out of the surface
    float uv[2];       // (0, 0) is the top left of the picture, as in Vulkan
};

struct Model {
    std::vector<ModelVertex> vertices;
    std::vector<uint32_t> indices; // Three for each triangle
};

/// The first mesh in the file. Ends the program with a message when it cannot be read.
Model loadModel(const char* path);
