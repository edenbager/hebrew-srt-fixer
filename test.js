const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { fixSrt, fixVtt, fixSubtitle, fixBatch, detectFormat, removeMarks } = require('./fix.js');
let pass = 0;
function t(name, fn) { fn(); pass++; console.log('PASS', name); }
const RLE = '\u202B', PDF = '\u202C';
const srt = '1\n00:00:01,000 --> 00:00:02,500\nשלום לכולם.\n\n2\n00:00:03,000 --> 00:00:04,000\nHello there.\n';

t('Hebrew line wrapped', () => {
  const r = fixSrt(srt).text.split('\n');
  assert.strictEqual(r[2], RLE + 'שלום לכולם.' + PDF);
});
t('English line untouched', () => assert.strictEqual(fixSrt(srt).text.split('\n')[6], 'Hello there.'));
t('index and timing untouched', () => {
  const r = fixSrt(srt).text.split('\n');
  assert.strictEqual(r[0], '1');
  assert.strictEqual(r[1], '00:00:01,000 --> 00:00:02,500');
});
t('changed count = 1', () => assert.strictEqual(fixSrt(srt).changed, 1));
t('idempotent', () => {
  const once = fixSrt(srt).text;
  assert.strictEqual(fixSrt(once).text, once);
  assert.strictEqual(fixSrt(once).changed, 0);
});
t('CRLF kept', () => {
  const r = fixSrt(srt.replace(/\n/g, '\r\n')).text;
  assert.ok(r.includes('\r\n'));
  assert.ok(!/[^\r]\n/.test(r));
});
t('BOM dropped', () => assert.ok(!fixSrt('\uFEFF' + srt).text.startsWith('\uFEFF')));
t('old RLM marks replaced, not stacked', () => {
  const r = fixSrt('1\n00:00:01,000 --> 00:00:02,000\n\u200Fמה?\n').text.split('\n')[2];
  assert.strictEqual(r, RLE + 'מה?' + PDF);
});
t('removeMarks undoes fix', () => assert.strictEqual(removeMarks(fixSrt(srt).text), srt));
t('mixed line with Hebrew wrapped', () => {
  const r = fixSrt('1\n00:00:01,000 --> 00:00:02,000\nזה iPhone 15!\n').text.split('\n')[2];
  assert.strictEqual(r, RLE + 'זה iPhone 15!' + PDF);
});
// ---- v2: WebVTT, auto-detect, batch ----
const vtt = [
  'WEBVTT - שיעור 1',
  'Kind: captions',
  '',
  'NOTE הערה בעברית שלא מוצגת.',
  'עוד שורת הערה.',
  '',
  'STYLE',
  '::cue { color: yellow }',
  '',
  'פתיחה',
  '00:01.000 --> 00:03.000 align:start position:10%',
  'שלום, מה שלומך?',
  '<v דנה>זה iPhone 15, נכון?',
  '',
  '00:00:04.500 --> 00:00:06.000',
  'Hello again.',
  '',
].join('\n');
const fixedVtt = () => fixVtt(vtt).text.split('\n');

