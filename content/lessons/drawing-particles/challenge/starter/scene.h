// What is in the warehouse, where it is, and how the camera moves through it. Lengths are in meters, and y points up. You can read this file, but not change it.
#pragma once
#include "helpers.h"

// A wooden crate, 1 meter wide, around the point (0, 0, 0).
inline Mesh createCrate() {
    const glm::vec3 faces[6][2] = {{{0, 1, 0}, {1, 0, 0}}, {{0, 0, 1}, {1, 0, 0}}, {{1, 0, 0}, {0, 0, 1}},
                                   {{0, 0, -1}, {1, 0, 0}}, {{-1, 0, 0}, {0, 0, 1}}, {{0, -1, 0}, {1, 0, 0}}};
    std::vector<Vertex> vertices;
    std::vector<uint16_t> indices;
    for (int face = 0; face < 6; face++) {
        glm::vec3 out = faces[face][0], along = faces[face][1], up = glm::cross(out, along);
        uint16_t first = uint16_t(vertices.size());
        for (auto [a, b] : {std::pair{-1.0f, -1.0f}, {1.0f, -1.0f}, {1.0f, 1.0f}, {-1.0f, 1.0f}}) {
            glm::vec3 p = 0.5f * (out + a * along + b * up);
            vertices.push_back({{p.x, p.y, p.z}, {out.x, out.y, out.z}, {(a + 1) / 2, (1 - b) / 2}});
        }
        for (int corner : {0, 1, 2, 2, 3, 0}) indices.push_back(uint16_t(first + corner));
    }
    return createMesh(vertices, indices);
}

// The floor and two walls, which meet at x = -4, z = -4. The texture repeats every 2 meters.
inline Mesh createRoom() {
    std::vector<Vertex> vertices;
    std::vector<uint16_t> indices;
    auto add = [&](glm::vec3 corner, glm::vec3 along, glm::vec3 up) {
        glm::vec3 normal = glm::normalize(glm::cross(along, up)); // Points into the room
        uint16_t first = uint16_t(vertices.size());
        for (auto [a, b] : {std::pair{0.0f, 0.0f}, {1.0f, 0.0f}, {1.0f, 1.0f}, {0.0f, 1.0f}}) {
            glm::vec3 p = corner + a * along + b * up;
            vertices.push_back({{p.x, p.y, p.z}, {normal.x, normal.y, normal.z}, {a * glm::length(along) / 2, (1 - b) * glm::length(up) / 2}});
        }
        for (int i : {0, 1, 2, 2, 3, 0}) indices.push_back(uint16_t(first + i));
    };
    add({-4, 0, 8}, {12, 0, 0}, {0, 0, -12}); // Floor
    add({-4, 0, -4}, {12, 0, 0}, {0, 6, 0}); // Back wall
    add({-4, 0, 8}, {0, 0, -12}, {0, 6, 0}); // Left wall
    return createMesh(vertices, indices);
}

// Two painted lines on the floor, 12 centimeters wide
inline Mesh createMarking() {
    std::vector<Vertex> vertices;
    std::vector<uint16_t> indices;
    for (auto [from, to] : {std::pair{glm::vec2(-3.7f, 2.6f), glm::vec2(3.2f, 2.72f)}, {glm::vec2(3.08f, -3.7f), glm::vec2(3.2f, 2.6f)}}) {
        uint16_t first = uint16_t(vertices.size());
        for (auto [x, z] : {std::pair{from.x, to.y}, {to.x, to.y}, {to.x, from.y}, {from.x, from.y}})
            vertices.push_back({{x, 0.005f, z}, {0, 1, 0}, {x / 2, z / 2}}); // Just above the floor
        for (int i : {0, 1, 2, 2, 3, 0}) indices.push_back(uint16_t(first + i));
    }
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

// The steel drums. Their origin is in the middle of the bottom.
inline std::vector<glm::mat4> placeBarrels() {
    std::vector<glm::mat4> barrels;
    auto put = [&](glm::vec3 place, float degrees) -> glm::mat4& {
        return barrels.emplace_back(glm::rotate(glm::translate(glm::mat4(1), place), glm::radians(degrees), glm::vec3(0, 1, 0)));
    };
    put({-2.0f, 0, 1.0f}, 20);
    put({-1.15f, 0, 0.75f}, 130);
    put({-1.7f, 0, 1.85f}, 250);
    put({1.2f, 1, -1.9f}, 75); // On a crate
    glm::mat4& lying = put({0.35f, 0.41f, 1.2f}, -25);
    lying = glm::rotate(lying, glm::radians(90.0f), glm::vec3(0, 0, 1));
    glm::mat4& oval = put({2.5f, 0, -1.6f}, 35); // A wide, flat tank: the same model, scaled differently in each direction
    oval = glm::scale(oval, glm::vec3(1.5f, 0.9f, 0.7f));
    return barrels;
}

// The open drum with the fire in it. Its opening is 1.2 meters above the floor.
static const glm::vec3 FIRE_DRUM(1.0f, 0, 0.3f);

// The camera moves slowly around the fire. `time` goes from 0 to 1.
inline Camera cameraAt(float time) {
    float t = time * time * (3 - 2 * time); // Starts and stops gently
    return {glm::mix(glm::vec3(2.6f, 1.9f, 4.4f), glm::vec3(1.5f, 1.7f, 4.3f), t), glm::mix(-25.0f, -9.0f, t), glm::mix(-4.0f, -3.0f, t)};
}
