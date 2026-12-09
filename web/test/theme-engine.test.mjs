import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTheme, generatePalette, contrast, color } from '../src/lib/theme-engine.js';

test('normalizes invalid theme settings', () => {
  assert.deepEqual(normalizeTheme({ hue:-55, chroma:9, harmony:'bad', mode:'bad' }),
    { hue:305, chroma:.2, harmony:'complementary', mode:'light' });
  assert.equal(normalizeTheme(null).hue, 150);
});
test('OKLCH output is valid sRGB hex', () => {
  assert.equal(color(0,0,0), '#000000');
  assert.equal(color(1,0,0), '#ffffff');
  assert.equal(contrast('#000000','#ffffff'), 21);
});
test('system mode follows OS preference', () => {
  assert.equal(generatePalette({mode:'system'}, true).mode, 'dark');
  assert.equal(generatePalette({mode:'system'}, false).mode, 'light');
});
test('contrast across hue, chroma, harmony and mode combinations', () => {
  const surfaces = ['bg-app','bg-surface','bg-elevated','bg-subtle','bg-accent','primary-soft','secondary-soft','partner-a-soft','partner-b-soft','success-soft','warning-soft','danger-soft','info-soft'];
  const inks = ['text-primary','text-secondary','text-muted','primary','primary-hover','secondary','accent-tertiary','success','danger','warning','info'];
  for (let hue=0; hue<360; hue+=5) for (const chroma of [0,.05,.1,.15,.2])
    for (const harmony of ['complementary','analogous','split','monochromatic'])
      for (const mode of ['light','dark']) {
        const {tokens:p} = generatePalette({hue,chroma,harmony,mode});
        for (const value of Object.values(p)) assert.match(value, /^#[0-9a-f]{6}$/);
        for (const fg of inks) for (const bg of surfaces)
          assert.ok(contrast(p['--'+fg],p['--'+bg]) >= 4.5, `${fg} vs ${bg}: ${hue} ${mode}`);
        for (const bg of surfaces) assert.ok(contrast(p['--border-strong'],p['--'+bg]) >= 3);
        for (const bg of ['--primary','--primary-hover']) assert.ok(contrast(p['--on-primary'],p[bg]) >= 4.5);
        assert.ok(contrast(p['--on-danger'],p['--danger']) >= 4.5);
        assert.ok(contrast(p['--hero-negative'],p['--primary']) >= 4.5);
      }
});
