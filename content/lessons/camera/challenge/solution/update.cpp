    camera.yaw += input.turn;
    camera.pitch = glm::clamp(camera.pitch + input.look, -89.0f, 89.0f);

    float yaw = glm::radians(camera.yaw);
    glm::vec3 forward(std::sin(yaw), 0, -std::cos(yaw)), right(std::cos(yaw), 0, std::sin(yaw));
    glm::vec3 direction(0);
    if (input.forward) direction += forward;
    if (input.backward) direction -= forward;
    if (input.right) direction += right;
    if (input.left) direction -= right;
    // Without a key there is no direction, and normalize would divide by 0
    if (glm::length(direction) > 0) camera.position += glm::normalize(direction) * SPEED * SECONDS_PER_FRAME;
