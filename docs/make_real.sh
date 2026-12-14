#!/usr/bin/env bash
# Usage: make_real.sh [screenshots_dir] [output.mp4] [seconds_per_image]
# Reads <dir>/*.png (sorted) and <dir>/captions.txt (one caption per image, in the same order).
set -euo pipefail
DIR="${1:-/workspace/codegeist/video/real}"
OUT="${2:-/workspace/codegeist/video/real_segment.mp4}"
SEC="${3:-6}"
WORK="$(mktemp -d)"
mapfile -t IMGS < <(ls "$DIR"/*.png 2>/dev/null | sort)
[ "${#IMGS[@]}" -gt 0 ] || { echo "no png files in $DIR"; exit 1; }
FONT=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf
[ -f "$FONT" ] || FONT=$(fc-list : file | head -1 | cut -d: -f1)
FPS=30
i=0
: > "$WORK/parts.txt"
for img in "${IMGS[@]}"; do
  cap=""
  if [ -f "$DIR/captions.txt" ]; then cap=$(sed -n "$((i+1))p" "$DIR/captions.txt"); fi
  printf '%s' "$cap" > "$WORK/cap$i.txt"
  frames=$(python3 -c "print(int($SEC*$FPS))")
  # Fit screenshot on 1280x720 dark background, slow Ken Burns zoom, fade in/out, caption bar.
  ffmpeg -y -loglevel error -loop 1 -i "$img" -frames:v "$frames" -filter_complex "
    color=c=0x0f1115:s=1280x720:r=$FPS[bg];
    [0:v]scale=1240:640:force_original_aspect_ratio=decrease,setsar=1,format=rgba,
      scale=w='1240*(1+0.03*min(t/$SEC,1))':h='640*(1+0.03*min(t/$SEC,1))':eval=frame,crop=1240:640,setsar=1[fg];
    [bg][fg]overlay=(W-w)/2:16:shortest=1,
    drawbox=x=0:y=ih-56:w=iw:h=56:color=black@0.78:t=fill,
    drawtext=fontfile=$FONT:textfile=$WORK/cap$i.txt:fontcolor=white:fontsize=26:x=(w-text_w)/2:y=h-42,
    fade=t=in:st=0:d=0.4,fade=t=out:st=$(python3 -c "print($SEC-0.4)"):d=0.4,format=yuv420p[v]" \
    -map "[v]" -r $FPS -c:v libx264 -preset veryfast -crf 20 "$WORK/p$i.mp4"
  echo "file '$WORK/p$i.mp4'" >> "$WORK/parts.txt"
  i=$((i+1))
done
ffmpeg -y -loglevel error -f concat -safe 0 -i "$WORK/parts.txt" -c copy "$OUT" || ffmpeg -y -loglevel error -f concat -safe 0 -i "$WORK/parts.txt" -c:v libx264 -pix_fmt yuv420p "$OUT"
echo "built $OUT (${#IMGS[@]} images, $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT") s)"
