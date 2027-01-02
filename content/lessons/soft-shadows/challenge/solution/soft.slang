    float sum = 0;
    for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
            sum += shadowMap.SampleCmpLevelZero(seen.xy * 0.5 + 0.5 + float2(x, y) * PIXEL, seen.z);
        }
    }
    return sum / 9;
