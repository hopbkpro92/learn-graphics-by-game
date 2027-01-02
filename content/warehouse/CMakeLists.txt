cmake_minimum_required(VERSION 3.24)
project(Warehouse LANGUAGES C CXX)

set(SHADER_LANGUAGE "slang" CACHE STRING "Which shaders to use: slang or glsl")
set_property(CACHE SHADER_LANGUAGE PROPERTY STRINGS slang glsl)

find_package(Vulkan QUIET)
if(NOT Vulkan_FOUND)
  message(FATAL_ERROR "The Vulkan SDK is missing. Install it from https://vulkan.lunarg.com, then restart Visual Studio.")
endif()

# GLFW opens the window, GLM does the math, stb_image and cgltf read the files. They are downloaded the first time.
include(FetchContent)
set(GLFW_BUILD_DOCS OFF CACHE BOOL "" FORCE)
set(GLFW_INSTALL OFF CACHE BOOL "" FORCE)
FetchContent_Declare(glfw URL https://github.com/glfw/glfw/archive/refs/tags/3.4.tar.gz URL_HASH SHA256=c038d34200234d071fae9345bc455e4a8f2f544ab60150765d7704e08f3dac01)
FetchContent_Declare(glm URL https://github.com/g-truc/glm/archive/refs/tags/1.0.1.tar.gz URL_HASH SHA256=9f3174561fd26904b23f0db5e560971cbf9b3cbda0b280f04d5c379d03bf234c)
FetchContent_Declare(stb URL https://github.com/nothings/stb/archive/21866938dc8288aec83f31bb02e655a0d3847cd7.tar.gz URL_HASH SHA256=53acae7521c3456309e5ca44a738819040e2c458b1a8e808d2950abbea5e146c)
FetchContent_Declare(cgltf URL https://github.com/jkuhlmann/cgltf/archive/refs/tags/v1.15.tar.gz URL_HASH SHA256=84e352092e5cd6aab7f66de62ddb66beb5e6f18d412ca9d12950d7a55bfef25a)
FetchContent_MakeAvailable(glfw glm stb cgltf)

add_executable(warehouse src/main.cpp src/fail.cpp src/load_image.cpp src/load_model.cpp)
target_compile_features(warehouse PRIVATE cxx_std_20)
target_include_directories(warehouse SYSTEM PRIVATE ${stb_SOURCE_DIR} ${cgltf_SOURCE_DIR})
target_link_libraries(warehouse PRIVATE Vulkan::Vulkan glfw glm::glm)
if(MSVC)
  target_compile_options(warehouse PRIVATE /utf-8 /W3)
endif()

# The shaders become SPIR-V, one file for each stage
set(SHADERS ${CMAKE_CURRENT_BINARY_DIR}/shaders)
set(SOURCES ${CMAKE_CURRENT_SOURCE_DIR}/shaders)
file(MAKE_DIRECTORY ${SHADERS})
if(SHADER_LANGUAGE STREQUAL "glsl")
  find_program(GLSLANG NAMES glslangValidator glslang HINTS $ENV{VULKAN_SDK}/Bin $ENV{VULKAN_SDK}/bin REQUIRED)
  add_custom_command(OUTPUT ${SHADERS}/vertex.spv DEPENDS ${SOURCES}/shader.vert
    COMMAND ${GLSLANG} -V --target-env vulkan1.3 ${SOURCES}/shader.vert -o ${SHADERS}/vertex.spv)
  add_custom_command(OUTPUT ${SHADERS}/fragment.spv DEPENDS ${SOURCES}/shader.frag
    COMMAND ${GLSLANG} -V --target-env vulkan1.3 ${SOURCES}/shader.frag -o ${SHADERS}/fragment.spv)
else()
  find_program(SLANGC slangc HINTS $ENV{VULKAN_SDK}/Bin $ENV{VULKAN_SDK}/bin)
  if(NOT SLANGC)
    message(FATAL_ERROR "slangc is missing. Install a newer Vulkan SDK, or set SHADER_LANGUAGE to glsl.")
  endif()
  set(SLANG_OPTIONS -target spirv -profile spirv_1_4 -emit-spirv-directly)
  add_custom_command(OUTPUT ${SHADERS}/vertex.spv DEPENDS ${SOURCES}/shader.slang
    COMMAND ${SLANGC} ${SOURCES}/shader.slang ${SLANG_OPTIONS} -entry vertexMain -stage vertex -o ${SHADERS}/vertex.spv)
  add_custom_command(OUTPUT ${SHADERS}/fragment.spv DEPENDS ${SOURCES}/shader.slang
    COMMAND ${SLANGC} ${SOURCES}/shader.slang ${SLANG_OPTIONS} -entry fragmentMain -stage fragment -o ${SHADERS}/fragment.spv)
endif()

# The program looks for these files next to itself
set(FILES ${CMAKE_CURRENT_SOURCE_DIR}/barrel.glb ${CMAKE_CURRENT_SOURCE_DIR}/barrel.png ${CMAKE_CURRENT_SOURCE_DIR}/concrete.png ${CMAKE_CURRENT_SOURCE_DIR}/crate.png)
add_custom_target(assets DEPENDS ${SHADERS}/vertex.spv ${SHADERS}/fragment.spv
  COMMAND ${CMAKE_COMMAND} -E make_directory $<TARGET_FILE_DIR:warehouse>
  COMMAND ${CMAKE_COMMAND} -E copy_if_different ${SHADERS}/vertex.spv ${SHADERS}/fragment.spv ${FILES} $<TARGET_FILE_DIR:warehouse>)
add_dependencies(warehouse assets)
set_property(DIRECTORY PROPERTY VS_STARTUP_PROJECT warehouse)
