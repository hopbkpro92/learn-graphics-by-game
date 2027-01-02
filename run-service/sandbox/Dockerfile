# The image every Run executes in: compiler, Slang, glslang for GLSL, Vulkan validation layers and lavapipe (Vulkan on the CPU).
# It also holds the tools to record a program's Vulkan calls and to replay them (see entry.sh).
FROM debian:trixie-slim AS slang
ADD --checksum=sha256:043e3a4e6ad9a22354e4eb7f4ee4738557f65c49bf6174d22b5369d45707c633 https://github.com/shader-slang/slang/releases/download/v2026.24.2/slang-2026.24.2-linux-x86_64-glibc-2.28.tar.gz /slang.tgz
RUN mkdir /opt/slang && tar -xzf /slang.tgz -C /opt/slang

# GFXReconstruct is only published for Linux inside the Vulkan SDK. Same version as Debian's Vulkan packages.
FROM debian:trixie-slim AS gfxreconstruct
RUN apt-get update && apt-get install -y --no-install-recommends xz-utils && rm -rf /var/lib/apt/lists/*
ADD --checksum=sha256:616a25a9d8b33336e83957f97ca273b8e95461649723354300d02c26ae52a1f6 https://sdk.lunarg.com/sdk/download/1.4.309.0/linux/vulkansdk-linux-x86_64-1.4.309.0.tar.xz /sdk.tar.xz
RUN mkdir /sdk && tar -xJf /sdk.tar.xz -C /sdk --strip-components 2 --wildcards \
      '*/bin/gfxrecon-replay' '*/bin/gfxrecon-convert' '*/lib/libVkLayer_gfxreconstruct.so' '*/explicit_layer.d/VkLayer_gfxreconstruct.json'

FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
      g++ libvulkan-dev libglm-dev libstb-dev glslang-tools spirv-tools vulkan-validationlayers mesa-vulkan-drivers \
    && rm -rf /var/lib/apt/lists/*
COPY --from=slang /opt/slang/bin /opt/slang/bin
COPY --from=slang /opt/slang/lib /opt/slang/lib
COPY --from=gfxreconstruct /sdk/bin/ /usr/local/bin/
COPY --from=gfxreconstruct /sdk/lib/libVkLayer_gfxreconstruct.so /usr/local/lib/
COPY --from=gfxreconstruct /sdk/share/vulkan/explicit_layer.d/VkLayer_gfxreconstruct.json /usr/share/vulkan/explicit_layer.d/
COPY include/ /usr/local/include/
# Reads glTF files. One header, under the MIT License. Debian has no package for it.
ADD --chmod=644 --checksum=sha256:e378a21c084bf1f288bb799de827bb26906efb024255f1ecf1705ea13f11c6ec https://raw.githubusercontent.com/jkuhlmann/cgltf/v1.15/cgltf.h /usr/local/src/cgltf/cgltf.h
COPY guard_layer.cpp readback_layer.cpp recordable_io.cpp load_image.cpp load_model.cpp /usr/local/src/
COPY VkLayer_LGBG_guard.json VkLayer_LGBG_readback.json /usr/share/vulkan/explicit_layer.d/
RUN for layer in guard readback; do \
      g++ -std=c++20 -O2 -Wall -Wextra -Werror -Wno-missing-field-initializers -shared -fPIC -fvisibility=hidden \
        /usr/local/src/${layer}_layer.cpp -o /usr/local/lib/libVkLayer_LGBG_$layer.so || exit 1; \
    done && \
    g++ -std=c++20 -O2 -Wall -Wextra -Werror -shared -fPIC -fvisibility=hidden \
      /usr/local/src/recordable_io.cpp -o /usr/local/lib/librecordable_io.so && \
    for file in load_image load_model; do \
      g++ -std=c++20 -O2 -isystem /usr/local/src/cgltf -c /usr/local/src/$file.cpp -o /tmp/$file.o && \
        ar rcs /usr/local/lib/lib$file.a /tmp/$file.o && rm /tmp/$file.o || exit 1; \
    done && ldconfig
COPY vk_layer_settings.txt /etc/run/vk_layer_settings.txt
COPY entry.sh /usr/local/bin/entry.sh
ENV PATH=/opt/slang/bin:/usr/local/bin:/usr/bin:/bin \
    VK_DRIVER_FILES=/usr/share/vulkan/icd.d/lvp_icd.json \
    MESA_SHADER_CACHE_DISABLE=true LP_NUM_THREADS=2 HOME=/work TMPDIR=/work
USER 10001:10001
WORKDIR /work
ENTRYPOINT ["sh", "/usr/local/bin/entry.sh"]
