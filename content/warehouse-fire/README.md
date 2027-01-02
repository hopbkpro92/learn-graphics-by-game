# The warehouse on fire

Everything you wrote in Lessons 1 to 29, in a window on your own computer. Walk around the fire, and find out how many particles your graphics card can handle. Bản tiếng Việt: [README.vi.md](README.vi.md)

## What you need

- Windows 10 or 11, and a graphics card with Vulkan 1.3. The one inside a recent Intel or AMD CPU is enough. Install its newest driver.
- [Visual Studio](https://visualstudio.microsoft.com) 2022 or newer, with the workload **Desktop development with C++**. CMake comes with it.
- The [Vulkan SDK](https://vulkan.lunarg.com/sdk/home#windows). The default options are fine. It brings the shader compilers and the validation layers.
- Internet the first time: CMake downloads GLFW, GLM, stb_image and cgltf.

## Run it in Visual Studio

1. Extract the zip file. Do not open the files from inside it.
2. Start Visual Studio, choose **Open a local folder**, and pick the `warehouse-fire` folder.
3. Wait until the Output window says that CMake has finished.
4. Choose `warehouse-fire.exe` in the list next to the green arrow, then press F5.

The warehouse appears in a window, and the fire starts to burn.

| To | Use |
| --- | --- |
| walk | W, A, S and D |
| look around | click into the window, then move the mouse |
| get the mouse back | Esc |
| double the fire, or halve it | Up and Down |

Crates and barrels do not stop you: you walk right through them.

## How much can your graphics card do?

The title shows the number of particles, and how long the GPU works on one frame. Press Up, and watch the time. It starts with 10,000 particles and goes up to 2,560,000.

- **16.7 ms** is all a GPU has if the screen shows 60 frames per second. With more, the fire begins to stutter.
- The title shows the time, not the frames per second: the program waits for the screen, so those would stay at 60 for a long time and tell you nothing.
- With little to do, a graphics card runs slower to save power. So at first, twice the particles may not take twice the time.
- Compare Release, not Debug.

## Run it from a terminal

Open **Developer PowerShell for VS** in this folder, then:

```powershell
cmake -B build
cmake --build build --config Release
.\build\Release\warehouse-fire.exe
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
| `src/main.cpp` | The window and the keys, the particles on the CPU side (Lessons 26 to 29), and one frame from acquire to present |
| `src/scene.h` | What is in the warehouse, and where |
| `src/renderer.h` | Everything that talks to Vulkan (Lessons 2 to 29) |
| `shaders/particles.*` | Moves all particles, and draws the fire (Lessons 26 to 28) |
| `shaders/smoke.*` | Draws the smoke (Lesson 29) |
| `shaders/shader.*` | Draws the warehouse (Lesson 24) |

Some things are new, because a real computer needs them:

- It chooses between several graphics cards, follows the size of the window, and pauses while the window is minimized.
- A step is as long as the last frame, not always 1/30 of a second. So the fire burns at the same speed on every computer.
- `Stopwatch` in `renderer.h` lets the GPU write down the time at the start and at the end of a frame. In Vulkan, this is called a **timestamp query**.
- More particles are smaller, so that the fire does not get brighter.

In a Debug build, the validation layers write their errors to the console, like on the website. Things to try:

- Make the flames blue, higher or wider: change `YOUNG`, `OLD` and `birth` in `shaders/particles`.
- Blow out the fire while a key is down: then `birth` must not be called.
- Look at the fire from behind, through the smoke. The fire is always drawn last, so the smoke in front of it does not hide it. Draw the smoke last when the camera stands on that side.
- Place a second drum. Every other particle could belong to it.
- Does your graphics card not even notice 2,560,000 particles? Raise `MOST_FIRE`. Each particle takes 32 bytes of its memory, and one `vkCmdDispatch` may start 65,535 groups on every GPU, so above 4 million you also need larger groups.
- Measure the compute shader alone: give `Stopwatch` a third query after `moveParticles`.

## When it does not work

- **"The Vulkan SDK is missing"**: install it, then restart Visual Studio, so that it notices.
- **"slangc is missing"**: your Vulkan SDK is too old. Install the newest one, or use GLSL.
- **"No graphics card here can run this program"**: the message says what each card lacks. Update the driver first.
- **CMake cannot download**: your network may block github.com. Try another network once; afterwards the files are in the build folder.
