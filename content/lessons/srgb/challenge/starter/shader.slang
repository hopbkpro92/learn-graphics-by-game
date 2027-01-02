struct VertexInput {
    // From buffer 0, for each vertex
    [[vk::location(0)]] float3 position;
    [[vk::location(1)]] float3 color;
    [[vk::location(2)]] float2 uv;
    // From buffer 1, for each instance: the 4 columns of the model matrix
    [[vk::location(3)]] float4 modelX;
    [[vk::location(4)]] float4 modelY;
    [[vk::location(5)]] float4 modelZ;
    [[vk::location(6)]] float4 modelPlace;
};

struct VertexOutput {
    float4 position : SV_Position;
    float3 color;
    float2 uv;
};

// The same for the whole picture
struct Scene {
    column_major float4x4 viewProjection;
};
[[vk::binding(0, 0)]] ConstantBuffer<Scene> scene;

[[vk::binding(1, 0)]] Sampler2D surface;

[shader("vertex")]
VertexOutput vertexMain(VertexInput input) {
    // The same as matrix * float4(position, 1)
    float4 world = input.modelX * input.position.x + input.modelY * input.position.y + input.modelZ * input.position.z + input.modelPlace;
    VertexOutput output;
    output.position = mul(scene.viewProjection, world);
    output.color = input.color;
    output.uv = input.uv;
    return output;
}

[shader("fragment")]
float4 fragmentMain(VertexOutput input) : SV_Target {
    return float4(surface.Sample(input.uv).rgb * input.color, 1);
}
