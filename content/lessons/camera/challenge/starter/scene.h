// What is in the warehouse, where it is, and how somebody walks through it. Lengths are in meters, and y points up. You can read this file, but not change it.
#pragma once
#include "helpers.h"

// A wooden crate, 1 meter wide, around the point (0, 0, 0). The sides have a fixed brightness, because there is no light yet.
inline Mesh createCrate() {
    const float brightness[6] = {1.0f, 0.8f, 0.6f, 0.45f, 0.45f, 0.3f};
    const glm::vec3 faces[6][2] = {{{0, 1, 0}, {1, 0, 0}}, {{0, 0, 1}, {1, 0, 0}}, {{1, 0, 0}, {0, 0, 1}},
                                   {{0, 0, -1}, {1, 0, 0}}, {{-1, 0, 0}, {0, 0, 1}}, {{0, -1, 0}, {1, 0, 0}}};
    std::vector<Vertex> vertices;
    std::vector<uint16_t> indices;
    for (int face = 0; face < 6; face++) {
        glm::vec3 out = faces[face][0], along = faces[face][1], up = glm::cross(out, along);
        uint16_t first = uint16_t(vertices.size());
        float c = brightness[face];
        for (auto [a, b] : {std::pair{-1.0f, -1.0f}, {1.0f, -1.0f}, {1.0f, 1.0f}, {-1.0f, 1.0f}}) {
            glm::vec3 p = 0.5f * (out + a * along + b * up);
            vertices.push_back({{p.x, p.y, p.z}, {c, c, c}, {(a + 1) / 2, (1 - b) / 2}});
        }
        for (int corner : {0, 1, 2, 2, 3, 0}) indices.push_back(uint16_t(first + corner));
    }
    return createMesh(vertices, indices);
}

// The floor and two walls, which meet at x = -4, z = -4. The texture repeats every 2 meters.
inline Mesh createRoom() {
    std::vector<Vertex> vertices;
    std::vector<uint16_t> indices;
    auto add = [&](glm::vec3 corner, glm::vec3 along, glm::vec3 up, float c) {
        uint16_t first = uint16_t(vertices.size());
        for (auto [a, b] : {std::pair{0.0f, 0.0f}, {1.0f, 0.0f}, {1.0f, 1.0f}, {0.0f, 1.0f}}) {
            glm::vec3 p = corner + a * along + b * up;
            vertices.push_back({{p.x, p.y, p.z}, {c, c, c}, {a * glm::length(along) / 2, (1 - b) * glm::length(up) / 2}});
        }
        for (int i : {0, 1, 2, 2, 3, 0}) indices.push_back(uint16_t(first + i));
    };
    add({-4, 0, 8}, {12, 0, 0}, {0, 0, -12}, 0.75f); // Floor
    add({-4, 0, -4}, {12, 0, 0}, {0, 6, 0}, 0.6f);   // Back wall
    add({-4, 0, 8}, {0, 0, -12}, {0, 6, 0}, 0.45f);  // Left wall
    return createMesh(vertices, indices);
}

// One matrix for each crate: where it stands, and how far it is turned
inline std::vector<glm::mat4> placeCrates() {
    std::vector<glm::mat4> crates;
    auto put = [&](float x, int layer, float z, float degrees) {
        glm::mat4 moved = glm::translate(glm::mat4(1), glm::vec3(x, layer + 0.5f, z));
        crates.push_back(glm::rotate(moved, glm::radians(degrees), glm::vec3(0, 1, 0)));
    };
    for (int layer = 0; layer < 3; layer++) // The pile at the back wall: 5 + 4 + 3
        for (int i = 0; i < 5 - layer; i++) put(-3.3f + 1.08f * i + 0.54f * layer, layer, -3.3f, float((i * 7 + layer * 5) % 9 - 4));
    for (int layer = 0; layer < 2; layer++) // The pile at the left wall: 3 + 2
        for (int i = 0; i < 3 - layer; i++) put(-3.3f, layer, -1.9f + 1.08f * i + 0.54f * layer, float((i * 5 + layer * 4) % 9 - 4));
    put(-0.3f, 0, -1.1f, 25);
    put(-0.25f, 1, -1.15f, 52);
    put(1.2f, 0, -1.9f, -14);
    return crates;
}

// What the player does during one frame. In a game, it comes from the keyboard and the mouse.
struct Input {
    bool forward = false, backward = false, left = false, right = false;
    float turn = 0; // Degrees to the right
    float look = 0; // Degrees upwards
};

// The same walk in every Run, so that the pictures can be compared
inline Input inputOf(uint32_t frameNumber) {
    Input input;
    if (frameNumber < 12) input.forward = true;
    if (frameNumber >= 8 && frameNumber < 12) input.right = true; // W and D at the same time
    if (frameNumber >= 12 && frameNumber < 17) input.look = -25;  // Much further down than the neck allows
    if (frameNumber >= 17 && frameNumber < 23) { input.look = 14; input.left = true; }
    if (frameNumber >= 23) { input.turn = 4; input.backward = true; }
    return input;
}
