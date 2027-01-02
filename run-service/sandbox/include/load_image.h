// Reads a PNG or JPEG file. Given to every Learner's program.
#pragma once
#include <cstdint>
#include <vector>

struct Image {
    uint32_t width, height;
    /// 4 bytes per pixel: red, green, blue, alpha. Row by row, starting at the top left.
    std::vector<uint8_t> pixels;
};

/// Ends the program with a message when the file cannot be read.
Image loadImage(const char* path);
