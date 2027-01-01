// Modellarni Blender'da qayta yasab, siqib, o'yinga qo'yadi: npm run modellar
// Blender boshqa joyda bo'lsa: BLENDER="…/blender.exe"
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const blender = process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 5.1/blender.exe', out = 'public/assets/modellar.glb', dir = mkdtempSync(join(tmpdir(), 'mavj-'));
const raw = join(dir, 'xom.glb'), log = execFileSync(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '-P', 'blender/modellar/modellar.py', '--', raw, ...process.argv.slice(2)], { encoding: 'utf8' });
console.log(log.split('\n').filter((l) => /^(MODEL|TAYYOR)/.test(l)).join('\n'));
execFileSync('npx', ['--yes', '@gltf-transform/cli@4.5.1', 'meshopt', `"${raw}"`, out], { shell: true, stdio: 'inherit' });
rmSync(dir, { recursive: true });
console.log(out, Math.round(statSync(out).size / 1024), 'KB');
