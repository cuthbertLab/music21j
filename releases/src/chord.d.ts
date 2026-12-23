/**
 * music21j -- Javascript reimplementation of Core music21p features.
 * music21/chord -- Chord
 *
 * Copyright (c) 2013-24, Michael Scott Asato Cuthbert
 * Based on music21 (=music21p), Copyright (c) 2006-24, Michael Scott Asato Cuthbert
 *
 * Chord related objects (esp. music21.chord.Chord) and methods.
 *
 */
import { StaveNote as VFStaveNote } from 'vexflow';
import * as note from './note';
import * as chordTables from './chordTables';
import * as pitch from './pitch';
import type * as clef from './clef';
import type * as instrument from './instrument';
import type * as key from './key';
import { VexflowNoteOptions } from './note';
export { chordTables };
/**
 * @param {Array<string|note.Note|pitch.Pitch>} [notes] -
 *     an Array of strings
 *     or pitch.Pitch objects.
 * @property {number} length - the number of pitches in the Chord (readonly)
 * @property {Pitch[]} pitches - an Array of Pitch objects in the
 *     chord. (Consider the Array read only and pass in a new Array to change)
 * @property {Boolean} [isChord=true]
 * @property {Boolean} [isNote=false]
 * @property {Boolean} [isRest=false]
 */
