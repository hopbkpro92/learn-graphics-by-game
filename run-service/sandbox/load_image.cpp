#include "load_image.h"
#include <cstdio>
#include <cstdlib>
#define STB_IMAGE_IMPLEMENTATION
#define STBI_ONLY_PNG
#define STBI_ONLY_JPEG
#include <stb/stb_image.h>

Image loadImage(const char* path) {
    int width, height, channels;
    stbi_uc* data = stbi_load(path, &width, &height, &channels, 4);
    if (!data) {
        std::fprintf(stderr, "loadImage(\"%s\"): %s\n", path, stbi_failure_reason());
        std::exit(1);
    }
    Image image{uint32_t(width), uint32_t(height), {data, data + size_t(width) * height * 4}};
    stbi_image_free(data);
    return image;
}
