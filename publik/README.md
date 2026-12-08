# The publik layer

This repository is [fjenn/antichat](https://github.com/fjenn/antichat) plus the publik edition:
Sign in with publik, usage counting, and publik cloud models in the model menu. Nothing else differs.
The files that make up the layer are listed in `layer-files.txt`.

- `sync.sh` merges fjenn/antichat's main into this repository and refuses any difference outside the
  layer. It runs every hour in `.github/workflows/publik-sync.yml`.
- publik listing: https://publikhq.com/antichat (slug `antichat`).
- The app token in `publik-app-token.txt` is public by design: it only lets an install ask publik for its
  own capped key.
