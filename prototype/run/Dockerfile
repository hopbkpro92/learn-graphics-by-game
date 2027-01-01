# PROTOTYPE - throwaway. Answers: is a sandboxed CPU-rendered Vulkan Run fast and small enough?
FROM debian:trixie-slim AS slang
ADD --checksum=sha256:043e3a4e6ad9a22354e4eb7f4ee4738557f65c49bf6174d22b5369d45707c633 https://github.com/shader-slang/slang/releases/download/v2026.24.2/slang-2026.24.2-linux-x86_64-glibc-2.28.tar.gz /slang.tgz
RUN mkdir /opt/slang && tar -xzf /slang.tgz -C /opt/slang

FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
      g++ libvulkan-dev vulkan-validationlayers mesa-vulkan-drivers netpbm time \
    && rm -rf /var/lib/apt/lists/*
COPY --from=slang /opt/slang/bin /opt/slang/bin
COPY --from=slang /opt/slang/lib /opt/slang/lib
COPY vk_layer_settings.txt /etc/run/vk_layer_settings.txt
COPY entry.sh /usr/local/bin/entry.sh
RUN chmod 755 /usr/local/bin/entry.sh && useradd -u 10001 -M runner
ENV PATH=/opt/slang/bin:/usr/local/bin:/usr/bin:/bin \
    VK_DRIVER_FILES=/usr/share/vulkan/icd.d/lvp_icd.json \
    VK_INSTANCE_LAYERS=VK_LAYER_KHRONOS_validation \
    VK_LAYER_SETTINGS_PATH=/etc/run/vk_layer_settings.txt \
    MESA_SHADER_CACHE_DISABLE=true LP_NUM_THREADS=2 HOME=/work
USER 10001
WORKDIR /work
ENTRYPOINT ["sh", "/usr/local/bin/entry.sh"]
