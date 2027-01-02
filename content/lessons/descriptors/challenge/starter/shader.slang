struct VertexInput {
    [[vk::location(0)]] float3 position;
    [[vk::location(1)]] float3 color;
};

struct VertexOutput {
    float4 position : SV_Position;
    float3 color;
};

// The same for the whole picture
struct Scene {
    column_major float4x4 viewProjection;
};
[[vk::binding(0, 0)]] ConstantBuffer<Scene> scene; // binding 0 in set 0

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
    return output;
}

[shader("fragment")]
float4 fragmentMain(VertexOutput input) : SV_Target {
    return float4(input.color, 1);
}
