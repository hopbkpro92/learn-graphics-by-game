// The picture to write. Its format must be the one of the image in main.cpp.
[[vk::binding(0, 0)]] [[vk::image_format("rgba8")]] RWTexture2D<float4> picture;

static const float2 SIZE = float2(512, 512);

// One workgroup is 8 x 8 threads, and each thread calculates one pixel: pixel.xy
[shader("compute")]
[numthreads(8, 8, 1)]
void computeMain(uint3 pixel : SV_DispatchThreadID) {
    // From -1 to 1 across the picture, with 0 in the middle
    float2 place = (float2(pixel.xy) + 0.5) / SIZE * 2 - 1;
    // >>> edit: glow
    // 1 in the middle, 0 at a distance of 1 and beyond. Then squared, so that it fades out gently.
    float glow = 0;
    // <<< edit
    picture[pixel.xy] = float4(float3(1, 0.55, 0.2) * glow, 1);
}
