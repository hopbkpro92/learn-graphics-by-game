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
    column_major float4x4 lampMatrix; // From the warehouse to what the main lamp sees
    float3 eye; // Where the camera is
    Light lights[LIGHT_COUNT];
};
[[vk::binding(0, 0)]] ConstantBuffer<Scene> scene;

[[vk::binding(1, 0)]] Sampler2D surface;
[[vk::binding(2, 0)]] Sampler2DShadow shadowMap; // New: its sampler compares

static const float PIXEL = 1.0 / 1024; // The size of a pixel of the shadow map, in texture coordinates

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

// How much light of the main lamp reaches this point of the warehouse, from 0 to 1
float litByLamp(float3 world) {
    float4 clip = mul(scene.lampMatrix, float4(world, 1));
    float3 seen = clip.xyz / clip.w;
    if (seen.z > 1) return 1;
    // >>> edit: soft
    // Compare with 9 places instead of one: this pixel of the map and its 8 neighbors.
    // They are PIXEL apart. Return the average of the 9 results.
    return shadowMap.SampleCmpLevelZero(seen.xy * 0.5 + 0.5, seen.z);
    // <<< edit
}

[shader("fragment")]
float4 fragmentMain(VertexOutput input) : SV_Target {
    float3 color = surface.Sample(input.uv).rgb;
    float3 ambient = float3(0.03); // A little light that comes from everywhere
    float3 normal = normalize(input.normal);
    float3 toEye = normalize(scene.eye - input.world);
    float3 diffuse = ambient, highlight = float3(0);
    float lit = litByLamp(input.world);
    for (int i = 0; i < LIGHT_COUNT; i++) {
        float3 toLight = scene.lights[i].position - input.world;
        float distance = length(toLight);
        toLight /= distance;
        float3 arriving = scene.lights[i].color / (distance * distance);
        if (i == 0) arriving *= lit; // Only the main lamp casts shadows
        float facing = dot(normal, toLight);
        if (facing <= 0) continue; // The light is behind the surface
        diffuse += arriving * facing;
        float3 halfway = normalize(toLight + toEye);
        highlight += arriving * material.strength * pow(max(dot(normal, halfway), 0), material.shininess);
    }
    return float4(color * diffuse + highlight, 1);
}
