static const float2 positions[3] = { float2(0.0, -0.6), float2(0.6, 0.6), float2(-0.6, 0.6) };
static const float3 colors[3] = { float3(1, 0, 0), float3(0, 1, 0), float3(0, 0, 1) };

struct VSOut { float4 pos : SV_Position; float3 color; };

[shader("vertex")]
VSOut vertexMain(uint id : SV_VertexID) {
    VSOut o;
    o.pos = float4(positions[id], 0.0, 1.0);
    o.color = colors[id];
    return o;
}

[shader("fragment")]
float4 fragmentMain(VSOut v) : SV_Target {
    // >>> edit: fragment
    return float4(v.color, 1.0);
    // <<< edit
}
