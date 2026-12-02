# Production hosting

Existing service `bloxorz-3046b81f` runs at https://bloxorz.g3.usions.com/.

Build/tests must pass before committing to main. Run the game build where present, then `node deployment/build-release.mjs` from a clean main checkout. Upload the resulting `hosting-release/<git SHA>/` to `/opt/usion-games/static/bloxorz/releases/<git SHA>/` on g3, switch only this game's `current` symlink, and append the deployment to `releases.log`. Install `bloxorz.caddy`, validate Caddy, then reload (never restart). Verify `/release.json` and downloaded asset hashes. Keep the existing service ID and S3 icon; do not re-register.
