// 32 bytes, in the same order as in main.cpp
struct Particle {
    float3 position;
    float age; // In seconds. Below 0, the particle is still waiting for its start.
    float3 velocity;
    float lifetime; // At this age, the spark has gone out
};

static const uint COUNT = 10000;
static const float STEP = 1.0 / 30; // One frame, in seconds
static const float3 GRAVITY = float3(0, -9.8, 0);

[[vk::binding(0, 0)]] RWStructuredBuffer<Particle> particles;
[[vk::binding(1, 0)]] StructuredBuffer<Particle> drawn; // The same buffer. The vertex shader only reads it.

struct Constants {
    column_major float4x4 viewProjection;
    float3 right; // Of the camera: to the right and up in the picture. Both are 1 meter long.
    float3 up;
};
[[vk::push_constant]] Constants camera;

// Lesson 26
[shader("compute")]
[numthreads(64, 1, 1)]
void computeMain(uint3 thread : SV_DispatchThreadID) {
    uint id = thread.x;
    if (id >= COUNT) return;
    Particle p = particles[id];
    p.age += STEP;
    if (p.age > 0) {
        p.velocity += GRAVITY * STEP;
        p.position += p.velocity * STEP;
    }
    particles[id] = p;
}

struct VertexOutput {
    float4 position : SV_Position;
    float2 corner; // From -1 to 1 across the square, with 0 in the middle
    float3 color;
};

static const float2 CORNERS[6] = {{-1, -1}, {1, -1}, {1, 1}, {1, 1}, {-1, 1}, {-1, -1}};

// Six vertices for each particle: the two triangles of a square
[shader("vertex")]
VertexOutput vertexMain(uint vertex : SV_VulkanVertexID, uint id : SV_VulkanInstanceID) {
    Particle p = drawn[id];
    float life = saturate(p.age / p.lifetime); // 0 at the start, 1 at the end
    float size = p.age > 0 ? 0.035 : 0; // From the middle of the square to its side, in meters
    VertexOutput output;
    output.corner = CORNERS[vertex];
    output.color = lerp(float3(1, 0.5, 0.12), float3(1, 0.08, 0.01), life) * (1 - life);
    float3 corner = p.position;
    // >>> edit: billboard
    // Move the corner away from the middle: to the right by output.corner.x, up by output.corner.y, each multiplied by `size`
    // <<< edit
    output.position = mul(camera.viewProjection, float4(corner, 1));
    return output;
}

// Lesson 25: a glow that fades out towards the edge
[shader("fragment")]
float4 fragmentMain(VertexOutput input) : SV_Target {
    float glow = max(1 - length(input.corner), 0);
    return float4(input.color * glow * glow, 1);
}
