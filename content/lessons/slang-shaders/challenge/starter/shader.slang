// One triangle, so large that it covers the whole image. uv goes from (0, 0) at the top left to (1, 1) at the bottom right.
static const float2 corners[3] = { float2(0, 0), float2(2, 0), float2(0, 2) };

static const float3 skyTop = float3(0.10, 0.15, 0.45);
static const float3 skyBottom = float3(1.00, 0.55, 0.25);

// What the vertex shader hands to the fragment shader
struct VertexOutput {
    float4 position : SV_Position;
    float2 uv;
};

// Runs 3 times, once per vertex
[shader("vertex")]
VertexOutput vertexMain(uint id : SV_VertexID) {
    VertexOutput output;
    // >>> edit: vertex
    output.position = float4(0, 0, 0, 1);
    output.uv = float2(0, 0);
    // <<< edit
    return output;
}

// Runs once per pixel the triangle covers
[shader("fragment")]
float4 fragmentMain(VertexOutput input) : SV_Target {
    // >>> edit: fragment
    return float4(1, 1, 1, 1);
    // <<< edit
}
