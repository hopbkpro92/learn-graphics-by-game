// Linked into the Learner's program so that it can read and write files straight from mapped Vulkan memory.
// While recording, GFXReconstruct protects that memory and notices a write by the fault it causes. That works for
// writes the program makes itself, but when the kernel makes them, as in read(), the call fails with EFAULT instead.
// So: cause the fault here, then call again. This only makes recording work; it protects nothing.
#include <algorithm>
#include <cerrno>
#include <cstdio>
#include <cstring>
#include <dlfcn.h>
#include <sys/uio.h>
#include <unistd.h>

#define EXPORT extern "C" __attribute__((visibility("default")))

namespace {

template <class F> F next(const char* name) { return reinterpret_cast<F>(dlsym(RTLD_NEXT, name)); }

enum class Touch { read, write };

void touch(const void* start, size_t size, Touch how) {
    if (size == 0) return;
    static const size_t page = sysconf(_SC_PAGESIZE);
    auto* first = static_cast<volatile char*>(const_cast<void*>(start));
    for (size_t i = 0; i < size; i += page) {
        char c = first[i];
        if (how == Touch::write) first[i] = c;
    }
    char c = first[size - 1];
    if (how == Touch::write) first[size - 1] = c;
}

template <class Call> ssize_t retry(Call call, const iovec* parts, int count, Touch how) {
    const ssize_t result = call();
    if (result >= 0 || errno != EFAULT) return result;
    for (int i = 0; i < count; i++) {
        // An address that is really wrong must still fail, not crash: 0 is the one programs pass by mistake.
        if (!parts[i].iov_base && parts[i].iov_len) { errno = EFAULT; return -1; }
        touch(parts[i].iov_base, parts[i].iov_len, how);
    }
    return call();
}

} // namespace

EXPORT ssize_t read(int file, void* to, size_t size) {
    static const auto real = next<ssize_t (*)(int, void*, size_t)>("read");
    const iovec part{to, size};
    return retry([&] { return real(file, to, size); }, &part, 1, Touch::write);
}
EXPORT ssize_t readv(int file, const iovec* parts, int count) {
    static const auto real = next<ssize_t (*)(int, const iovec*, int)>("readv");
    return retry([&] { return real(file, parts, count); }, parts, count, Touch::write);
}
EXPORT ssize_t write(int file, const void* from, size_t size) {
    static const auto real = next<ssize_t (*)(int, const void*, size_t)>("write");
    const iovec part{const_cast<void*>(from), size};
    return retry([&] { return real(file, from, size); }, &part, 1, Touch::read);
}
EXPORT ssize_t writev(int file, const iovec* parts, int count) {
    static const auto real = next<ssize_t (*)(int, const iovec*, int)>("writev");
    return retry([&] { return real(file, parts, count); }, parts, count, Touch::read);
}

// The C library calls its own read and write from these, not the ones above, so large blocks go through a buffer.
EXPORT size_t fread(void* to, size_t size, size_t count, FILE* file) {
    static const auto real = next<size_t (*)(void*, size_t, size_t, FILE*)>("fread");
    const size_t total = size * count;
    size_t done = 0;
    char buffer[16384];
    while (done < total) {
        const size_t wanted = std::min(sizeof buffer, total - done), got = real(buffer, 1, wanted, file);
        std::memcpy(static_cast<char*>(to) + done, buffer, got);
        done += got;
        if (got < wanted) break;
    }
    return size ? done / size : 0;
}
EXPORT size_t fwrite(const void* from, size_t size, size_t count, FILE* file) {
    static const auto real = next<size_t (*)(const void*, size_t, size_t, FILE*)>("fwrite");
    const size_t total = size * count;
    size_t done = 0;
    char buffer[16384];
    while (done < total) {
        const size_t wanted = std::min(sizeof buffer, total - done);
        std::memcpy(buffer, static_cast<const char*>(from) + done, wanted);
        const size_t put = real(buffer, 1, wanted, file);
        done += put;
        if (put < wanted) break;
    }
    return size ? done / size : 0;
}
