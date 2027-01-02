struct VertexInput {
    [[vk::location(0)]] float3 position;
    [[vk::location(1)]] float3 color;
};

struct VertexOutput {
    float4 position : SV_Position;
    float3 color;
};

struct Transform {
    column_major float4x4 mvp; // GLM stores matrices column by column
};
[[vk::push_constant]] Transform transform;

[shader("vertex")]
VertexOutput vertexMain(VertexInput input) {
    VertexOutput output;
    output.position = mul(transform.mvp, float4(input.position, 1));
    output.color = input.color;
    return output;
}

[shader("fragment")]
float4 fragmentMain(VertexOutput input) : SV_Target {
    return float4(input.color, 1);
}
