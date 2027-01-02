// 32 bytes, in the same order as in main.cpp
struct Particle {
    float3 position;
    float age; // In seconds
    float3 velocity; // In meters per second
    float lifetime; // At this age, the flame has gone out
};

static const uint FIRE_COUNT = 10000; // The particles after these are smoke
static const uint COUNT = FIRE_COUNT + 300;
static const float STEP = 1.0 / 30; // One frame, in seconds
static const float3 DRUM = float3(1.0, 0, 0.3); // FIRE_DRUM in scene.h

[[vk::binding(0, 0)]] RWStructuredBuffer<Particle> particles;
[[vk::binding(1, 0)]] StructuredBuffer<Particle> drawn; // The same buffer. The vertex shader only reads it.

struct Constants {
    column_major float4x4 viewProjection;
    float3 right; // Of the camera
    uint frame; // The number of this frame
    float3 up;
};
[[vk::push_constant]] Constants constants;

// A number from 0 to 1 that looks random. The same seed always gives the same numbers, one after another.
float random(inout uint seed) {
    seed = seed * 747796405u + 2891336453u;
    uint word = ((seed >> ((seed >> 28) + 4)) ^ seed) * 277803737u;
    return float((word >> 22) ^ word) / 4294967295.0;
}

// A new particle in the opening of the drum. Each one is different, and the next time it is different again.
Particle birth(uint id) {
    uint seed = id * 1973 + constants.frame * 9277 + 26699;
    float angle = random(seed) * 6.2832, radius = sqrt(random(seed));
    float3 side = float3(cos(angle), 0, sin(angle));
    Particle p;
    p.age = 0;
    if (id >= FIRE_COUNT) { // Smoke starts where the flames end. It is slower, and lives longer.
        p.position = DRUM + side * radius * 0.25 + float3(0, 1.6, 0);
        p.velocity = side * 0.12 + float3(0, 0.15 + 0.5 * random(seed), 0);
        p.lifetime = 2.6 + 1.4 * random(seed);
        return p;
    }
    p.position = DRUM + side * radius * 0.33 + float3(0, 0.95, 0);
    p.velocity = side * 0.25 + float3(0, 1.6 + 1.3 * random(seed), 0);
    p.lifetime = 0.5 + 0.9 * random(seed) * (1.2 - radius); // The flames in the middle live longer, so they get higher
    return p;
}

[shader("compute")]
[numthreads(64, 1, 1)]
void computeMain(uint3 thread : SV_DispatchThreadID) {
    uint id = thread.x;
    if (id >= COUNT) return;
    Particle p = particles[id];
    p.age += STEP;
    if (p.age > p.lifetime) p = birth(id);
    // Hot air rises, rushes towards the middle, and whirls around. Smoke whirls less,
    // and a draft carries it over the crates.
    float whirl = id < FIRE_COUNT ? 1.3 : 0.25, pull = id < FIRE_COUNT ? 7 : 0, draft = id < FIRE_COUNT ? 0 : 0.9;
    float time = constants.frame * STEP;
    p.velocity.x += (sin(p.position.y * 5 - time * 9) * whirl - (p.position.x - DRUM.x) * pull - draft) * STEP;
    p.velocity.z += (cos(p.position.y * 4 - time * 7) * whirl - (p.position.z - DRUM.z) * pull - draft) * STEP;
    p.position += p.velocity * STEP;
    particles[id] = p;
}

struct VertexOutput {
    float4 position : SV_Position;
    float2 corner; // From -1 to 1 across the square, with 0 in the middle
    float3 color;
};

static const float2 CORNERS[6] = {{-1, -1}, {1, -1}, {1, 1}, {1, 1}, {-1, 1}, {-1, -1}};
static const float3 YOUNG = float3(0.2, 0.05, 0.006), OLD = float3(0.2, 0.01, 0.001); // Yellow-orange and dark red
static const float YOUNG_SIZE = 0.1, OLD_SIZE = 0.04; // In meters

// Lesson 27: six vertices for each particle
[shader("vertex")]
VertexOutput vertexMain(uint vertex : SV_VulkanVertexID, uint id : SV_VulkanInstanceID) {
    Particle p = drawn[id];
    float life = saturate(p.age / p.lifetime); // 0 at birth, 1 at the end
    float3 color = YOUNG;
    float size = YOUNG_SIZE;
    color = lerp(YOUNG, OLD, life) * (1 - life);
    size = lerp(YOUNG_SIZE, OLD_SIZE, life);
    VertexOutput output;
    output.corner = CORNERS[vertex];
    output.color = color;
    float3 corner = p.position + (constants.right * output.corner.x + constants.up * output.corner.y) * size;
    output.position = mul(constants.viewProjection, float4(corner, 1));
    return output;
}

// Lesson 25: a glow that fades out towards the edge
[shader("fragment")]
float4 fragmentMain(VertexOutput input) : SV_Target {
    float glow = max(1 - length(input.corner), 0);
    return float4(input.color * glow * glow, 1);
}