export declare class Chord extends note.NotRest {
    static get className(): string;
    protected _notes: note.Note[];
    isChord: boolean;
    isNote: boolean;
    isRest: boolean;
    _overrides: any;
    _cache: any;
    protected _chordTablesAddress: any;
    protected _chordTablesAddressNeedsUpdating: boolean;
    constructor(notes?: string | string[] | note.Note | note.Note[] | pitch.Pitch | pitch.Pitch[]);
    stringInfo(): string;
    get length(): number;
    get pitches(): pitch.Pitch[];
    set pitches(tempPitches: (pitch.Pitch | string | note.Note)[]);
    get notes(): note.Note[];
    set notes(newNotes: note.Note[]);
    vexflowNote(options?: VexflowNoteOptions): VFStaveNote;
    get orderedPitchClasses(): number[];
    get chordTablesAddress(): any;
    get commonName(): string;
    get forteClass(): string;
    get forteClassNumber(): any;
    get forteClassTnI(): string;
    get(i: number): note.Note;
    [Symbol.iterator](): Generator<note.Note, void, unknown>;
    areZRelations(other: Chord): boolean;
    getZRelation(): Chord;
    get hasZRelation(): boolean;
    get intervalVector(): any;
    setStemDirectionFromClef(clef?: clef.Clef): this;
    /**
     * Same as setStemDirectionFromClef, but does not mutate the chord; just
     * returns the direction ('up' or 'down') that the stem would be set to.
     *
     * Because of a bug in Vexflow 4 -- chords with unisons are reported
     * as still unspecified stem direction. Eventually VF renderer will set
     * all unspecified to 'up' which works.  'down' with unisons does not work.
     */
    getStemDirectionFromClef(clef: clef.Clef): string;
    /**
     * Adds a note or Array of notes to the chord, sorting the note array
     *
     * runSort - Sort after running (default true)
     */
    add(n: string | string[] | note.Note | note.Note[] | pitch.Pitch | pitch.Pitch[], runSort?: boolean): this;
    sortPitches(): void;
    /**
     * Sorts notes by diatonicNoteNum, then by ps (so F## sorts below G-).
     * Returns a new Chord, or this Chord if `inPlace` is true.
     */
    sortDiatonicAscending({ inPlace }?: {
        inPlace?: boolean;
    }): this;
    /**
     * Removes any pitches that appear more than once (in any octave),
     * removing the higher ones, and returns a new Chord.
     *
     * returns A new Chord object with duplicate pitches removed.
     */
    removeDuplicatePitches(): Chord;
    /**
     * Calls `pitch.simplifyMultipleEnharmonics` on the pitches of the chord.
     *
     * Simplifies the enharmonics in the sense of making a more logical chord.
     * Note below that E# is added there because C# major is simpler than
     * C# F G#.
     *
     * If `keyContext` is provided the enharmonics are simplified based on the
     * supplied Key or KeySignature.
     *
     * @example
     * const c = new music21.chord.Chord('C# F G#');
     * c.simplifyEnharmonics(true);
     * c.pitches.map(p => p.name);
     * // ['C#', 'E#', 'G#']
     */
    simplifyEnharmonics(inPlace?: boolean, keyContext?: key.KeySignature): Chord;
    /**
     * Returns the root of the chord, or sets it as an override.
     *
     * If `newRoot` is given, sets the root to the pitch in the chord matching it
     * (by identity, then nameWithOctave, then name), or to `newRoot` itself
     * if none matches, as for an implied root.
     *
     * `find` has three states, so it has no default:
     * - omitted: returns the set root, else the cached one, else finds it.
     * - true: clears any set root and finds it again.
     * - false: returns the set root or undefined; never finds it.
     *
     * Throws if the chord has no pitches.
     *
     * @example
     * const cSus4 = new music21.chord.Chord('C4 F4 G4');
     * cSus4.root().nameWithOctave;  // an F9 chord in 2nd inversion
     * // 'F4'
     * cSus4.root('C4');
     * cSus4.root().nameWithOctave;
     * // 'C4'
     * cSus4.root(undefined, { find: true }).nameWithOctave;
     * // 'F4'
     */
    root(newRoot?: pitch.Pitch | note.Note | string, { find }?: {
        find?: boolean;
    }): pitch.Pitch | undefined;
    /**
     * Finds the root, usually the pitch with the most thirds stacked above it.
     * Use `.root()` instead, which caches the result.
     *
     * AI-assisted (Claude) port of music21p Chord._findRoot.
     */
    protected _findRoot(): pitch.Pitch;
    /**
     * Returns the number of semitones above the root that a given chordstep is.
     *
     * For instance, in a G dominant 7th chord (G, B, D, F), would
     * return 4 for chordStep=3, since the third of the chord (B) is four semitones above G.
     *
     * chordStep - the step to find, e.g., 1, 2, 3, etc.
     * [testRoot] - the pitch to temporarily consider the root.
     * returns Number of semitones above the root for this
     *     chord step or undefined if no pitch matches that chord step.
     */
    semitonesFromChordStep(chordStep: number, testRoot?: pitch.Pitch): number | undefined;
    /**
     * Gets the lowest note (based on .ps not name) in the chord.
     *
     * If `newBass` is given, sets the bass to the pitch in the chord matching it
     * (by identity, then nameWithOctave, then name).  If no pitch matches,
     * throws unless `allowAdd` is true, in which case the pitch is added.
     *
     * `find` has three states, so it has no default:
     * - omitted: returns the set bass, else the cached one, else finds it.
     * - true: clears any set bass and finds it again.
     * - false: returns the set bass or undefined; never finds it.
     *
     * return bass pitch or undefined
     *
     * @example
     * const c = new music21.chord.Chord('E##4 F-4 C5');
     * c.bass().nameWithOctave;
     * // 'F-4'
     * c.bass('E##4');
     * c.bass().nameWithOctave;
     * // 'E##4'
     * c.bass('G--4', { allowAdd: true });
     * c.bass().nameWithOctave;
     * // 'G--4'
     */
    bass(newBass?: pitch.Pitch | note.Note | string, { find, allowAdd }?: {
        find?: boolean;
        allowAdd?: boolean;
    }): pitch.Pitch | undefined;
    /**
     * Counts the number of non-duplicate pitch MIDI Numbers in the chord.
     *
     * Call after "closedPosition()" to get Forte style cardinality disregarding octave.
     */
    cardinality(): number;
    isMajorTriad(): boolean;
    isMinorTriad(): boolean;
    isDiminishedTriad(): boolean;
    isAugmentedTriad(): boolean;
    /**
     * True if the chord has exactly three pitch names, including a third
     * and a fifth above the root.  Only true if the triad is spelled correctly.
     */
    isTriad(): boolean;
    /**
     * True if the chord has exactly four pitch names, including a third,
     * fifth, and seventh above the root.
     */
    isSeventh(): boolean;
    isDominantSeventh(): boolean;
    isDiminishedSeventh(): boolean;
    isSeventhOfType(intervalArray: number[]): boolean;
    /**
     * canBeDominantV - Returns true if the chord is a Major Triad or a Dominant Seventh
     */
    canBeDominantV(): boolean;
    /**
     * Returns true if the chord is a major or minor triad
     */
    canBeTonic(): boolean;
    /**
     * Returns the inversion of the chord as a number (root-position = 0),
     * found from the generic interval from the bass up to the root:
     * up to 6 for the sixth inversion of a thirteenth chord.  Octaves do not matter.
     *
     * Returns -1 if the chord has no pitches or the interval is not a common inversion.
     *
     * If `testRoot` is given, it is used instead of `.root()`.
     *
     * To change the inversion, use `setInversion()`.
     *
     * @example
     * const dim7 = new music21.chord.Chord('B4 D5 F5 A-5 C6 E6 G6');
     * dim7.inversion();
     * // 0
     * dim7.inversion({ testRoot: new music21.pitch.Pitch('D5') });
     * // 6
     */
    inversion({ testRoot }?: {
        testRoot?: pitch.Pitch;
    }): number;
    protected _findInversion(rootPitch: pitch.Pitch, bassPitch: pitch.Pitch): number;
    /**
     * Puts the chord in `newInversion` by moving the lowest pitches up an
     * octave until that inversion is reached.  Returns a new Chord, or this
     * Chord if `inPlace` is true.
     *
     * If `transpose` is false, the pitches do not move; the number is
     * just stored and returned by later calls to `.inversion()`.  This is
     * useful for chords not spelled by common-practice function or with an
     * added note, such as C6 (C E G A) as a root-position jazz chord.
     *
     * If `newInversion` is undefined, removes a stored inversion, so
     * `.inversion()` again reads it from the pitches.
     *
     * @example
     * const g7 = new music21.chord.Chord('G4 B4 D5 F5');
     * g7.setInversion(1).stringInfo();
     * // 'B4 D5 F5 G5'
     * g7.stringInfo();
     * // 'G4 B4 D5 F5'
     *
     * const c6 = new music21.chord.Chord('C4 E4 G4 A4');
     * c6.inversion();
     * // 1
     * c6.setInversion(0, { transpose: false, inPlace: true });
     * c6.inversion();
     * // 0
     * c6.setInversion(undefined, { inPlace: true });
     * c6.inversion();
     * // 1
     */
    setInversion(newInversion: number | undefined, { transpose, inPlace }?: {
        transpose?: boolean;
        inPlace?: boolean;
    }): this;
    /**
     * Moves the bass (and perhaps other notes) up octaves in place until
     * the chord is in `newInversion`.  Throws if it never gets there.
     */
    protected _transposeToInversion(newInversion: number): void;
    playMidi(tempo?: number, nextElement?: any, { instrument, channel, playLegato, }?: {
        instrument?: instrument.Instrument;
        channel?: number;
        playLegato?: boolean;
    }): number;
    /**
     * Returns the Pitch object that is a Generic interval (2, 3, 4, etc., but not 9, 10, etc.) above
     * the `.root()`
     *
     * In case there is more than one note with that designation (e.g., `[A-C-C#-E].getChordStep(3)`)
     * the first one in `.pitches` is returned.
     */
    getChordStep(chordStep: number, testRoot?: pitch.Pitch): pitch.Pitch | undefined;
    get third(): pitch.Pitch | undefined;
    get fifth(): pitch.Pitch | undefined;
    get seventh(): pitch.Pitch | undefined;
}
export declare const chordDefinitions: {
    major: string[];
    minor: string[];
    diminished: string[];
    augmented: string[];
    'major-seventh': string[];
    'dominant-seventh': string[];
    'minor-seventh': string[];
    'diminished-seventh': string[];
    'half-diminished-seventh': string[];
};
//# sourceMappingURL=chord.d.ts.map