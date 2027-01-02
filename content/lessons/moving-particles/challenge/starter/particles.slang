// 32 bytes, in the same order as in main.cpp
struct Particle {
    float3 position;
    float age; // In seconds. Below 0, the particle is still waiting for its start.
    float3 velocity; // In meters per second
    float lifetime;
};

static const uint COUNT = 10000;
static const float STEP = 1.0 / 30; // One frame, in seconds
static const float3 GRAVITY = float3(0, -9.8, 0); // Meters per second, added in every second

[[vk::binding(0, 0)]] RWStructuredBuffer<Particle> particles;

// One workgroup is 64 threads, and each thread moves one particle
[shader("compute")]
[numthreads(64, 1, 1)]
void computeMain(uint3 thread : SV_DispatchThreadID) {
    uint id = thread.x;
    if (id >= COUNT) return; // The last workgroup may have more threads than there are particles
    Particle p = particles[id];
    p.age += STEP;
    if (p.age > 0) {
        // >>> edit: move
        // First change p.velocity by GRAVITY, then p.position by the new velocity. Both only for the length of one STEP.
        // <<< edit
    }
    particles[id] = p;
}

struct VertexOutput {
    float4 position : SV_Position;
    float size : SV_PointSize;
    float3 color;
};

[shader("vertex")]
VertexOutput vertexMain(float3 position, float3 velocity) {
    VertexOutput output;
    // Seen from the front, without perspective: the picture is 2.4 meters high
    output.position = float4(position.x / 1.2, 0.8 - position.y / 1.2, 0, 1);
    output.size = 1;
    output.color = lerp(float3(1, 0.1, 0.02), float3(1, 0.8, 0.3), saturate(length(velocity) / 4)); // Fast is yellow, slow is red
    return output;
}

[shader("fragment")]
float4 fragmentMain(float3 color) : SV_Target {
    return float4(color, 1);
}
