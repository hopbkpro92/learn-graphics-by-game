# One Run. stdin: tar of the assembled source files. stdout: tar of /work/out.
# Limits per step: shader 10 s, compile 20 s, run 10 s. The Run service enforces the limit for the whole Run.
mkdir -p /work/src && cd /work/src && tar -xf - || exit 90

now() { date +%s%3N; }
failed=
step() { # name, seconds, command...
  name=$1; limit=$2; shift 2
  [ -z "$failed" ] || return
  started=$(now)
  timeout -k 1 "$limit" "$@" </dev/null >"/work/$name.full" 2>&1
  code=$?
  head -c 65536 "/work/$name.full" >"/work/out/$name.log"
  rm -f "/work/$name.full"
  echo "$name $(( $(now) - started )) $code" >>/work/out/steps.txt
  [ $code -eq 0 ] || failed=1
}

if [ -f shader.slang ]; then
  step shader 10 slangc shader.slang -target spirv -profile spirv_1_4 -emit-spirv-directly \
    -fvk-use-entrypoint-name -entry vertexMain -entry fragmentMain -o shader.spv
fi
step compile 20 g++ -std=c++20 -O0 main.cpp -o /work/app -lvulkan
step run 10 /work/app

[ -f frame.ppm ] && mv frame.ppm /work/out/frame.ppm
grep '^oom_kill ' /sys/fs/cgroup/memory.events >/work/out/oom.txt
tar -C /work/out -cf - .
