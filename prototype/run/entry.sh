# PROTOTYPE. stdin: tar of main.cpp + shader.slang. stdout: tar of out/.
mkdir -p /work/src /work/out && cd /work/src && tar -xf - || exit 90
now() { date +%s%3N; }
status=ok
step() { # name, seconds, command...
  name=$1; limit=$2; shift 2
  [ "$status" = ok ] || return
  s=$(now)
  /usr/bin/time -f '%M' -o /work/rss timeout -k 1 "$limit" "$@" >"/work/out/$name.log" 2>&1
  code=$?
  echo "$name $(( $(now) - s )) $(tail -1 /work/rss) $code" >>/work/out/steps.txt
  [ $code -eq 0 ] || { status=$name; [ $code -eq 124 ] || [ $code -eq 137 ] && status=$name-killed; }
}
step shader 10 slangc shader.slang -target spirv -profile spirv_1_4 -emit-spirv-directly \
  -fvk-use-entrypoint-name -entry vertexMain -entry fragmentMain -o shader.spv
step compile 20 g++ -std=c++20 -O0 main.cpp -o /work/app -lvulkan
step run 10 /work/app
[ -f frame.ppm ] && pnmtopng frame.ppm >/work/out/frame.png 2>/dev/null
echo "$status" >/work/out/status.txt
cat /sys/fs/cgroup/memory.peak >/work/out/mem_peak.txt 2>/dev/null
tar -C /work/out -cf - .