t('vtt: header block untouched', () => {
  const r = fixedVtt();
  assert.strictEqual(r[0], 'WEBVTT - שיעור 1');
  assert.strictEqual(r[1], 'Kind: captions');
});
t('vtt: NOTE block untouched (even Hebrew)', () => {
  const r = fixedVtt();
  assert.strictEqual(r[3], 'NOTE הערה בעברית שלא מוצגת.');
  assert.strictEqual(r[4], 'עוד שורת הערה.');
});
t('vtt: STYLE block untouched', () => assert.strictEqual(fixedVtt()[7], '::cue { color: yellow }'));
t('vtt: Hebrew cue id and timing with settings untouched', () => {
  const r = fixedVtt();
  assert.strictEqual(r[9], 'פתיחה');
  assert.strictEqual(r[10], '00:01.000 --> 00:03.000 align:start position:10%');
  assert.strictEqual(r[14], '00:00:04.500 --> 00:00:06.000');
});
t('vtt: Hebrew cue text wrapped (punctuation, voice tag, English, numbers)', () => {
  const r = fixedVtt();
  assert.strictEqual(r[11], RLE + 'שלום, מה שלומך?' + PDF);
  assert.strictEqual(r[12], RLE + '<v דנה>זה iPhone 15, נכון?' + PDF);
});
t('vtt: English cue untouched, changed = 2', () => {
  assert.strictEqual(fixedVtt()[15], 'Hello again.');
  assert.strictEqual(fixVtt(vtt).changed, 2);
});
t('vtt: idempotent and removeMarks undoes it', () => {
  const once = fixVtt(vtt).text;
  assert.strictEqual(fixVtt(once).text, once);
  assert.strictEqual(removeMarks(once), vtt);
});
t('vtt: CRLF kept', () => {
  const r = fixVtt(vtt.replace(/\n/g, '\r\n')).text;
  assert.ok(r.includes('\r\n') && !/[^\r]\n/.test(r));
});
t('srt: mixed Hebrew + English + numbers + punctuation lines', () => {
  const s = '7\n00:01:00,000 --> 00:01:02,000\nשילמתי 120 ש"ח על ה-USB-C.\n- באמת? (כן!)\nOK 100%\n';
  const r = fixSrt(s).text.split('\n');
  assert.strictEqual(r[2], RLE + 'שילמתי 120 ש"ח על ה-USB-C.' + PDF);
  assert.strictEqual(r[3], RLE + '- באמת? (כן!)' + PDF);
  assert.strictEqual(r[4], 'OK 100%');
});
t('detectFormat: content, BOM and file name', () => {
  assert.strictEqual(detectFormat(vtt), 'vtt');
  assert.strictEqual(detectFormat('﻿' + vtt), 'vtt');
  assert.strictEqual(detectFormat(srt), 'srt');
  assert.strictEqual(detectFormat('', 'a.VTT'), 'vtt');
});
t('fixSubtitle: auto-detects and matches fixSrt / fixVtt', () => {
  assert.deepStrictEqual(fixSubtitle(srt), Object.assign(fixSrt(srt), {format: 'srt'}));
  assert.deepStrictEqual(fixSubtitle(vtt), Object.assign(fixVtt(vtt), {format: 'vtt'}));
  assert.strictEqual(fixSubtitle(vtt, 'srt').format, 'srt');
});
t('fixBatch: order, names, formats, counts', () => {
  const r = fixBatch([{name: 'ep1.he.srt', text: srt}, {name: 'ep2.VTT', text: vtt}, {name: 'ep3.srt', text: 'Hi\n'}]);
  assert.deepStrictEqual(r.map(x => x.outName), ['ep1.he.fixed.srt', 'ep2.fixed.vtt', 'ep3.fixed.srt']);
  assert.deepStrictEqual(r.map(x => x.changed), [1, 2, 0]);
  assert.strictEqual(r[1].text, fixVtt(vtt).text);
  assert.strictEqual(fixBatch([]).length, 0);
});
t('real sample file: every Hebrew line wrapped, timings kept', () => {
  const file = path.join(__dirname, '..', 'subtitles', 'test-he.srt');
  if (!fs.existsSync(file)) return console.log('  (sample file not in this copy, skipped)');
  const text = fs.readFileSync(file, 'utf8');
  const out = fixSrt(text).text.split(/\r?\n/);
  const hebrew = out.filter(l => /[֐-׿]/.test(l));
  assert.ok(hebrew.length > 0 && hebrew.every(l => l.startsWith(RLE) && l.endsWith(PDF)));
  assert.strictEqual(removeMarks(out.join('\n')), text.replace(/^﻿/, '').replace(/\r\n/g, '\n'));
});

// ---- page checks (static) ----
const page = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const script = page.split('<script>')[1] || '';
t('page: multi-file .srt/.vtt input', () => assert.ok(/<input[^>]+accept="\.srt,\.vtt"[^>]+multiple/.test(page)));
t('page: Hebrew + English SEO title, description, OpenGraph', () => {
  assert.ok(/<title>[^<]*תיקון כתוביות בעברית[^<]*Hebrew RTL SRT VTT subtitle fixer/.test(page));
  assert.ok(/<meta name="description" content="[^"]*תיקון כתוביות בעברית[^"]*Hebrew RTL SRT VTT subtitle fixer/.test(page));
  for (const p of ['og:title', 'og:description', 'og:url', 'og:type']) assert.ok(page.includes('property="' + p + '"'), p);
});
t('page: no outside code, files stay in the browser', () => {
  assert.strictEqual(/<(script|link)[^>]+(src|href)="https?:\/\/[^"]+"[^>]*>/.test(page.replace(/<link rel="canonical"[^>]+>/, '')), false);
  assert.ok(/fetch\(|XMLHttpRequest|sendBeacon/.test(script) === false);
  assert.ok(page.includes('Files never leave your browser'));
});
t('page: SUPPORT_URL slot at the top of the script, empty by default', () => {
  assert.ok(script.trimStart().startsWith('// Set this'));
  assert.ok(script.slice(0, 200).includes('const SUPPORT_URL = "";'));
});
t('page: feed text never written as HTML', () => assert.ok(!/innerHTML|insertAdjacentHTML|document\.write/.test(script)));

console.log(pass + ' PASS, ALL PASSED');
