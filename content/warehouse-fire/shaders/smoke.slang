// Draws the smoke. particles.slang moves it, and draws the fire.
struct Particle {
    float3 position;
    float age;
    float3 velocity;
    float lifetime;
};

[[vk::binding(1, 0)]] StructuredBuffer<Particle> drawn;
[[vk::binding(2, 0)]] Sampler2D sceneDepth; // The depth of the warehouse, one value for each pixel of the picture

struct Constants {
    column_major float4x4 viewProjection;
    float3 right; // Of the camera
    uint frame;
    float3 up;
};
[[vk::push_constant]] Constants constants;

struct VertexOutput {
    float4 position : SV_Position;
    float2 corner; // From -1 to 1 across the square, with 0 in the middle
    float opacity; // How much of the scene behind it the smoke hides
};

static const float2 CORNERS[6] = {{-1, -1}, {1, -1}, {1, 1}, {1, 1}, {-1, 1}, {-1, -1}};
static const float3 GRAY = float3(0.03, 0.028, 0.026);
static const float SOFT = 0.8; // In meters

[shader("vertex")]
VertexOutput vertexMain(uint vertex : SV_VulkanVertexID, uint id : SV_VulkanInstanceID) {
    Particle p = drawn[id];
    float life = saturate(p.age / p.lifetime);
    float size = lerp(0.16, 0.9, life); // Smoke spreads, and gets thinner
    VertexOutput output;
    output.corner = CORNERS[vertex];
    output.opacity = 0.5 * smoothstep(0, 0.15, life) * (1 - life);
    float3 corner = p.position + (constants.right * output.corner.x + constants.up * output.corner.y) * size;
    output.position = mul(constants.viewProjection, float4(corner, 1));
    return output;
}

// The depth buffer does not hold meters. This turns one of its values into the distance from the camera, in meters.
float distanceOf(float depth) {
    const float NEAR = 0.1, FAR = 100;
    return NEAR * FAR / (FAR - depth * (FAR - NEAR));
}

// 0 where the smoke touches something solid, 1 where there are SOFT meters or more between them
float softness(float smokeDepth, float solidDepth) {
    return clamp((distanceOf(solidDepth) - distanceOf(smokeDepth)) / SOFT, 0, 1);
}

[shader("fragment")]
float4 fragmentMain(VertexOutput input) : SV_Target {
    float glow = max(1 - length(input.corner), 0);
    float solidDepth = sceneDepth.Load(int3(int2(input.position.xy), 0)).r;
    return float4(GRAY, input.opacity * glow * softness(input.position.z, solidDepth));
}
