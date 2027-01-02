// Draws the bars
[[vk::binding(1, 0)]] StructuredBuffer<uint> bars;

[shader("vertex")]
float4 vertexMain(uint index : SV_VertexID) : SV_Position {
    return float4(index == 1 ? 3 : -1, index == 2 ? 3 : -1, 0, 1);
}

[shader("fragment")]
float4 fragmentMain(float4 position : SV_Position) : SV_Target {
    return float(position.y) < bars[uint(position.x) / 4] ? float4(1, 0.5, 0, 1) : float4(0, 0, 0, 1);
}
