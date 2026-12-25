// Loading for the game's binary packs and textures.
import * as THREE from 'three';

const TYPES = {uint8: Uint8Array, int8: Int8Array, uint16: Uint16Array, int16: Int16Array, uint32: Uint32Array, float32: Float32Array};
const BASE = new URL('../assets/', import.meta.url);

async function gunzip(response) {
  const raw = new Uint8Array(await response.arrayBuffer());
  // Some hosts transparently decompress; only inflate when the gzip magic is still there.
  if (raw[0] !== 0x1f || raw[1] !== 0x8b) return raw.buffer;
  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

export class Pack {
  constructor(buffer) {
    const n = new DataView(buffer).getUint32(0, true);
    this.head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n)));
    this.buffer = buffer;
    this.base = 4 + n;
  }
  array(ref) { return new TYPES[ref.t](this.buffer, this.base + ref.o, ref.n); }
}

export async function loadPack(path) {
  const r = await fetch(new URL(path, BASE));
  if (!r.ok) throw Error(`Could not load ${path} (${r.status})`);
  return new Pack(await gunzip(r));
}

const loader = new THREE.TextureLoader();
export async function loadTexture(path, {srgb = true, repeat = false, aniso = 8} = {}) {
  const t = await loader.loadAsync(new URL(path, BASE).href);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}

export function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function canvasTexture(c, {srgb = true, repeat = false, aniso = 8} = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}

// Tangent-space normal map from a height function sampled on a wrapping grid.
export function normalFromHeight(size, height, strength) {
  const c = canvas(size), x = c.getContext('2d'), im = x.createImageData(size, size), h = new Float32Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) h[j * size + i] = height(i / size, j / size);
  const at = (i, j) => h[((j + size) % size) * size + (i + size) % size];
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const dx = (at(i - 1, j) - at(i + 1, j)) * strength, dy = (at(i, j + 1) - at(i, j - 1)) * strength;
    const l = 1 / Math.hypot(dx, dy, 1), k = (j * size + i) * 4;
    im.data[k] = (dx * l * .5 + .5) * 255; im.data[k + 1] = (dy * l * .5 + .5) * 255; im.data[k + 2] = (l * .5 + .5) * 255; im.data[k + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  return canvasTexture(c, {srgb: false, repeat: true});
}
