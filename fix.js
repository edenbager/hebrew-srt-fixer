// Hebrew SRT RTL fixer: wraps each Hebrew text line in RLE ... PDF
// (Unicode "right-to-left embedding" marks) so players that render
// left-to-right keep the final dot or "?" on the correct (left) side.
const RLE = '\u202B', PDF = '\u202C';
const CONTROL = /[\u200E\u200F\u202A-\u202E]/g;
const HEBREW = /[\u0590-\u05FF]/;
const TIMING = /^\d\d:\d\d:\d\d[,.]\d{3}\s*-->/;

function isTextLine(line) {
  const t = line.trim();
  return t !== '' && !/^\d+$/.test(t) && !TIMING.test(t);
}

function fixLine(line) {
  const clean = line.replace(CONTROL, '');
  if (!isTextLine(clean) || !HEBREW.test(clean)) return clean;
  return RLE + clean + PDF;
}

function fixSrt(text) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const body = text.replace(/^\uFEFF/, '');
  const lines = body.split(/\r?\n/);
  let changed = 0;
  const out = lines.map(l => {
    const f = fixLine(l);
    if (f !== l) changed++;
    return f;
  });
  return { text: out.join(eol), changed };
}

function removeMarks(text) {
  return text.replace(CONTROL, '');
}

if (typeof module !== 'undefined') module.exports = { fixSrt, removeMarks, fixLine };
