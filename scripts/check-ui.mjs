// Run after npm run build. No browser or additional test dependencies required.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = path => readFileSync(path, 'utf8');
const modules = {
  focus: ['components/FocusRoom'],
  music: ['modules/Music'],
  sport: ['modules/Sport', 'modules/Meditation'],
  plan: ['modules/Plan', 'modules/PlanPlans'],
  therapy: ['modules/Therapy'],
  membership: ['modules/Membership'],
};
const forbidden = {
  emoji: /[\p{Extended_Pictographic}\p{Regional_Indicator}\uFE0F\u20E3]|\.emoji\b/u,
  bright: /(?:from|via|to|bg|text|border)-(?:blue|indigo|sky|purple|violet|pink|green|orange)\b|var\(--(?:grad-|primary|mint|rose|purple|accent)/,
  rawRange: /type\s*=\s*[{\s]*['"]range['"]/,
  legacy: /\b(?:GlassCard|GlassSlider|GlassButton|GlassToggle|SectionTitle|RingProgress)\b/,
};

function scan(module, source) {
  for (const [rule, pattern] of Object.entries(forbidden)) {
    assert.doesNotMatch(source, pattern, module + ' failed ' + rule);
  }
}

for (const [name, entries] of Object.entries(modules)) {
  const jsx = entries.map(entry => read('src/' + entry + '.jsx')).join('\n');
  scan(name, jsx + '\n' + read('src/styles/' + name + '.css'));
  if (name !== 'focus') assert.match(jsx, /<SubpageBackdrop\b/);
  if (['focus', 'music', 'sport', 'plan'].includes(name)) assert.match(jsx, /<WarmSlider\b/);
  console.log(name + ' OK · WarmSlider call sites', jsx.match(/<WarmSlider\b/g)?.length ?? 0);
}
scan('shared styles', read('src/styles/warm.css'));
const controls = read('src/components/ui/Warm.jsx');
assert.equal(controls.match(/type="range"/g)?.length, 1);
assert.match(controls, /type="range" className="warm-slider"/);

for (const name of ['morning', 'forenoon', 'noon', 'afternoon', 'sunset', 'dusk', 'night', 'midnight']) {
  const file = 'scenes/mobile/' + name + '.webp';
  const bytes = readFileSync('public/' + file);
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', file);
  assert.ok(bytes.equals(readFileSync('dist/' + file)), file + ' needs rebuilding');
}
const assets = readdirSync('dist/assets');
for (const chunk of ['index', 'ArtMuseum', 'ChristmasMemoryTree', 'MemoryGallery', 'react-three-fiber.esm']) {
  const file = assets.find(path => path.startsWith(chunk + '-') && path.endsWith('.js'));
  assert.ok(file && readFileSync('dist/assets/' + file).length > 0, 'Missing ' + chunk);
}
console.log('Shared controls, 8 portrait assets and 5 production chunks OK');
