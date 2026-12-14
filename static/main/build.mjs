import * as esbuild from 'esbuild';
import { cpSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const preview = process.argv.includes('--preview');
const out = join(here, preview ? '../../preview/site' : 'dist');
mkdirSync(out, { recursive: true });
await esbuild.build({
  entryPoints: [join(here, 'src/app.js')], bundle: true, format: 'iife', target: 'es2020', outfile: join(out, 'app.js'), minify: !preview,
  alias: preview ? { '@forge/bridge': join(here, '../../preview/mock-bridge.js') } : {}
});
cpSync(join(here, 'public'), out, { recursive: true });
console.log('built', out);
