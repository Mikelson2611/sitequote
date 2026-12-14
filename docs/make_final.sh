#!/usr/bin/env bash
# Builds the final video: real-Jira screenshot segment, then the existing mock segment labeled "local walkthrough".
set -euo pipefail
V=/workspace/codegeist/video
"$V/make_real.sh" "$V/real" "$V/real_segment.mp4" "${1:-6}"
FONT=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf
# Label the mock segment
awk 'BEGIN{skip=0} /^file /{skip=($0 ~ /f019\.png/)} !skip' "$V/list.txt" > "$V/list_norovo.txt"
ffmpeg -y -loglevel error -f concat -safe 0 -i "$V/list_norovo.txt" -vf 'scale=1280:720,format=yuv420p,fps=30' -c:v libx264 -preset veryfast -crf 22 "$V/mock_norovo.mp4"
ffmpeg -y -loglevel error -i "$V/mock_norovo.mp4" -vf "scale=1280:720,drawbox=x=iw-250:y=14:w=236:h=40:color=black@0.75:t=fill,drawtext=fontfile=$FONT:text='local walkthrough':fontcolor=white:fontsize=22:x=w-232:y=23,format=yuv420p" -an -c:v libx264 -preset veryfast -crf 20 -r 30 "$V/mock_labeled.mp4"
ffmpeg -y -loglevel error -i "$V/real_segment.mp4" -i "$V/mock_labeled.mp4" -filter_complex "[0:v]fps=30,format=yuv420p,setsar=1[a];[1:v]fps=30,format=yuv420p,setsar=1[b];[a][b]concat=n=2:v=1:a=0[v]" -map "[v]" -c:v libx264 -preset veryfast -crf 20 "$V/sitequote-final.mp4"
echo "final: $V/sitequote-final.mp4 $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$V/sitequote-final.mp4") s"
