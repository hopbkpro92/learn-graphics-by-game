# The warehouse

Everything you wrote in Lessons 1 to 24, in a window on your own computer. This time you can walk around in it. Bản tiếng Việt: [README.vi.md](README.vi.md)

## What you need

- Windows 10 or 11, and a graphics card with Vulkan 1.3. The one inside a recent Intel or AMD CPU is enough. Install its newest driver.
- [Visual Studio](https://visualstudio.microsoft.com) 2022 or newer, with the workload **Desktop development with C++**. CMake comes with it.
- The [Vulkan SDK](https://vulkan.lunarg.com/sdk/home#windows). The default options are fine. It brings the shader compilers and the validation layers.
- Internet the first time: CMake downloads GLFW, GLM, stb_image and cgltf.

## Run it in Visual Studio

1. Extract the zip file. Do not open the files from inside it.
2. Start Visual Studio, choose **Open a local folder**, and pick the `warehouse` folder.
3. Wait until the Output window says that CMake has finished.
4. Choose `warehouse.exe` in the list next to the green arrow, then press F5.

The warehouse appears in a window. Its title says which graphics card draws it.

| To | Use |
| --- | --- |
| walk | W, A, S and D |
| look around | click into the window, then move the mouse |
| get the mouse back | Esc |

Crates and barrels do not stop you: you walk right through them.

## Run it from a terminal

Open **Developer PowerShell for VS** in this folder, then:

```powershell
cmake -B build
cmake --build build --config Release
.\build\Release\warehouse.exe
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
| `src/main.cpp` | The window, the keyboard and the mouse (Lesson 18), the lamps, and one frame from acquire to present |
| `src/scene.h` | What is in the warehouse, and where |
| `src/renderer.h` | Everything that talks to Vulkan, up to the shadow map (Lessons 2 to 24) |
| `shaders/` | The shaders of Lesson 24 |

Three things are new, because a real computer needs them: choosing between several graphics cards, a swapchain that follows the size of the window, and a pause while the window is minimized.

In a Debug build, the validation layers write their errors to the console, like on the website. Things to try:

- Put more crates into `placeCrates`, or move the main lamp in `main.cpp`.
- Walk faster while Shift is down.
- Let a lamp swing. Its position is calculated once now, so you have to do that for each frame. Do not forget `lampMatrix`.
- Make the shadow map 2048 pixels wide. `SHADOW_SIZE` and the `PIXEL` in the shader belong together.
- Use your own model. In Blender, export it as **glTF Binary (.glb)**. The program reads its first mesh, which needs normals and texture coordinates.

## When it does not work

- **"The Vulkan SDK is missing"**: install it, then restart Visual Studio, so that it notices.
- **"slangc is missing"**: your Vulkan SDK is too old. Install the newest one, or use GLSL.
- **"No graphics card here can run this program"**: the message says what each card lacks. Update the driver first.
- **CMake cannot download**: your network may block github.com. Try another network once; afterwards the files are in the build folder.
