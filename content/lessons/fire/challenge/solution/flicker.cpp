    float flicker = 1 + 0.2f * std::sin(time * 17) + 0.15f * std::sin(time * 31);
    return color * flicker;
