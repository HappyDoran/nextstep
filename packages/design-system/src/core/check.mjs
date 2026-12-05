#!/usr/bin/env node
// 공통 코어 검사. 프로젝트 테스트가 실행한다(예: node src/core/check.mjs). Node 표준 라이브러리만 쓴다.
// 1) 코어 파일이 받은 그대로인지(manifest.json 해시) 2) 프로젝트 tokens.css가 공통 토큰을 덮어쓰지 않는지(brand 단계만 허용)
// 3) 모든 var(--ds-*) 참조가 풀리는지 4) Light·Dark 대비가 기준을 넘는지.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve as abs } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CORE = dirname(fileURLToPath(import.meta.url));
const THEME = /data-ds-theme/;

/** 프로젝트가 덮어써도 되는 공통 토큰: 브랜드 단계 */
export const overridable = name => /^--ds-palette-brand-\d+$/.test(name);

export function blocks(css) {
  return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector.trim(),
    values: Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, n, v]) => [n, v.trim()])),
  }));
}

/** 코어 primitives·tokens 다음에 프로젝트 CSS를 겹쳐 Light·Dark 값 표를 만든다(mobile.css는 크기만 바꾸므로 제외). */
export function load(projectFiles = []) {
  const all = [join(CORE, 'primitives.css'), join(CORE, 'tokens.css'), ...projectFiles].flatMap(f => blocks(readFileSync(f, 'utf8')).map(b => ({ ...b, file: f })));
  const pick = mode => Object.assign({}, ...all.filter(({ selector }) => selector.includes(`data-ds-theme="${mode}"`) || selector.includes('[data-ds-theme]') || !THEME.test(selector)).map(b => b.values));
  return { all, light: pick('light'), dark: pick('dark') };
}

export function resolve(name, values, seen = []) {
  if (seen.includes(name)) throw new Error(`토큰 순환: ${[...seen, name].join(' → ')}`);
  if (!(name in values)) throw new Error(`정의되지 않은 토큰: ${name}`);
  return values[name].replace(/var\((--ds-[\w-]+)\)/g, (_, ref) => resolve(ref, values, [...seen, name]));
}

