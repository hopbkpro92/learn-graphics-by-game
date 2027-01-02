#pragma once
#include <string>

/// Shows why the program cannot go on, and ends it.
[[noreturn]] void fail(const std::string& message);
