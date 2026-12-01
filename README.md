# hebrew-srt-fixer
Free tool: fixes Hebrew subtitles (.srt and .vtt) whose dot or question mark shows on the wrong side. Drop one file or many. Runs in your browser, no upload.

Live: https://edenbager.github.io/hebrew-srt-fixer/

How: each Hebrew text line gets Unicode right-to-left embedding marks (U+202B ... U+202C). Timings, cue settings and WebVTT NOTE and STYLE blocks stay as they are.

Tests: `node test.js`
