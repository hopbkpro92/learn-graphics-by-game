// Each frame, every bar grows
[[vk::binding(0, 0)]] RWStructuredBuffer<uint> bars;

[shader("compute")]
[numthreads(4, 1, 1)]
void computeMain(uint3 id : SV_DispatchThreadID) {
    // >>> edit: grow
    // <<< edit
}
