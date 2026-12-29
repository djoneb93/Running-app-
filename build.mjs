// Assemble tout dans un seul fichier : dist/run-app.html
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const r = await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false,
  loader: { '.jpg': 'dataurl', '.glb': 'dataurl', '.ogg': 'dataurl' }, legalComments: 'eof',
});
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
await mkdir('dist', { recursive: true });
await writeFile('dist/run-app.html', (await readFile('src/index.html', 'utf8')).replace('/*APP*/', () => js));
console.log(`dist/run-app.html : ${(js.length / 1e6).toFixed(1)} Mo`);
