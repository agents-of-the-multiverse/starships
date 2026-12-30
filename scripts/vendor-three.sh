#!/bin/sh
# Rebuilds the two three.js files the 3D view loads (web/three.bundle.js, web/three-gltf.bundle.js
# and their shared chunk), tree-shaken to what web/ship3d*.js use, from npm at a pinned version.
# three.js is MIT (its licence header stays in the files). Needs Docker (node:22-slim).
#   sh scripts/vendor-three.sh
# The files sit flat in web/ (no folder), so `cp web/*` copies them (build.sh, AOTM's vendoring).
set -e
cd "$(dirname "$0")/.."
THREE=0.187.0
ESBUILD=0.25.0
docker run --rm -v "$PWD:/w" -w /tmp node:22-slim sh -c "
  set -e
  npm init -y >/dev/null
  npm i --silent three@$THREE esbuild@$ESBUILD >/dev/null
  cat > core.js <<'JS'
export {
  BufferGeometry, Float32BufferAttribute, Group, Object3D, Mesh, MeshStandardMaterial, MeshBasicMaterial, CanvasTexture,
  RepeatWrapping, ClampToEdgeWrapping, SRGBColorSpace, Color, ShapeUtils, Vector2, Vector3, Box3, Sprite, SpriteMaterial,
  AdditiveBlending, DoubleSide, BackSide, WebGLRenderer, Scene, PerspectiveCamera, OrthographicCamera, Camera,
  HemisphereLight, DirectionalLight, AmbientLight, PMREMGenerator, ACESFilmicToneMapping, BoxGeometry, Matrix4, REVISION,
} from 'three';
export { OrbitControls } from 'three/addons/controls/OrbitControls.js';
JS
  cat > gltf.js <<'JS'
export { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
JS
  npx esbuild core.js gltf.js --bundle --format=esm --splitting --minify --legal-comments=inline --target=es2020 \
    --outdir=out --entry-names=[name] --chunk-names=three-shared >/dev/null
  cp out/core.js /w/web/three.bundle.js
  cp out/gltf.js /w/web/three-gltf.bundle.js
  cp out/three-shared.js /w/web/three-shared.js
  chown $(id -u):$(id -g) /w/web/three.bundle.js /w/web/three-gltf.bundle.js /w/web/three-shared.js
"
for f in web/three.bundle.js web/three-gltf.bundle.js web/three-shared.js; do
  printf '%s %s bytes, %s gzipped\n' "$f" "$(wc -c < "$f")" "$(gzip -9c "$f" | wc -c)"
done
