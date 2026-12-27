#!/bin/bash
# Keep the optional speech recognizer and its model out of the web bundle.
set -euo pipefail
cd "$(dirname "$0")/.."
dest="$PWD/.runtime/voice"
model=ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb
source_sum=166140e9a6d8a36f787a2bd77f8f44dd64874f12dd8359ff7c1f4f9acb86202e

matches() {
  test -f "$1" && printf '%s  %s\n' "$2" "$1" | shasum -a 256 -c - >/dev/null 2>&1
}
fetch_file() {
  curl --proto '=https' --proto-redir '=https' -fL --retry 3 --connect-timeout 20 -o "$1" "$2"
  matches "$1" "$3" || { echo "Απέτυχε η επαλήθευση του αρχείου $1." >&2; exit 1; }
}

if [[ $(uname -s) != Darwin ]]; then
  echo 'Η αυτόματη εγκατάσταση ομιλίας υποστηρίζει macOS.' >&2
  exit 1
fi
if [[ -x "$dest/whisper-cli" ]] && matches "$dest/greek-model.bin" "$model"; then
  echo 'Η τοπική αναγνώριση ομιλίας είναι ήδη εγκατεστημένη.'
  exit 0
fi
for tool in cmake curl shasum tar c++; do
  command -v "$tool" >/dev/null || { echo "Λείπει το $tool. Δες το README για τις προϋποθέσεις." >&2; exit 1; }
done
mkdir -p "$dest"
work=$(mktemp -d "$dest/.setup.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
cd "$work"
echo 'Προετοιμασία του whisper.cpp 1.7.6…'
fetch_file source.tar.gz https://codeload.github.com/ggml-org/whisper.cpp/tar.gz/refs/tags/v1.7.6 "$source_sum"
tar -xzf source.tar.gz
cmake -S whisper.cpp-1.7.6 -B build -DCMAKE_BUILD_TYPE=Release \
  -DBUILD_SHARED_LIBS=OFF -DGGML_NATIVE=OFF -DGGML_METAL=OFF -DGGML_ACCELERATE=ON \
  -DGGML_OPENMP=OFF -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_SERVER=OFF
cmake --build build --config Release --target whisper-cli --parallel 4
if ! matches "$dest/greek-model.bin" "$model"; then
  echo 'Λήψη του πολυγλωσσικού μοντέλου Whisper small q5_1 (181 MiB)…'
  fetch_file greek-model.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin "$model"
  mv greek-model.bin "$dest/greek-model.bin"
fi
cp whisper.cpp-1.7.6/LICENSE "$dest/LICENSE"
mv build/bin/whisper-cli "$dest/whisper-cli"
echo 'Η φωνή του οδηγού είναι έτοιμη. Μπες σε βάρδια και κράτα το Space με πελάτη στο ταξί.'
