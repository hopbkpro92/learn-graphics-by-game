#include "load_image.h"
#include "fail.h"
#define STB_IMAGE_IMPLEMENTATION
#define STBI_ONLY_PNG
#define STBI_ONLY_JPEG
#include <stb_image.h>

Image loadImage(const char* path) {
    int width, height, channels;
    stbi_uc* data = stbi_load(path, &width, &height, &channels, 4);
    if (!data) fail(std::string("Cannot read ") + path + ": " + stbi_failure_reason());
    Image image{uint32_t(width), uint32_t(height), {data, data + size_t(width) * height * 4}};
    stbi_image_free(data);
    return image;
}
