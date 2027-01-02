# Learner Renderer

Everything you wrote in Lessons 1 to 16, in a window on your own computer. Bản tiếng Việt: [README.vi.md](README.vi.md)

## What you need

- Windows 10 or 11, and a graphics card with Vulkan 1.3. The one inside a recent Intel or AMD CPU is enough. Install its newest driver.
- [Visual Studio](https://visualstudio.microsoft.com) 2022 or newer, with the workload **Desktop development with C++**. CMake comes with it.
- The [Vulkan SDK](https://vulkan.lunarg.com/sdk/home#windows). The default options are fine. It brings the shader compilers and the validation layers.
- Internet the first time: CMake downloads GLFW, GLM and stb_image.

## Run it in Visual Studio

1. Extract the zip file. Do not open the files from inside it.
2. Start Visual Studio, choose **Open a local folder**, and pick the `learner-renderer` folder.
3. Wait until the Output window says that CMake has finished.
4. Choose `learner-renderer.exe` in the list next to the green arrow, then press F5.

A wooden crate turns in a window. Its title says which graphics card draws it. Esc closes it.

## Run it from a terminal

Open **Developer PowerShell for VS** in this folder, then:

```powershell
cmake -B build
cmake --build build --config Release
.\build\Release\learner-renderer.exe
```

## GLSL instead of Slang

Both versions of the shaders are in `shaders`. To use GLSL:

```powershell
cmake -B build -DSHADER_LANGUAGE=glsl
```

In Visual Studio, change `SHADER_LANGUAGE` in **Project > CMake Settings**, or the default in `CMakeLists.txt`.

## Where to look

| File | What is in it |
| --- | --- |
| `src/main.cpp` | The window, the loop, and one frame from acquire to present (Lessons 15 and 16) |
| `src/renderer.h` | Device, buffers, images, texture, pipeline, swapchain (Lessons 2 to 16) |
| `shaders/` | The shaders of Lesson 16 |

Three things are new, because a real computer needs them: choosing between several graphics cards, a swapchain that follows the size of the window, and a pause while the window is minimized.

In a Debug build, the validation layers write their errors to the console, like on the website. Things to try: change `DEGREES_PER_SECOND`, draw a second crate, or use your own picture as `crate.png`.

## When it does not work

- **"The Vulkan SDK is missing"**: install it, then restart Visual Studio, so that it notices.
- **"slangc is missing"**: your Vulkan SDK is too old. Install the newest one, or use GLSL.
- **"No graphics card here can run this program"**: the message says what each card lacks. Update the driver first.
- **CMake cannot download**: your network may block github.com. Try another network once; afterwards the files are in the build folder.
