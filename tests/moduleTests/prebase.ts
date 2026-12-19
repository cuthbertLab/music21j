import * as QUnit from 'qunit';
import * as music21 from '../../src/main';

const { test } = QUnit;

export default function tests() {
    test('music21.prebase.ProtoM21Object.classes', assert => {
        const n = new music21.note.Note();
        assert.deepEqual(n.classes, [
            'Note',
            'NotRest',
            'GeneralNote',
            'Music21Object',
            'ProtoM21Object',
            'object',
        ]);
    });
    test('music21.prebase.ProtoM21Object.isClassOrSubclass', assert => {
        const n = new music21.note.Note();
        assert.ok(n.isClassOrSubclass('Note'));
        assert.ok(n.isClassOrSubclass('GeneralNote'));
        assert.ok(n.isClassOrSubclass('music21.note.Note'));
        assert.ok(n.isClassOrSubclass(music21.note.Note));
        assert.ok(n.isClassOrSubclass([music21.note.Rest, music21.note.Note]));
        assert.notOk(n.isClassOrSubclass('Rest'));
    });
    test('music21.prebase.ProtoM21Object.classSet', assert => {
        const n = new music21.note.Note();
        assert.ok(n.classSet.has('Note'));
        assert.ok(n.classSet.has('GeneralNote'));
        assert.ok(n.classSet.has('music21.note.GeneralNote'));
        assert.ok(n.classSet.has(music21.note.GeneralNote));
        assert.notOk(n.classSet.has('Rest'));
    });

    test('music21.prebase.ProtoM21Object.clone', assert => {
        const d = new music21.duration.Duration('half');
        d.dots = 2;
        const d2 = d.clone();
        assert.equal(d.quarterLength, d2.quarterLength, 'Prebase duration cloned');

        const n = new music21.note.Note('D4');
        const n2 = n.clone();
        n.pitch.octave = 5;
        assert.equal(
            n2.pitch.octave,
            4,
            'Deep Note clone retains separate pitch objects.'
        );
        const n3 = n.clone(false);
        n.pitch.octave = 6;
        assert.equal(
            n3.pitch.octave,
            6,
            'Shallow Note clone shares a pitch object.'
        );
    });

    test('music21.prebase.ProtoM21Object.clone deep copies data', assert => {
        class Helper {}
        const p = new music21.prebase.ProtoM21Object() as any;
        p.list = [1, [2, 3]];
        p.data = { inner: { value: 1 } };
        p.data.self = p.data;
        p.map = new Map([['k', [1]]]);
        p.pitches = [new music21.pitch.Pitch('D4')];
        const sharedPitch = new music21.pitch.Pitch('E4');
        p.pitchA = sharedPitch;
        p.pitchB = sharedPitch;
        p.weak = new WeakMap();
        p.helper = new Helper();

        const c = p.clone();
        assert.deepEqual(c.list, [1, [2, 3]]);
        assert.notStrictEqual(c.list[1], p.list[1], 'nested array copied');
        assert.notStrictEqual(c.data.inner, p.data.inner, 'nested object copied');
        assert.strictEqual(c.data.self, c.data, 'cycle points to the copy');
        assert.notStrictEqual(c.map.get('k'), p.map.get('k'), 'Map values copied');
        assert.ok(c.pitches[0] instanceof music21.pitch.Pitch, 'Pitch in array keeps class');
        assert.notStrictEqual(c.pitches[0], p.pitches[0], 'Pitch in array cloned');
        assert.equal(c.pitches[0].nameWithOctave, 'D4');
        assert.notStrictEqual(c.pitchA, sharedPitch);
        assert.strictEqual(c.pitchA, c.pitchB, 'one Pitch in two places stays one Pitch');
        assert.strictEqual(c.weak, p.weak, 'WeakMap shared');
        assert.strictEqual(c.helper, p.helper, 'non-music21 class instances shared');
    });

    test('music21.prebase.ProtoM21Object.clone cycle', assert => {
        const p = new music21.prebase.ProtoM21Object() as any;
        p.selfRef = p;
        const c = p.clone();
        assert.strictEqual(c.selfRef, c);
    });

    test('music21.prebase.ProtoM21Object.clone returns the memo copy', assert => {
        const memo = new WeakMap();
        const p = new music21.pitch.Pitch('C4');
        const pClone = p.clone(true, memo);
        assert.strictEqual(p.clone(true, memo), pClone, 'ProtoM21Object');
        const n = new music21.note.Note('D4');
        const nClone = n.clone(true, memo);
        assert.strictEqual(n.clone(true, memo), nClone, 'Music21Object');
    });

    test('music21.prebase.ProtoM21Object every class constructs and clones', assert => {
        // clone() calls each constructor with no arguments.
        const failures: string[] = [];
        const seen = new Set();
        for (const [modName, mod] of Object.entries(music21)) {
            if (!mod || typeof mod !== 'object') {
                continue;
            }
            for (const [name, cls] of Object.entries(mod)) {
                if (
                    typeof cls !== 'function'
                    || seen.has(cls)
                    || !(cls.prototype instanceof music21.prebase.ProtoM21Object)
                ) {
                    continue;
                }
                seen.add(cls);
                try {
                    new (cls as any)().clone();
                } catch (e) {
                    failures.push(`${modName}.${name}: ${e.message}`);
                }
            }
        }
        assert.ok(seen.size > 50, `checked ${seen.size} classes`);
        assert.deepEqual(failures, []);
    });
}
