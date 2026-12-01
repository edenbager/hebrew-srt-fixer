// Hebrew subtitle RTL fixer (.srt and .vtt): wraps each Hebrew text line in RLE ... PDF
// (Unicode "right-to-left embedding" marks) so players that render
// left-to-right keep the final dot or "?" on the correct (left) side.
const RLE = '\u202B', PDF = '\u202C';
const CONTROL = /[\u200E\u200F\u202A-\u202E]/g;
const HEBREW = /[\u0590-\u05FF]/;
const TIMING = /^\d\d:\d\d:\d\d[,.]\d{3}\s*-->/;
// WebVTT timestamps may leave out the hours: "00:01.000 --> 00:03.000 align:start".
const VTT_TIMING = /^(\d+:)?\d\d:\d\d\.\d{3}\s*-->/;
// WebVTT blocks that hold no subtitle text: they are copied as they are.
const VTT_META = /^(NOTE|STYLE|REGION)([ \t]|$)/;

function isTextLine(line) {
  const t = line.trim();
  return t !== '' && !/^\d+$/.test(t) && !TIMING.test(t);
}

function fixLine(line) {
  const clean = line.replace(CONTROL, '');
  if (!isTextLine(clean) || !HEBREW.test(clean)) return clean;
  return RLE + clean + PDF;
}

// Shared by both formats: keeps the file's line ending, drops a BOM,
// runs fixOne on each line and counts the lines that changed.
function mapLines(text, fixOne) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  let changed = 0;
  const out = lines.map((l, i) => {
    const f = fixOne(l, i);
    if (f !== l) changed++;
    return f;
  });
  return { text: out.join(eol), changed };
}

function fixSrt(text) {
  return mapLines(text, fixLine);
}

// WebVTT: only cue text lines change. The WEBVTT header block, NOTE, STYLE and
// REGION blocks, cue ids and timing lines (with their cue settings) stay as they are.
function fixVtt(text) {
  let block = 'start';  // start | meta | cue-head | cue-text
  return mapLines(text, line => {
    if (line.trim() === '') {
      block = 'start';
      return line;
    }
    if (block === 'start') {
      block = /^WEBVTT/.test(line) || VTT_META.test(line) ? 'meta' : 'cue-head';
    }
    if (block === 'meta') return line;
    if (block === 'cue-head') {
      if (VTT_TIMING.test(line.trim())) block = 'cue-text';
      return line;  // cue id or timing line
    }
    const clean = line.replace(CONTROL, '');
    return HEBREW.test(clean) ? RLE + clean + PDF : clean;
  });
}

// "vtt" when the file starts with WEBVTT (or the name ends in .vtt), else "srt".
function detectFormat(text, name) {
  if (/^\uFEFF?WEBVTT/.test(text)) return 'vtt';
  if (name && /\.vtt$/i.test(name)) return 'vtt';
  return 'srt';
}

function fixSubtitle(text, format) {
  const fmt = format === 'srt' || format === 'vtt' ? format : detectFormat(text);
  const r = fmt === 'vtt' ? fixVtt(text) : fixSrt(text);
  return { text: r.text, changed: r.changed, format: fmt };
}

// files: [{ name, text }]. Returns one result per file, in the same order,
// with the name to save it under: "movie.he.srt" -> "movie.he.fixed.srt".
function fixBatch(files) {
  return files.map(({ name, text }) => {
    const r = fixSubtitle(text, detectFormat(text, name));
    const base = String(name || 'subtitles').replace(/\.(srt|vtt)$/i, '');
    return { name, outName: base + '.fixed.' + r.format, format: r.format, text: r.text, changed: r.changed };
  });
}

function removeMarks(text) {
  return text.replace(CONTROL, '');
}

if (typeof module !== 'undefined') {
  module.exports = { fixSrt, fixVtt, fixSubtitle, fixBatch, detectFormat, removeMarks, fixLine };
}
