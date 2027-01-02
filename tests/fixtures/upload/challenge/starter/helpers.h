// Given to the Learner, who can read it but not change it.
#pragma once
#include <vulkan/vulkan.h>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#define VK(call) do { VkResult r = (call); if (r != VK_SUCCESS) { \
    std::fprintf(stderr, "%d: %s -> VkResult %d\n", __LINE__, #call, r); std::exit(1); } } while (0)

static const uint32_t SIZE = 64;

// Every pixel is different, so nothing but these bytes gives the expected image
inline void paint(void* to) {
    unsigned char* p = static_cast<unsigned char*>(to);
    for (uint32_t i = 0; i < SIZE * SIZE; i++, p += 4) { p[0] = i % SIZE * 4; p[1] = i / SIZE * 4; p[2] = 128; p[3] = 255; }
}

template <class Result> void expectSuccess(Result result) {
    if (result != VK_SUCCESS) std::exit(1);
}
