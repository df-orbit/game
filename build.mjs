import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = dirname(fileURLToPath(import.meta.url));
let html = readFileSync(resolve(root, 'index.html'), 'utf8');
const read = name => readFileSync(resolve(root, name), 'utf8');
let countCSS = 0, countJS = 0;
html = html.replace(/<link\b[^>]*href=["'](?:\.\/)?style\.css["'][^>]*>/gi, () => {
  countCSS++;
  const hero = readFileSync(resolve(root, 'hero-space.png')).toString('base64');
  const css = read('style.css').replace("url('hero-space.png')", "url('data:image/png;base64," + hero + "')");
  return `<style>\n${css.replace(/<\/style/gi, '<\\/style')}\n</style>`;
});
html = html.replace(/<script\b[^>]*src=["'](?:\.\/)?(game|app)\.js["'][^>]*>\s*<\/script>/gi, (_tag, stem) => {
  countJS++;
  return `<script>\n${read(stem + '.js').replace(/<\/script/gi, '<\\/script')}\n</script>`;
});
if (countCSS !== 1 || countJS !== 2) throw new Error(`Bundle mismatch: CSS=${countCSS}, JS=${countJS}`);
mkdirSync(resolve(root, 'dist'), { recursive: true });
const out = resolve(root, 'dist', '星港-余烬快递.html');
writeFileSync(out, html, 'utf8');
console.log(`Playable offline bundle: ${out} (${Buffer.byteLength(html)} bytes)`);
