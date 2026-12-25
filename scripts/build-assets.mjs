// Assemble the runtime pack from a legally obtained local 3D Soccer Kit
// free sample plus the separately licensed CC0 stadium included in this repo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = process.argv[2];
if (!dir) {
  console.error('Usage: node scripts/build-assets.mjs /path/to/3DSoccerKit_FreeSample');
  process.exit(1);
}
const sample = path.resolve(dir);
const names = {
  athlete: '3DSoccerKit_Striker_Panic_Coral_Standard.glb',
  glove: 'Parts/GKGlove_R_Standard.glb',
  goal: 'Pitch/GLB/Modular/Goal_Assembly.glb',
  ball: 'Parts/Soccer_Ball.glb',
};
const parts = Object.entries(names).map(([name, file]) => {
  const filename = path.join(sample, file);
  if (!fs.existsSync(filename)) throw Error('Missing licensed asset: ' + filename);
  const data = fs.readFileSync(filename);
  if (data.subarray(0, 4).toString() !== 'glTF') throw Error('Not a GLB: ' + filename);
  return { name, data };
});
const data = zlib.gunzipSync(fs.readFileSync(path.join(root, 'assets/stadium.glb.gz')));
parts.push({ name: 'arena', data });
const header = Buffer.from(JSON.stringify(parts.map(({ name, data }) => ({name, size: data.length}))));
const prefix = Buffer.alloc(4);
prefix.writeUInt32LE(header.length);
const out = path.join(root, 'dist/game-assets/football-world.pack');
fs.mkdirSync(path.dirname(out), {recursive:true});
fs.writeFileSync(out, zlib.gzipSync(Buffer.concat([prefix, header, ...parts.map(x => x.data)]), {level:9}));
console.log('Created ' + out);