export function contrast(a, b) {
  const lum = hex => {
    if (!/^#[\da-f]{6}$/i.test(hex)) throw new Error(`hex가 아님: ${hex}`);
    const [r, g, bl] = hex.slice(1).match(/../g).map(v => { const c = parseInt(v, 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return r * 0.2126 + g * 0.7152 + bl * 0.0722;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** [글자, 배경, 최소 대비]. 프로젝트가 자기 역할 조합을 extraPairs로 더한다. */
export const PAIRS = [
  ...['background', 'card', 'muted'].flatMap(bg => [['foreground', bg, 4.5], ['muted-foreground', bg, 4.5], ['ring', bg, 3]]),
  ...['primary', 'action-hover', 'action-active'].map(bg => ['primary-foreground', bg, 4.5]),
  ...['success', 'warning', 'destructive', 'info'].map(r => [r, `${r}-muted`, 4.5]),
  ...['primary', 'destructive', 'success', 'warning', 'info'].map(r => [`${r}-foreground`, r, 4.5]),
  ['link', 'background', 4.5], ['link', 'card', 4.5],
  ['foreground', 'surface-hover', 4.5], ['foreground', 'surface-pressed', 4.5],
  ['destructive-foreground', 'destructive-hover', 4.5],
  ['input', 'card', 3], ['foreground-subtle', 'card', 3],
  // 선택 표시(Segmented·OptionChip·CheckChip)는 연한 secondary 면이 카드와 거의 같아 primary 테두리가 구분을 맡는다(바깥 면과 안쪽 secondary 면 둘 다).
  ['primary', 'card', 3], ['primary', 'background', 3], ['primary', 'secondary', 3],
  ...['card', 'popover', 'secondary', 'accent'].map(r => [`${r}-foreground`, r, 4.5]),
  ['highlight', 'highlight-muted', 4.5],
];

const sha = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const walk = dir => readdirSync(dir).flatMap(e => (statSync(join(dir, e)).isDirectory() ? walk(join(dir, e)) : [join(dir, e)]));

/**
 * 문제 목록을 돌려준다(빈 배열이면 통과).
 * src: 프로젝트 디자인 기초 src(코어의 부모). tokens.css가 있으면 겹쳐 읽고, 그 안의 .ts·.tsx·.css의 var(--ds-*)를 확인한다.
 */
export function check({ src = dirname(CORE), extraPairs = [], integrity = true } = {}) {
  const problems = [];
  if (integrity) {
    const manifestPath = join(CORE, 'manifest.json');
    if (!existsSync(manifestPath)) problems.push('core/manifest.json 없음: 공통 저장소에서 node ds.mjs sync로 받으세요.');
    else {
      const { files } = JSON.parse(readFileSync(manifestPath, 'utf8'));
      for (const [file, hash] of Object.entries(files)) {
        if (!existsSync(join(CORE, file))) problems.push(`코어 파일 없음: ${file}`);
        else if (sha(join(CORE, file)) !== hash) problems.push(`코어 파일을 직접 고침: ${file} (공통 저장소에서 고치고 sync하세요)`);
      }
      for (const file of readdirSync(CORE)) if (file !== 'manifest.json' && !(file in files)) problems.push(`코어에 없는 파일: ${file}`);
    }
  }
  const projectTokens = abs(src, 'tokens.css');
  const projectFiles = existsSync(projectTokens) && projectTokens !== join(CORE, 'tokens.css') ? [projectTokens] : [];
  const { all, light, dark } = load(projectFiles);
  const core = new Set(all.filter(b => !projectFiles.includes(b.file)).flatMap(b => Object.keys(b.values)));
  for (const b of all) if (projectFiles.includes(b.file)) for (const name of Object.keys(b.values)) {
    if (core.has(name) && !overridable(name)) problems.push(`공통 토큰을 덮어씀: ${name} (brand 단계만 바꿀 수 있습니다. 다른 이름으로 새 토큰을 만드세요)`);
  }
  // :root에만 둔 var() 별칭이 테마 값을 가리키면 Dark에서도 Light 계산값이 상속된다.
  const themed = new Set(all.filter(b => THEME.test(b.selector)).flatMap(b => Object.keys(b.values)));
  for (const b of all) if (!THEME.test(b.selector)) for (const [name, value] of Object.entries(b.values)) {
    for (const [, ref] of value.matchAll(/var\((--ds-[\w-]+)\)/g)) if (themed.has(ref)) problems.push(`${name}는 테마 값 ${ref}를 :root에서만 참조함(테마 선택자에 두세요)`);
  }
  const used = new Set();
  for (const file of walk(src).filter(f => /\.(tsx?|css)$/.test(f) && !f.includes('node_modules'))) {
    for (const [, name] of readFileSync(file, 'utf8').matchAll(/var\((--ds-[\w-]+)\)/g)) used.add(`${name}\t${relative(src, file)}`);
  }
  for (const [mode, values] of [['light', light], ['dark', dark]]) {
    for (const name of Object.keys(values)) try { resolve(name, values); } catch (e) { problems.push(`${mode}: ${e.message}`); }
    for (const entry of used) { const [name, file] = entry.split('\t'); if (!(name in values)) problems.push(`${file}: 정의되지 않은 토큰 ${name}`); }
    for (const [text, bg, min] of [...PAIRS, ...extraPairs]) {
      try {
        const ratio = contrast(resolve(`--ds-color-${text}`, values), resolve(`--ds-color-${bg}`, values));
        if (ratio < min) problems.push(`${mode}: ${text}/${bg} 대비 ${ratio.toFixed(2)} < ${min}`);
      } catch (e) { problems.push(`${mode}: ${text}/${bg} ${e.message}`); }
    }
  }
  return [...new Set(problems)];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = check();
  const { version } = existsSync(join(CORE, 'manifest.json')) ? JSON.parse(readFileSync(join(CORE, 'manifest.json'), 'utf8')) : {};
  console.log(problems.length ? `공통 코어 ${version ?? '?'} 검사 실패 ${problems.length}\n  ${problems.join('\n  ')}` : `공통 코어 ${version} 검사 통과`);
  process.exitCode = problems.length ? 1 : 0;
}
