#include "fail.h"
#include <cstdio>
#include <cstdlib>
#ifdef _WIN32
#include <windows.h>
#endif

void fail(const std::string& message) {
    std::fprintf(stderr, "%s\n", message.c_str());
#ifdef _WIN32
    MessageBoxA(nullptr, message.c_str(), "Learner Renderer", MB_OK | MB_ICONERROR);
#endif
    std::exit(1);
}
