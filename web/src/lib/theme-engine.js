// Pure OKLCH -> sRGB palette generator. No DOM or dependencies.
export const DEFAULT_THEME = Object.freeze({
  hue: 150, chroma: 0.10, harmony: 'complementary', mode: 'light',
});

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const wrap = h => ((h % 360) + 360) % 360;
const number = (x, fallback) => typeof x === 'number' && Number.isFinite(x) ? x : fallback;

export function normalizeTheme(input = {}) {
  input = input && typeof input === 'object' ? input : {};
  return {
    hue: wrap(number(input.hue, DEFAULT_THEME.hue)),
    chroma: clamp(number(input.chroma, DEFAULT_THEME.chroma), 0, 0.20),
    harmony: ['complementary', 'analogous', 'split', 'monochromatic'].includes(input.harmony)
      ? input.harmony : DEFAULT_THEME.harmony,
    mode: ['light', 'dark', 'system'].includes(input.mode) ? input.mode : DEFAULT_THEME.mode,
  };
}

function linearRGB(L, C, H) {
  const angle = H * Math.PI / 180;
  const a = C * Math.cos(angle), b = C * Math.sin(angle);
  const l = (L + 0.3963377774*a + 0.2158037573*b)**3;
  const m = (L - 0.1055613458*a - 0.0638541728*b)**3;
  const s = (L - 0.0894841775*a - 1.2914855480*b)**3;
  return [
    4.0767416621*l - 3.3077115913*m + 0.2309699292*s,
    -1.2684380046*l + 2.6097574011*m - 0.3413193965*s,
    -0.0041960863*l - 0.7034186147*m + 1.7076147010*s,
  ];
}

export function color(L, C, H) {
  L = clamp(L, 0, 1); C = Math.max(0, C);
  const inGamut = rgb => rgb.every(v => v >= -1e-7 && v <= 1 + 1e-7);
  let rgb = linearRGB(L, C, H);
  if (!inGamut(rgb)) {
    let lo = 0, hi = C;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(linearRGB(L, mid, H))) lo = mid;
      else hi = mid;
    }
    rgb = linearRGB(L, lo, H);
  }
  const encode = v => {
    v = clamp(v, 0, 1);
    return Math.round(255 * (v <= 0.0031308 ? 12.92*v : 1.055*v**(1/2.4) - 0.055))
      .toString(16).padStart(2, '0');
  };
  return '#' + rgb.map(encode).join('');
}

function luminance(hex) {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i+2), 16) / 255)
    .map(v => v <= 0.04045 ? v/12.92 : ((v+0.055)/1.055)**2.4);
  return 0.2126*rgb[0] + 0.7152*rgb[1] + 0.0722*rgb[2];
}

export function contrast(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);
}

// Adjust lightness until the actual rounded sRGB colors pass contrast.
function readable(L, C, H, backgrounds, dark, target = 4.5) {
  for (let i = 0; i <= 100; i++) {
    const candidate = color(clamp(L + (dark ? 1 : -1)*i*0.01, 0, 1), C, H);
    if (backgrounds.every(bg => contrast(candidate, bg) >= target)) return candidate;
  }
  const fallback = dark ? '#ffffff' : '#000000';
  if (backgrounds.every(bg => contrast(fallback, bg) >= target)) return fallback;
  throw new Error('Theme contrast target cannot be met');
}

export function generatePalette(input, systemDark = false) {
  const { hue: H, chroma: C, harmony, mode } = normalizeTheme(input);
  const dark = mode === 'dark' || (mode === 'system' && systemDark);
  const offsets = { complementary: 180, analogous: 30, split: 150, monochromatic: 0 };
  const A = wrap(H + offsets[harmony]);
  const B = wrap(H + (harmony === 'split' ? 210 : offsets[harmony]));
  const tone = (light, night, c, h = H) => color(dark ? night : light, c, h);
  const p = {
    '--bg-app': tone(.96,.15,C*.14),
    '--bg-surface': tone(.99,.20,C*.09),
    '--bg-elevated': tone(1,.25,C*.06),
    '--bg-subtle': tone(.93,.23,C*.15),
    '--bg-accent': tone(.92,.27,C*.35),
    '--primary-soft': tone(.92,.28,C*.35),
    '--secondary-soft': tone(.93,.27,C*.35,A),
    '--partner-a-soft': tone(.92,.28,C*.35),
    '--partner-b-soft': tone(.92,.28,C*.35,A),
    '--border-default': tone(.87,.34,C*.12),
    '--border-subtle': tone(.92,.28,C*.09),
    '--success-soft': tone(.93,.26,.035,150),
    '--warning-soft': tone(.94,.26,.04,75),
    '--danger-soft': tone(.94,.26,.035,25),
    '--info-soft': tone(.94,.26,.035,240),
  };
  const surfaces = ['--bg-app','--bg-surface','--bg-elevated','--bg-subtle',
    '--bg-accent','--primary-soft','--secondary-soft','--partner-a-soft',
    '--partner-b-soft','--success-soft','--warning-soft','--danger-soft','--info-soft']
    .map(k => p[k]);
  const ink = (light, night, c, h = H, target = 4.5) =>
    readable(dark ? night : light, c, h, surfaces, dark, target);
  Object.assign(p, {
    '--text-primary': ink(.22,.95,C*.08),
    '--text-secondary': ink(.42,.76,C*.08),
    '--text-muted': ink(.49,.70,C*.06),
    '--border-strong': ink(.58,.65,C*.12,H,3),
    '--primary': ink(.43,.78,C),
    '--primary-hover': ink(.37,.84,C),
    '--secondary': ink(.44,.78,C*.85,A),
    '--accent-tertiary': ink(.44,.78,C*.85,B),
    '--success': ink(.43,.79,.10,150),
    '--warning': ink(.43,.79,.10,75),
    '--danger': ink(.43,.79,.13,25),
    '--info': ink(.43,.79,.10,240),
  });
  // One foreground shared by both primary button states.
  p['--text-inverse'] = dark ? '#000000' : '#ffffff';
  p['--on-primary'] = p['--text-inverse'];
  p['--on-danger'] = dark ? '#000000' : '#ffffff';
  p['--partner-a'] = p['--primary'];
  p['--partner-b'] = p['--secondary'];
  p['--finance-income'] = p['--success'];
  p['--finance-expense'] = p['--danger'];
  p['--finance-saving'] = p['--info'];
  p['--finance-reserved'] = p['--warning'];
  p['--hero-negative'] = readable(dark ? .22 : .94, .09, 25, [p['--primary']], !dark);
  return { mode: dark ? 'dark' : 'light', tokens: p };
}
