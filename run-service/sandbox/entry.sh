# One of the two containers of a Run. stdout: tar of /work/out.
#   program  stdin: tar of the assembled source files, the images and the models. Compiles and runs the Learner's program, recording its Vulkan calls.
#            Everything this container returns is the Learner's word: their code can change all of it.
#   replay   stdin: that recording. Repeats the calls with the validation layers on. None of the Learner's code runs here,
#            so the image and the validation report that count come from this container only.
# Limits per step: shader 10 s, compile 20 s, run 10 s, replay 10 s. The Run service enforces the limit for the whole Run.
MAX_LOG_BYTES=65536
MAX_RECORDING_BYTES=16777216
MAX_CALLS_BYTES=8388608

now() { date +%s%3N; }
failed=
steps= # Kept here and written last, so the program cannot simply edit the file.
step() { # name, seconds, command...
  name=$1; limit=$2; shift 2
  [ -z "$failed" ] || return
  started=$(now)
  timeout -k 1 "$limit" "$@" </dev/null >"/work/out/$name.log" 2>&1
  code=$?
  ended=$(now)
  kill -9 -1 2>/dev/null # Anything the step left running. This shell is process 1, so it is spared.
  truncate -s "<$MAX_LOG_BYTES" /work/out/*.log
  steps="$steps$name $((ended - started)) $code
"
  [ $code -eq 0 ] || failed=1
}

# GLSL has one file per stage and calls every entry point main. Renaming them and putting both in one shader.spv lets
# the C++ of a Challenge stay the same as for Slang. Both files are compiled even if the first has errors.
compile_glsl='
  result=0
  for stage in vert:vertexMain frag:fragmentMain; do
    file=${stage%%:*}
    log=$(glslangValidator -V --target-env vulkan1.3 --source-entrypoint main -e "${stage#*:}" "shader.$file" -o "$file.spv") ||
      { echo "$log"; result=1; }
  done
  [ $result -eq 0 ] && spirv-link vert.spv frag.spv -o shader.spv'

case $1 in
program)
  mkdir -p /work/src && cd /work/src && tar -xf - || exit 90
  if [ -f shader.slang ]; then
    step shader 10 slangc shader.slang -target spirv -profile spirv_1_4 -emit-spirv-directly \
      -fvk-use-entrypoint-name -entry vertexMain -entry fragmentMain -o shader.spv
  elif [ -f shader.vert ]; then
    step shader 10 sh -c "$compile_glsl"
  fi
  step compile 20 g++ -std=c++20 -O0 main.cpp -o /work/app -lload_image -lload_model -lvulkan -Wl,--no-as-needed -lrecordable_io
  # page_guard notices every write to mapped memory, with the help of recordable_io.cpp. `unassisted` loses what was written before vkUnmapMemory.
  export VK_INSTANCE_LAYERS=VK_LAYER_LUNARG_gfxreconstruct \
    GFXRECON_CAPTURE_FILE=/work/recording.gfxr GFXRECON_CAPTURE_FILE_TIMESTAMP=false GFXRECON_CAPTURE_FILE_FLUSH=true \
    GFXRECON_MEMORY_TRACKING_MODE=page_guard GFXRECON_LOG_LEVEL=fatal
  step run 10 /work/app
  # Files the program put here would only take up room.
  find /work/out -mindepth 1 ! -name '*.log' -delete
  if [ -f /work/recording.gfxr ] && [ "$(stat -c %s /work/recording.gfxr)" -le $MAX_RECORDING_BYTES ]; then
    cp /work/recording.gfxr /work/out/
  fi
  ;;
replay)
  cat >/work/recording.gfxr || exit 90
  # The first layer is the closest to the program.
  export VK_INSTANCE_LAYERS=VK_LAYER_LGBG_guard:VK_LAYER_KHRONOS_validation:VK_LAYER_LGBG_readback \
    VK_LAYER_SETTINGS_PATH=/etc/run/vk_layer_settings.txt
  # There is no screen. `captured` replays the program's own swapchain: the default puts other images in its place,
  # so presenting them wrongly would go unnoticed. Only when needed, because it adds an extension to every instance.
  swapchain=
  case $LGBG_FRAMES in *present) swapchain="--wsi headless --swapchain captured" ;; esac
  step replay 10 gfxrecon-replay --log-level warning $swapchain /work/recording.gfxr
  # The same calls as text, for the checks of the Challenge.
  step convert 5 gfxrecon-convert --format jsonl --expand-flags --output /work/calls.jsonl /work/recording.gfxr
  if [ -z "$failed" ] && [ "$(stat -c %s /work/calls.jsonl)" -le $MAX_CALLS_BYTES ]; then
    cp /work/calls.jsonl /work/out/
  fi
  ;;
*) exit 91 ;;
esac

printf %s "$steps" >/work/out/steps.txt
grep '^oom_kill ' /sys/fs/cgroup/memory.events >/work/out/oom.txt
tar -C /work/out -cf - .
