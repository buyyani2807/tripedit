#!/bin/sh
# Four upright videos full of movement, for test/e2e-video-reel.cjs.
set -e
D=${1:-/tmp/act}; mkdir -p "$D"; cd "$D"
mk() { ffmpeg -y -loglevel error -f lavfi -i "$2" -t "$3" -r 30 -pix_fmt yuv420p -c:v libvpx -deadline realtime -cpu-used 8 -b:v 3M -g 30 "$1"; }
mk a.webm "testsrc2=s=540x960:r=30" 14
mk b.webm "mandelbrot=s=540x960:r=30:end_scale=0.02:end_pts=300" 12
mk c.webm "gradients=s=540x960:r=30:speed=0.08:nb_colors=6:c0=red:c1=blue:c2=yellow:c3=green,noise=alls=12:allf=t" 16
mk d.webm "life=s=270x480:mold=10:r=30:ratio=0.2:death_color=#C83232:life_color=#00ff00,scale=540:960:flags=neighbor" 10
