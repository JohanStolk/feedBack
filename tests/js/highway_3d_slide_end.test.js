// Pins the gem lifetime of slide notes in plugins/highway_3d/screen.js
// (drawNote's _lingerDeadline): a note with a slide gets no post-sustain
// linger tail, so its gem doesn't sit on the slide's end fret, where no note
// is played. Source-level checks, like the other tests/js/ files.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SCREEN_JS = path.join(__dirname, '..', '..', 'plugins', 'highway_3d', 'screen.js');
// screen.js is checked in with CRLF; normalise so the checks are EOL-agnostic.
const src = fs.readFileSync(SCREEN_JS, 'utf8').replace(/\r\n/g, '\n');

test('a slide note has no linger tail after its sustain', () => {
    assert.match(src,
        /const extraLinger = slideTrailEnd\(n\) \? 0 : Math\.max\(0, linger - \(n\.sus \|\| 0\)\);/);
});

test('slideTrailEnd covers both pitched (sl) and unpitched (slu) slides', () => {
    const start = src.indexOf('function slideTrailEnd(n)');
    const fn = new Function(src.slice(start, src.indexOf('\n    }\n', start) + 6) + '\nreturn slideTrailEnd;')();
    assert.deepEqual(fn({ sl: 14 }), { endFret: 14, unpitched: false });
    assert.deepEqual(fn({ slu: 5 }), { endFret: 5, unpitched: true });
    assert.equal(fn({ sl: -1, slu: -1 }), null);
    assert.equal(fn({}), null);
});
