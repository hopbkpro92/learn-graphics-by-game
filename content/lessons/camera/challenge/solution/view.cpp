    float yaw = glm::radians(camera.yaw), pitch = glm::radians(camera.pitch);
    glm::vec3 look(std::cos(pitch) * std::sin(yaw), std::sin(pitch), -std::cos(pitch) * std::cos(yaw));
    return glm::lookAt(camera.position, camera.position + look, glm::vec3(0, 1, 0));
