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
[[vk::binding(2, 0)]] Sampler2D<float> shadowMap;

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

// 1 if the light of the main lamp reaches this point of the warehouse, and 0 if something is in the way
float litByLamp(float3 world) {
    // >>> edit: lit
    // 1. Multiply scene.lampMatrix by the point, as in the vertex shader, and divide x, y and z by w.
    //    Now z is how deep the point is, as seen from the lamp.
    // 2. x and y go from -1 to 1. Turn them into texture coordinates from 0 to 1.
    // 3. Read the depth there from shadowMap. It is that of the first surface the light hits.
    // 4. The point is lit if it is not deeper than that. Points deeper than 1 are out of reach for the map: take them as lit.
    return 1;
    // <<< edit
}

[shader("fragment")]
float4 fragmentMain(VertexOutput input) : SV_Target {
    float3 color = surface.Sample(input.uv).rgb;
    float3 ambient = float3(0.03); // A little light that comes from everywhere
    float3 normal = normalize(input.normal);
    float3 toEye = normalize(scene.eye - input.world);
    float3 diffuse = ambient, highlight = float3(0);
    float lit = litByLamp(input.world); // New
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
