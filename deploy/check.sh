# Checks a server before the installation; see docs/deploy.md. It runs in a container, so the same command works on Linux
# and Windows, and it sees exactly what the real containers will get. That it runs at all shows that Docker runs Linux containers.
failed=
report() { printf '%-9s %s\n' "$1" "$2"; }
bad() { failed=1; report "CHƯA ĐẠT" "$1"; }

report ĐẠT "Docker chạy được Linux container"

if [ "$(uname -m)" = x86_64 ]; then report ĐẠT "CPU x86-64"
else bad "CPU là $(uname -m), nhưng bộ compiler shader chỉ có bản x86-64"; fi

# The Run service reads from here whether a Run ran out of memory.
if [ -f /sys/fs/cgroup/cgroup.controllers ]; then report ĐẠT "cgroup v2"
else bad "Server dùng cgroup v1. Cần cgroup v2, có sẵn trên các bản Linux từ khoảng 2021"; fi

cpus=$(nproc)
if [ "$cpus" -ge 4 ]; then report ĐẠT "$cpus CPU"
else bad "$cpus CPU, cần ít nhất 4"; fi

memory=$(awk '/^MemTotal/ { print int($2 / 1024) }' /proc/meminfo)
if [ "$memory" -ge 3800 ]; then report ĐẠT "RAM $memory MB"
else bad "RAM $memory MB, cần ít nhất 4 GB"; fi

disk=$(df -Pm / | awk 'NR == 2 { print $4 }')
if [ "$disk" -ge 20000 ]; then report ĐẠT "Ổ đĩa của Docker còn trống $disk MB"
else bad "Ổ đĩa của Docker còn trống $disk MB, cần ít nhất 20 GB"; fi

if [ -n "$failed" ]; then
  echo "Chưa cài được. Hãy xử lý các dòng CHƯA ĐẠT trước."
  exit 1
fi

# 2 CPUs and 1 GB for each Run, after 2 GB for the services and the system.
runs=$((cpus / 2)); room=$(((memory - 2000) / 1000))
[ "$runs" -le "$room" ] || runs=$room
echo "Cài được. MAX_CONCURRENT_RUNS nên đặt tối đa là $runs."
