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

test('a miss at or past the strike line starts the fall once', () => {
    assert.match(
        src,
        /if \(_missFall && _fallP < 0 && _ndState === 'miss' && dt <= 0\s*&& !_missFallStart\.has\(_fallKey\)\)/,
    );
    assert.match(src, /_missFallStart\.set\(_fallKey, now\)/, 'timed in song seconds (freezes on pause)');
});

test('a falling gem is not culled by the linger deadline, and is gone after the fall', () => {
    assert.match(src, /const _overLinger = now > _lingerDeadline && _fallP < 0;/);
    assert.match(src, /else if \(_fe < MISS_FALL_SEC\) _fallP = _fe \/ MISS_FALL_SEC;\s*else \{[\s\S]{0,200}?return;/);
    assert.match(src, /if \(_fe < 0\) _missFallStart\.delete\(_fallKey\);/, 'a backward seek re-arms the note');
    assert.match(src, /if \(hasSus && !_overLinger && _fallP < 0 &&/, 'no sustain trail while falling');
});

test('the fall moves the gem down, toward the camera, and tumbles it', () => {
    assert.match(src, /let y = sY\(s\);/);
    assert.match(src, /let noteZ = sustained \? 0 : Math\.min\(0, dZ\(dt\)\);/);
    const block = src.slice(src.indexOf('if (_fallP >= 0) {\n                _ndState'));
    assert.ok(block.length > 0, 'fall block present');
    const body = block.slice(0, 600);
    assert.match(body, /y -= /);
    assert.match(body, /noteZ \+= /);
    assert.match(body, /approachRot \+= /);
});
