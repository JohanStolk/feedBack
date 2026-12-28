// Pins the "Missed notes fall off" option in plugins/highway_3d (missFall).
// A gem the scorer marks missed drops off the strike line and out of view,
// instead of only getting a red outline. A refactor that drops the setting
// wiring, lets the linger cull hide a falling gem, or keeps drawing it after
// the fall would silently break the feedback.
//
// Source-level only — same strategy as the other tests/js/ files.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SCREEN_JS = path.join(__dirname, '..', '..', 'plugins', 'highway_3d', 'screen.js');
const SETTINGS_HTML = path.join(__dirname, '..', '..', 'plugins', 'highway_3d', 'settings.html');
const src = fs.readFileSync(SCREEN_JS, 'utf8').replace(/\r\n/g, '\n');

test('missFall is an off-by-default boolean setting with a setter', () => {
    assert.match(src, /const BG_DEFAULTS = \{[^\n]*\bmissFall: false\b/, 'BG_DEFAULTS.missFall = false');
    assert.match(src, /_BG_BOOL_KEYS = new Set\(\[[^\n]*'missFall'/, 'coerced as a boolean');
    assert.match(src, /window\.h3dBgSetMissFall\s*=\s*\(v\)\s*=>\s*_bgWriteGlobal\('missFall', !!v\)/);
    assert.match(src, /_missFall\s*=\s*_bgReadSetting\(panelKey, 'missFall'\)/, 'read per panel');
});

test('the settings panel has the checkbox, unchecked by default', () => {
    const html = fs.readFileSync(SETTINGS_HTML, 'utf8').replace(/\r\n/g, '\n');
    assert.match(html, /<input type="checkbox" id="h3d-missfall"\s+onchange="window\.h3dBgSetMissFall/);
    assert.match(html, /_setChk\('h3d-missfall',\s*_bgBool\('missFall', false\)\)/);
});

test('a miss, or a provisional unheard single note, at or past the line starts the fall once', () => {
    assert.match(
        src,
        /if \(_missFall && _fallP < 0 && dt <= 0 && !_missFallStart\.has\(_fallKey\)\s*&& \(_ndState === 'miss' \|\| \(!_ndState && _ndUnheardFor\(n, fromChord\)\)\)\)/,
    );
    assert.match(src, /if \(!_missFall \|\| fromChord \|\| !_ndRawProvider\) return false;/, 'chords wait for the verdict');
    assert.match(src, /r\.state === 'unheard'/);
    assert.match(src, /_probeSt !== 'miss'\s*&& !\(!_missFallStart\.has\(_fallKey\) && _ndUnheardFor\(n, fromChord\)\)\) return;/,
        'the linger cull keeps an unheard note so it can fall');
    assert.match(src, /_missFallStart\.set\(_fallKey, now\)/, 'timed in song seconds (freezes on pause)');
});

test('a falling gem is not culled by the linger deadline, and is gone after the fall', () => {
    assert.match(src, /const _overLinger = now > _lingerDeadline && _fallP < 0;/);
    assert.match(src, /else if \(_fe < MISS_FALL_SEC\) _fallP = _fe \/ MISS_FALL_SEC;\s*else \{[\s\S]{0,200}?return;/);
    assert.match(src, /if \(_fe < 0\) _missFallStart\.delete\(_fallKey\);/, 'a backward seek re-arms the note');
    assert.match(src, /if \(hasSus && !_overLinger && _fallP < 0 &&/, 'no sustain trail while falling');
});

test('a late hit during the fall pops the note back, and a seek back re-arms it', () => {
    assert.match(src, /if \(_fallP >= 0 && _ndGood\) \{\s*_missFallStart\.set\(_fallKey, null\);/);
    assert.match(src, /if \(_f0 === null\) \{\s*if \(dt > 0\) _missFallStart\.delete\(_fallKey\);/);
});

test('the fall goes straight down the screen, without turning', () => {
    assert.match(src, /let x = xBase \+ slideXNow;/);
    assert.match(src, /let noteZ = sustained \? 0 : Math\.min\(0, dZ\(dt\)\);/);
    assert.match(src, /const y = sY\(s\);/, 'height stays: the gem slides above the board');
    assert.match(src, /const approachRot = n\.f > 0/, 'no tumble');
    const block = src.slice(src.indexOf('if (_fallP >= 0) {\n                _ndState'));
    const body = block.slice(0, 1600);
    assert.match(body, /\.project\(cam\)/);
    assert.match(body, /_fv\.y -= \(_fv\.y \+ 1\.3\) \* \(0\.6 \* _fp/, 'moving from the first frame');
    assert.match(body, /\.unproject\(cam\)/);
    assert.match(body, /x = _cp\.x \+/);
    assert.match(body, /noteZ = _cp\.z \+/);
    assert.doesNotMatch(body, /approachRot \+=|(?<![.\w])y -= /);
});

test('labels on a falling gem keep their on-screen size (no blow-up near the camera)', () => {
    assert.match(src, /let _fallLblK = 1;/);
    assert.match(src, /const _d0 = -_fv\.set\(x, _hy, noteZ\)\.applyMatrix4\(cam\.matrixWorldInverse\)\.z;\s*_fv\.set\(x, _hy, noteZ\)\.project\(cam\);/,
        'depth measured before the gem moves');
    assert.match(src, /noteZ = _cp\.z \+ \(_fv\.z - _cp\.z\) \* _k;[\s\S]{0,400}?_fallLblK = Math\.min\(1, _d1 \/ _d0\);/,
        'and again after, as a shrink-only ratio');
    assert.match(src, /const sLbl = LBL_MULT \* distFactor \* _textSizeMul \* _fallLblK;/, 'applied to the label scale');
    assert.match(src, /if \(noteNamesVisible && !fromChord && _noteNameOpenMidi\[s\] !== undefined/, 'note names stay on while falling');
});

test('marks on a falling gem keep their on-screen size too (bend, H/P, palm mute, harmonic)', () => {
    assert.match(src, /const cs = NH \* 2\.4 \* _fallLblK;/, 'bend chevrons');
    assert.match(src, /l\.position\.set\(x, y \+ techniqueYNow \+ NH \* 1\.1 \* _fallLblK, noteZ \+ K\);/, 'bend offset');
    assert.match(src, /tri\.scale\.set\(NH \* 1\.8 \* _fallLblK, NH \* 1\.60 \* _fallLblK, 1\);/, 'hammer-on / pull-off');
    assert.match(src, /_pmMark\.scale\.set\(_sx, NH \* 1\.60 \* _fallLblK, 1\);/, 'palm / fret-hand mute');
    assert.match(src, /harmMark\.scale\.set\(harmScaleX, NH \* 2\.0 \* _fallLblK, 1\);/, 'harmonic');
});

test('the falling gem itself keeps its on-screen size (body, outline, edges, glow)', () => {
    for (const part of ['glow', 'outline', 'edges', 'core']) {
        assert.match(src, new RegExp(`if \\(_fallLblK !== 1\\) ${part}\\.scale\\.multiplyScalar\\(_fallLblK\\);`), part);
    }
});
