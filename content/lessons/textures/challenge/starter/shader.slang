struct VertexInput {
    [[vk::location(0)]] float3 position;
    [[vk::location(1)]] float3 color;
    [[vk::location(2)]] float2 uv;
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

// A texture together with its sampler
[[vk::binding(1, 0)]] Sampler2D crate;

// Different for each object
struct Object {
    column_major float4x4 model;
};
[[vk::push_constant]] Object object;

[shader("vertex")]
VertexOutput vertexMain(VertexInput input) {
    VertexOutput output;
    output.position = mul(scene.viewProjection, mul(object.model, float4(input.position, 1)));
    output.color = input.color;
    output.uv = input.uv;
    return output;
}

[shader("fragment")]
float4 fragmentMain(VertexOutput input) : SV_Target {
    // >>> edit: sample
    // Read the color of `crate` at input.uv
    float3 wood = float3(1, 1, 1);
    // <<< edit
    return float4(wood * input.color, 1);
}
