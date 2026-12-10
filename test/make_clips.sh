#!/bin/sh
# Test clips for test/e2e-studio.cjs: two "talking" clips (speech-like bursts with pauses and an "umm"), two B-roll clips, one photo.
set -e
D=${1:-/home/user/vtest}; mkdir -p "$D"; cd "$D"
SP="(between(t,0.5,5.0)+between(t,6.2,9.0)+between(t,9.6,10.2)+between(t,11.5,16))*(0.3*sin(2*PI*150*t)+0.2*sin(2*PI*300*t)+0.1*sin(2*PI*900*t))*(0.55+0.45*sin(2*PI*4*t))+0.002*(random(0)-0.5)"
ffmpeg -y -loglevel error -f lavfi -i "color=c=0xd9c7a7:s=640x360:d=17,drawbox=x=270:y=90:w=100:h=130:color=0x7a4b2a:t=fill,drawbox=x=230:y=220:w=180:h=140:color=0x2f62b5:t=fill" -f lavfi -i "aevalsrc='$SP':s=48000:d=17" -c:v libvpx-vp9 -deadline realtime -b:v 600k -c:a libopus -shortest talk1.webm
SP2="(between(t,0.3,3)+between(t,4.5,7.5))*(0.3*sin(2*PI*170*t)+0.15*sin(2*PI*340*t))*(0.55+0.45*sin(2*PI*5*t))+0.002*(random(0)-0.5)"
ffmpeg -y -loglevel error -f lavfi -i "color=c=0x334455:s=640x360:d=8,drawbox=x=260:y=80:w=120:h=150:color=0xe0ac8a:t=fill" -f lavfi -i "aevalsrc='$SP2':s=48000:d=8" -c:v libvpx-vp9 -deadline realtime -b:v 600k -c:a libopus -shortest talk2.webm
ffmpeg -y -loglevel error -f lavfi -i "testsrc2=s=640x360:d=6" -c:v libvpx-vp9 -deadline realtime -b:v 800k broll1.webm
ffmpeg -y -loglevel error -f lavfi -i "life=s=640x360:mold=10:r=30:ratio=0.2:death_color=#C83232:life_color=#00ff00" -t 5 -pix_fmt yuv420p -c:v libvpx-vp9 -deadline realtime -b:v 800k broll2.webm
ffmpeg -y -loglevel error -f lavfi -i "testsrc=s=1200x900:d=1" -frames:v 1 photo1.jpg
touch -d '2026-12-01 10:00' talk1.webm; touch -d '2026-12-01 10:05' broll1.webm; touch -d '2026-12-01 10:10' talk2.webm; touch -d '2026-12-01 10:12' broll2.webm; touch -d '2026-12-01 10:15' photo1.jpg
