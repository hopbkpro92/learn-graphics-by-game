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

static const int LIGHT_COUNT = 3;
struct Light {
    float3 position;
    float3 color; // How strong it is, in red, green and blue
};

// The same for the whole picture
struct Scene {
    column_major float4x4 viewProjection;
    float3 eye; // Where the camera is
    Light lights[LIGHT_COUNT];
};
[[vk::binding(0, 0)]] ConstantBuffer<Scene> scene;

[[vk::binding(1, 0)]] Sampler2D surface;

// What the object is made of
struct Material {
    float strength;
    float shininess;
};
[[vk::push_constant]] Material material;

[shader("vertex")]
VertexOutput vertexMain(VertexInput input) {
    // The same as matrix * float4(position, 1)
    float4 world = input.modelX * input.position.x + input.modelY * input.position.y + input.modelZ * input.position.z + input.modelPlace;
    VertexOutput output;
    output.position = mul(scene.viewProjection, world);
    output.world = world.xyz;
    output.normal = input.modelX.xyz / dot(input.modelX.xyz, input.modelX.xyz) * input.normal.x
                  + input.modelY.xyz / dot(input.modelY.xyz, input.modelY.xyz) * input.normal.y
                  + input.modelZ.xyz / dot(input.modelZ.xyz, input.modelZ.xyz) * input.normal.z;
    output.uv = input.uv;
    return output;
}

[shader("fragment")]
float4 fragmentMain(VertexOutput input) : SV_Target {
    float3 color = surface.Sample(input.uv).rgb;
    float3 ambient = float3(0.03); // A little light that comes from everywhere
    // >>> edit: light
    // 1. Go through all LIGHT_COUNT lights, and add up what each one gives
    // 2. New, for each light: the direction to the eye, and the half vector between it and the direction to the light
    // 3. Highlight = material.strength * the dot product of normal and half vector, to the power of material.shininess.
    //    There is none where the surface faces away from the light.
    // 4. The highlight has the color of the light only. Do not multiply it by `color`.
    float3 normal = normalize(input.normal);
    Light lamp = scene.lights[0];
    float3 toLamp = lamp.position - input.world;
    float distance = length(toLamp);
    float facing = max(dot(normal, toLamp / distance), 0);
    return float4(color * (ambient + lamp.color * facing / (distance * distance)), 1);
    // <<< edit
}
