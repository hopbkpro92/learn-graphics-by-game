struct VertexInput {
    // From buffer 0, for each vertex
    [[vk::location(0)]] float3 position;
    [[vk::location(1)]] float3 normal;
    [[vk::location(2)]] float2 uv;
    // From buffer 1, for each instance: the 4 columns of the model matrix
    [[vk::location(3)]] float4 modelX;
    [[vk::location(4)]] float4 modelY;
    [[vk::location(5)]] float4 modelZ;
    [[vk::location(6)]] float4 modelPlace;
};

struct VertexOutput {
    float4 position : SV_Position;
    float3 normal;
    float3 world; // Where this point is in the warehouse
    float2 uv;
};

// The same for the whole picture
struct Scene {
    column_major float4x4 viewProjection;
    float3 lampPosition;
    float lampPower;
};
[[vk::binding(0, 0)]] ConstantBuffer<Scene> scene;

[[vk::binding(1, 0)]] Sampler2D surface;

[shader("vertex")]
VertexOutput vertexMain(VertexInput input) {
    // The same as matrix * float4(position, 1)
    float4 world = input.modelX * input.position.x + input.modelY * input.position.y + input.modelZ * input.position.z + input.modelPlace;
    VertexOutput output;
    output.position = mul(scene.viewProjection, world);
    output.world = world.xyz;
    // >>> edit: normal
    // Turn the normal together with the object. Divide each column by its squared length, dot(column, column).
    // The model matrix also moves objects, but a direction does not move: leave modelPlace out.
    output.normal = input.normal;
    // <<< edit
    output.uv = input.uv;
    return output;
}

[shader("fragment")]
float4 fragmentMain(VertexOutput input) : SV_Target {
    float3 color = surface.Sample(input.uv).rgb;
    float3 ambient = float3(0.04); // A little light that comes from everywhere
    // >>> edit: light
    // 1. The normal, with length 1 again
    // 2. The vector from this point to the lamp, its length, and its direction
    // 3. How much the surface faces the lamp: a dot product, but never below 0
    // 4. Light = ambient + scene.lampPower * that number / the squared distance
    return float4(color, 1);
    // <<< edit
}
