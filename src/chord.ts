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
import * as MIDI from 'midicube';

import { Music21Exception } from './exceptions21';
import * as interval from './interval';
import * as note from './note';
import * as chordTables from './chordTables';

// imports for typing
import * as pitch from './pitch';
import type { CloneMemo } from './prebase';
import type * as clef from './clef';
import type * as instrument from './instrument';
import type * as key from './key';
import {VexflowNoteOptions} from './note';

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
export class Chord extends note.NotRest {
    static get className() { return 'music21.chord.Chord'; }

    protected _notes: note.Note[] = [];
    isChord = true; // for speed
    isNote = false; // for speed
    isRest = false; // for speed
    _overrides: any = {};
    _cache: any = {};
    protected _chordTablesAddress: any = undefined;
    protected _chordTablesAddressNeedsUpdating: boolean = true; // only update when needed

    constructor(notes?: string|string[]|note.Note|note.Note[]|pitch.Pitch|pitch.Pitch[]) {
        super();
        // Shallow clone shares Notes but gets a new _notes array.
        this._cloneCallbacks._notes = (
            keyName: string,
            newObj: Chord,
            deep: boolean,
            memo: CloneMemo,
        ) => {
            newObj._notes = deep
                ? this._notes.map(n => n.clone(true, memo))
                : [...this._notes];
        };
        // _overrides (e.g. an overridden root) are shared on shallow clone, but the Array is not.
        this._cloneCallbacks._overrides = (
            keyName: string,
            newObj: Chord,
            deep: boolean,
            memo: CloneMemo,
        ) => {
            const copied: any = {};
            for (const k of Object.keys(this._overrides)) {
                const v = this._overrides[k];
                copied[k] = (deep && v?.isProtoM21Object) ? v.clone(true, memo) : v;
            }
            newObj._overrides = copied;
        };

        let arrayNotes: Array<string|note.Note|pitch.Pitch>;
        if (typeof notes === 'undefined') {
            arrayNotes = [];
        } else if (typeof notes === 'string') {
            arrayNotes = notes.split(/\s+/);
        } else if (!(notes instanceof Array)) {
            arrayNotes = [notes as (note.Note|pitch.Pitch)];
        } else {
            arrayNotes = notes;
        }

        for (const n of arrayNotes) {
            this.add(n, false);
        }
        if (arrayNotes.length > 0) {
            const n0 = arrayNotes[0];
            if (n0 instanceof note.Note) {
                if (n0.duration.quarterLength !== this.duration.quarterLength) {
                    this.duration = n0.duration;
                }
            }
        }
        this.sortPitches();
    }

    stringInfo(): string {
        const info = this.pitches.map(x => x.nameWithOctave);
        return info.join(' ');
    }

    get length(): number {
        return this._notes.length;
    }

    // Typescript restriction... preventing full allowing of set pitches()
    // to take string[] or Note[].
    // https://github.com/microsoft/TypeScript/issues/2521
    get pitches(): pitch.Pitch[] {
        const tempPitches = [];
        for (const n of this._notes) {
            tempPitches.push(n.pitch);
        }
        return tempPitches;
    }

    set pitches(tempPitches: (pitch.Pitch|string|note.Note)[]) {
        this._notes = [];
        for (let i = 0; i < tempPitches.length; i++) {
            let addNote: note.Note;
            if (typeof tempPitches[i] === 'string') {
                addNote = new note.Note(tempPitches[i] as string);
            } else if ((tempPitches[i] as pitch.Pitch).isClassOrSubclass('Pitch')) {
                addNote = new note.Note();
                addNote.pitch = tempPitches[i] as pitch.Pitch;
            } else if ((tempPitches[i] as note.Note).isClassOrSubclass('Note')) {
                addNote = tempPitches[i] as note.Note;
            } else {
                console.warn('bad pitch', tempPitches[i]);
                throw new Music21Exception(
                    'Cannot add pitch from ' + tempPitches[i]
                );
            }
            this._notes.push(addNote);
        }
        this._cache = {};
        this._overrides = {};
    }

    get notes(): note.Note[] {
        return [...this._notes];
    }

    set notes(newNotes: note.Note[]) {
        this._notes = [...newNotes];
        this._cache = {};
        this._overrides = {};
    }

    vexflowNote(options: VexflowNoteOptions = {}): VFStaveNote {
        this.sortPitches();
        return super.vexflowNote(options);
    }

    get orderedPitchClasses(): number[] {
        const pcGroup = [];
        for (const p of this.pitches) {
            if (pcGroup.includes(p.pitchClass)) {
                continue;
            }
            pcGroup.push(p.pitchClass);
        }
        pcGroup.sort((a, b) => a - b);
        return pcGroup;
    }

    get chordTablesAddress() {
        if (this._chordTablesAddressNeedsUpdating) {
            this._chordTablesAddress = chordTables.seekChordTablesAddress(this);
        }
        this._chordTablesAddressNeedsUpdating = false;
        return this._chordTablesAddress;
    }

    get commonName(): string {
        // TODO: many more exemptions from music21p
        const cta = this.chordTablesAddress;
        const ctn = chordTables.addressToCommonNames(cta);
        const forteClass = this.forteClass;
        const enharmonicTests = {
            '3-11A': () => this.isMinorTriad(),
            '3-11B': () => this.isMajorTriad(),
            '3-10': () => this.isDiminishedTriad(),
            '3-12': () => this.isAugmentedTriad(),
        };
        if (enharmonicTests[forteClass] !== undefined) {
            let out = ctn[0];
            const test = enharmonicTests[forteClass];
            if (!test()) {
                out = 'enharmonic equivalent to ' + out;
            }
            return out;
        }

        if (ctn === undefined) {
            return '';
        } else {
            return ctn[0];
        }
    }

    get forteClass() {
        return chordTables.addressToForteName(this.chordTablesAddress, 'tn');
    }

    get forteClassNumber() {
        return this.chordTablesAddress.forteClass;
    }

    get forteClassTnI() {
        return chordTables.addressToForteName(this.chordTablesAddress, 'tni');
    }

    get(i: number): note.Note {
        if (typeof i === 'number') {
            return this._notes[i];
        } else {
            return undefined; // TODO(msc): add other get methods.
        }
    }

    * [Symbol.iterator]() {
        for (let i = 0; i < this.length; i++) {
            yield this.get(i);
        }
    }


    areZRelations(other: Chord): boolean {
        const zRelationAddress = chordTables.addressToZAddress(this.chordTablesAddress);
        if (zRelationAddress === undefined) {
            return false;
        }
        for (const key of ['cardinality', 'forteClass', 'inversion']) {
            if (other.chordTablesAddress[key] !== zRelationAddress[key]) {
                return false;
            }
        }
        return true;
    }

    getZRelation(): Chord {
        if (!this.hasZRelation) {
            return undefined;
        }
        const chordTablesAddress = this.chordTablesAddress;
        const v = chordTables.addressToIntervalVector(chordTablesAddress);
        const addresses = chordTables.intervalVectorToAddress(v);
        let other;
        for (const thisAddress of addresses) {
            if (thisAddress.forteClass !== chordTablesAddress.forteClass) {
                other = thisAddress;
            }
        }
        // other should always be defined;
        const prime = chordTables.addressToTransposedNormalForm(other);
        return new Chord(prime);
    }

    get hasZRelation(): boolean {
        const post = chordTables.addressToZAddress(this.chordTablesAddress);
        if (post !== undefined) {
            return true;
        } else {
            return false;
        }
    }

    get intervalVector() {
        return chordTables.addressToIntervalVector(this.chordTablesAddress);
    }

    //    get intervalVectorString() {
    //
    //    }
    //
    //    static formatVectorString() {
    //        // needs pitch._convertPitchClassToStr
    //    }

    setStemDirectionFromClef(clef?: clef.Clef): this {
        if (clef !== undefined) {
            this.stemDirection = this.getStemDirectionFromClef(clef);
        }
        return this;
    }

    /**
     * Same as setStemDirectionFromClef, but does not mutate the chord; just
     * returns the direction ('up' or 'down') that the stem would be set to.
     *
     * Because of a bug in Vexflow 4 -- chords with unisons are reported
     * as still unspecified stem direction. Eventually VF renderer will set
     * all unspecified to 'up' which works.  'down' with unisons does not work.
     */
    getStemDirectionFromClef(clef: clef.Clef): string {
        const midLine = clef.lowestLine + 4;
        let maxDNNfromCenter = 0;
        const pA = this.pitches;
        const pitchSet = new Set(pA.map(p => p.diatonicNoteNum));
        if (pitchSet.size < pA.length) {
            // Bug in Vexflow 4 at least: -- chords with unisons
            // (esp. augmented unisons) or accidentals
            // and down stems do not render properly.
            // set their stems to 'unspecified' which Vexflow will currently
            // render as upstems.
            // (Similar code exists in makeNotation setStemDirectionForUnspecified)
            return 'unspecified';
        }

        for (let i = 0; i < pA.length; i++) {
            const DNNfromCenter = pA[i].diatonicNoteNum - midLine;
            // >= not > so that the highest pitch wins the tie and thus stem down.
            if (Math.abs(DNNfromCenter) >= Math.abs(maxDNNfromCenter)) {
                maxDNNfromCenter = DNNfromCenter;
            }
        }
        if (maxDNNfromCenter >= 0) {
            return 'down';
        } else {
            return 'up';
        }
    }

    /**
     * Adds a note or Array of notes to the chord, sorting the note array
     *
     * runSort - Sort after running (default true)
     */
    add(
        n: string|string[]|note.Note|note.Note[]|pitch.Pitch|pitch.Pitch[],
        runSort: boolean = true
    ): this {
        let notes: Array<string|note.Note|pitch.Pitch>;
        if (!(n instanceof Array)) {
            notes = [<string|note.Note|pitch.Pitch> n];
        } else {
            notes = n;
        }
        for (const noteObj_StrOrNote of notes) {
            // takes in either a note or a pitch
            let noteObj: note.Note;
            if (typeof noteObj_StrOrNote === 'string') {
                noteObj = new note.Note(noteObj_StrOrNote);
            } else if (noteObj_StrOrNote.isClassOrSubclass('Pitch')) {
                const pitchObj = noteObj_StrOrNote;
                const noteObj2 = new note.Note();
                noteObj2.pitch = pitchObj as pitch.Pitch;
                noteObj = noteObj2;
            } else {
                noteObj = noteObj_StrOrNote as note.Note;
            }
            this._notes.push(noteObj);
        }
        // inefficient because sorts after each add, but safe and #(p) is small
        if (runSort === true) {
            this.sortPitches();
        }
        this._cache = {};
        return this;
    }

    sortPitches(): void {
        this._notes.sort((a: note.Note, b: note.Note) => {
            let diff: number = a.pitch.diatonicNoteNum - b.pitch.diatonicNoteNum;
            if (diff === 0) {
                diff = a.pitch.ps - b.pitch.ps;
            }
            return diff;
        });
    }

    /**
     * Sorts notes by diatonicNoteNum, then by ps (so F## sorts below G-).
     * Returns a new Chord, or this Chord if `inPlace` is true.
     */
    sortDiatonicAscending({ inPlace=false }: { inPlace?: boolean } = {}): this {
        const returnObj = inPlace ? this : this.clone(true);
        returnObj.sortPitches();
        returnObj._cache = {};
        return returnObj;
    }

    // TODO: add remove

    /**
     * Removes any pitches that appear more than once (in any octave),
     * removing the higher ones, and returns a new Chord.
     *
     * returns A new Chord object with duplicate pitches removed.
     */
    removeDuplicatePitches(): Chord {
        const stepsFound = [];
        const nonDuplicatingPitches = [];
        const pitches = this.pitches;
        for (let i = 0; i < pitches.length; i++) {
            const p = pitches[i];
            if (stepsFound.indexOf(p.step) === -1) {
                stepsFound.push(p.step);
                nonDuplicatingPitches.push(p);
            }
        }
        const closedChord = new Chord(nonDuplicatingPitches);
        return closedChord;
    }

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
    simplifyEnharmonics(
        inPlace=false,
        keyContext?: key.KeySignature
    ): Chord {
        const returnObj = inPlace ? this : this.clone(true);
        const pitches = pitch.simplifyMultipleEnharmonics(
            returnObj.pitches, { keyContext }
        );
        for (let i = 0; i < pitches.length; i++) {
            returnObj._notes[i].pitch = pitches[i];
        }
        returnObj._cache = {};
        return returnObj;
    }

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
    root(
        newRoot?: pitch.Pitch|note.Note|string,
        { find }: { find?: boolean } = {}
    ): pitch.Pitch|undefined {
        if (newRoot) {
            let newRootPitch: pitch.Pitch;
            if (typeof newRoot === 'string') {
                newRootPitch = new pitch.Pitch(newRoot);
            } else if (newRoot instanceof note.Note) {
                newRootPitch = newRoot.pitch;
            } else {
                newRootPitch = newRoot;
            }
            const pitches = this.pitches;
            newRootPitch = pitches.find(p => p === newRootPitch)
                ?? pitches.find(p => p.nameWithOctave === newRootPitch.nameWithOctave)
                ?? pitches.find(p => p.name === newRootPitch.name)
                ?? newRootPitch;
            this._overrides.root = newRootPitch;
            this._cache.root = newRootPitch;
            this._cache.inversion = undefined;
        }

        if (find === true) {
            this._overrides.root = undefined;
            this._cache.inversion = undefined;
            this._cache.root = this._findRoot();
            return this._cache.root;
        }
        if (this._overrides.root !== undefined) {
            return this._overrides.root;
        }
        if (find === false) {
            return undefined;
        }
        if (this._cache.root === undefined) {
            this._cache.root = this._findRoot();
        }
        return this._cache.root;
    }

    /**
     * Finds the root, usually the pitch with the most thirds stacked above it.
     * Use `.root()` instead, which caches the result.
     *
     * AI-assisted (Claude) port of music21p Chord._findRoot.
     */
    protected _findRoot(): pitch.Pitch {
        // score for how likely a pitch is to be a root, given whether it has
        // a 3rd, 5th, 7th, 9th, 11th, and 13th above it.
        const rootnessFunction = (rootThirdList: boolean[]): number => {
            let score = 0;
            rootThirdList.forEach((val, rootIndex) => {
                if (val) {
                    score += 1 / (rootIndex + 6);
                }
            });
            return score;
        };

        const nonDuplicatingPitches = this.removeDuplicatePitches().pitches;
        const lenPitches = nonDuplicatingPitches.length;
        if (!lenPitches) {
            throw new Music21Exception(`no pitches in chord ${this.stringInfo()}`);
        }
        if (lenPitches === 1) {
            return this.pitches[0];
        } else if (lenPitches === 7) {  // 13th chord
            return this.bass();
        }

        // FIND ROOT FAST -- if one pitch has perfectly stacked thirds
        // above it, like E C G (but not C E B-), return it.
        const stepNumsToPitches = new Map<number, pitch.Pitch>();
        for (const p of nonDuplicatingPitches) {
            stepNumsToPitches.set(pitch.nameToSteps[p.step], p);
        }
        const stepNums = [...stepNumsToPitches.keys()].sort((a, b) => a - b);
        for (let startIndex = 0; startIndex < lenPitches; startIndex++) {
            let allAreThirds = true;
            let lastStepNum = stepNums[startIndex];
            for (let endIndex = startIndex + 1; endIndex < startIndex + lenPitches; endIndex++) {
                const endStepNum = stepNums[endIndex % lenPitches];
                if (![2, -5].includes(endStepNum - lastStepNum)) {
                    allAreThirds = false;
                    break;
                }
                lastStepNum = endStepNum;
            }
            if (allAreThirds) {
                return stepNumsToPitches.get(stepNums[startIndex]);
            }
        }

        // FIND ROOT SLOW -- return the highest scoring pitch
        const orderedChordSteps = [3, 5, 7, 2, 4, 6];
        const rootnessScores = nonDuplicatingPitches.map(p => {
            const thisStepNum = pitch.nameToSteps[p.step];
            return rootnessFunction(orderedChordSteps.map(
                chordStepTest => stepNumsToPitches.has((thisStepNum + chordStepTest - 1) % 7)
            ));
        });
        return nonDuplicatingPitches[rootnessScores.indexOf(Math.max(...rootnessScores))];
    }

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
    semitonesFromChordStep(chordStep: number, testRoot?: pitch.Pitch): number|undefined {
        if (testRoot === undefined) {
            testRoot = this.root();
        }
        const tempChordStep = this.getChordStep(chordStep, testRoot);
        if (tempChordStep === undefined) {
            return undefined;
        } else {
            let semitones = (tempChordStep.ps - testRoot.ps) % 12;
            if (semitones < 0) {
                semitones += 12;
            }
            return semitones;
        }
    }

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
    bass(
        newBass?: pitch.Pitch|note.Note|string,
        { find, allowAdd=false }: { find?: boolean, allowAdd?: boolean } = {}
    ): pitch.Pitch|undefined {
        if (newBass) {
            let newBassPitch: pitch.Pitch;
            if (typeof newBass === 'string') {
                newBassPitch = new pitch.Pitch(newBass);
            } else if (newBass instanceof note.Note) {
                newBassPitch = newBass.pitch;
            } else {
                newBassPitch = newBass;
            }
            const pitches = this.pitches;
            const found = pitches.find(p => p === newBassPitch)
                ?? pitches.find(p => p.nameWithOctave === newBassPitch.nameWithOctave)
                ?? pitches.find(p => p.name === newBassPitch.name);
            if (found !== undefined) {
                newBassPitch = found;
            } else if (allowAdd) {
                this.add(newBassPitch);
            } else {
                throw new Music21Exception(
                    `Pitch ${newBassPitch.nameWithOctave} not found in chord`
                );
            }
            this._overrides.bass = newBassPitch;
            this._cache.bass = newBassPitch;
            this._cache.inversion = undefined;
        }

        if (this._overrides.bass !== undefined && find !== true) {
            return this._overrides.bass;
        }
        if (find === false) {
            return undefined;
        }
        if (find === true) {
            this._overrides.bass = undefined;
            this._cache.bass = undefined;
        }

        if (this._cache.bass !== undefined) {
            return this._cache.bass;
        }

        let lowest: pitch.Pitch;
        const pitches = this.pitches;
        for (let i = 0; i < pitches.length; i++) {
            const p = pitches[i];
            if (lowest === undefined) {
                lowest = p;
            } else { // noinspection JSUnusedAssignment
                if (p.ps < lowest.ps) {
                    lowest = p;
                }
            }
        }
        return lowest;
    }

    /**
     * Counts the number of non-duplicate pitch MIDI Numbers in the chord.
     *
     * Call after "closedPosition()" to get Forte style cardinality disregarding octave.
     */
    cardinality(): number {
        const uniqueChord = this.removeDuplicatePitches();
        return uniqueChord.pitches.length;
    }

    isMajorTriad(): boolean {
        if (this.cardinality() !== 3) {
            return false;
        }
        const thirdST = this.semitonesFromChordStep(3);
        const fifthST = this.semitonesFromChordStep(5);
        if (thirdST === 4 && fifthST === 7) {
            return true;
        } else {
            return false;
        }
    }

    isMinorTriad(): boolean {
        if (this.cardinality() !== 3) {
            return false;
        }
        const thirdST = this.semitonesFromChordStep(3);
        const fifthST = this.semitonesFromChordStep(5);
        if (thirdST === 3 && fifthST === 7) {
            return true;
        } else {
            return false;
        }
    }

    isDiminishedTriad(): boolean {
        if (this.cardinality() !== 3) {
            return false;
        }
        const thirdST = this.semitonesFromChordStep(3);
        const fifthST = this.semitonesFromChordStep(5);
        if (thirdST === 3 && fifthST === 6) {
            return true;
        } else {
            return false;
        }
    }

    isAugmentedTriad(): boolean {
        if (this.cardinality() !== 3) {
            return false;
        }
        const thirdST = this.semitonesFromChordStep(3);
        const fifthST = this.semitonesFromChordStep(5);
        if (thirdST === 4 && fifthST === 8) {
            return true;
        } else {
            return false;
        }
    }


    /**
     * True if the chord has exactly three pitch names, including a third
     * and a fifth above the root.  Only true if the triad is spelled correctly.
     */
    isTriad(): boolean {
        const uniquePitchNames = new Set(this.pitches.map(p => p.name));
        return uniquePitchNames.size === 3
            && this.third !== undefined
            && this.fifth !== undefined;
    }

    /**
     * True if the chord has exactly four pitch names, including a third,
     * fifth, and seventh above the root.
     */
    isSeventh(): boolean {
        const uniquePitchNames = new Set(this.pitches.map(p => p.name));
        return uniquePitchNames.size === 4
            && this.third !== undefined
            && this.fifth !== undefined
            && this.seventh !== undefined;
    }

    isDominantSeventh(): boolean {
        return this.isSeventhOfType([0, 4, 7, 10]);
    }

    isDiminishedSeventh(): boolean {
        return this.isSeventhOfType([0, 3, 6, 9]);
    }

    isSeventhOfType(intervalArray: number[]): boolean {
        const third = this.third;
        const fifth = this.fifth;
        const seventh = this.seventh;

        if (
            third === undefined
            || fifth === undefined
            || seventh === undefined
        ) {
            return false;
        }

        const root = this.root();

        for (const thisPitch of this.pitches) {
            const thisInterval = new interval.Interval(root, thisPitch);
            if (!intervalArray.includes(thisInterval.chromatic.mod12)) {
                return false;
            }
            // // check if it doesn't have any other pitches, such as C E F- G Bb != Dominant Seventh
            // if (!ignoreSpelling && !chordalNames.includes(thisPitch.name)) {
            //      return false;
            // }
        }
        return true;


    }


    /**
     * canBeDominantV - Returns true if the chord is a Major Triad or a Dominant Seventh
     */
    canBeDominantV(): boolean {
        if (this.isMajorTriad() || this.isDominantSeventh()) {
            return true;
        } else {
            return false;
        }
    }

    /**
     * Returns true if the chord is a major or minor triad
     */
    canBeTonic(): boolean {
        if (this.isMajorTriad() || this.isMinorTriad()) {
            return true;
        } else {
            return false;
        }
    }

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
    inversion({ testRoot }: { testRoot?: pitch.Pitch } = {}): number {
        if (!this.length) {
            return -1;
        }
        if (this._overrides.inversion !== undefined && testRoot === undefined) {
            return this._overrides.inversion;
        }
        const rootPitch = testRoot ?? this.root();
        const bassPitch = this.bass();
        if (rootPitch === undefined || bassPitch === undefined) {
            return -1;
        }
        return this._findInversion(rootPitch, bassPitch);
    }

    protected _findInversion(rootPitch: pitch.Pitch, bassPitch: pitch.Pitch): number {
        // do all interval calculations with bass one octave below root
        const tempBassPitch = bassPitch.clone();
        tempBassPitch.octave = 1;
        const tempRootPitch = rootPitch.clone();
        tempRootPitch.octave = 2;
        const bassToRoot = interval.notesToGeneric(tempBassPitch, tempRootPitch).simpleDirected;
        // triads (1, 6, 4), sevenths (2), ninths (7), elevenths (5), thirteenths (3)
        return [1, 6, 4, 2, 7, 5, 3].indexOf(bassToRoot);
    }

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
    setInversion(
        newInversion: number|undefined,
        { transpose=true, inPlace=false }: { transpose?: boolean, inPlace?: boolean } = {}
    ): this {
        if (newInversion !== undefined && !Number.isInteger(newInversion)) {
            throw new Music21Exception(`Inversion must be an integer, got: ${newInversion}`);
        }
        const returnObj = inPlace ? this : this.clone(true);
        if (!inPlace) {
            returnObj.derivation.method = 'setInversion';
        }
        if (newInversion === undefined) {
            returnObj._overrides.inversion = undefined;
        } else if (!transpose) {
            returnObj._overrides.inversion = newInversion;
        } else {
            returnObj._transposeToInversion(newInversion);
        }
        return returnObj;
    }

    /**
     * Moves the bass (and perhaps other notes) up octaves in place until
     * the chord is in `newInversion`.  Throws if it never gets there.
     */
    protected _transposeToInversion(newInversion: number): void {
        if (!this.length) {
            throw new Music21Exception('Cannot invert a chord without pitches');
        }
        let runsBeforeCrashing = this.length + 2;
        this._overrides.inversion = undefined;
        // bass might have been overridden for a different octave
        this._overrides.bass = undefined;
        this._cache = {};
        while (this.inversion() !== newInversion && runsBeforeCrashing > 0) {
            const maxPs = Math.max(...this.pitches.map(p => p.ps));
            const tempBassPitch = this.bass();
            while (tempBassPitch.ps < maxPs) {
                tempBassPitch.octave += 1;
            }
            this._cache = {};
            runsBeforeCrashing -= 1;
        }
        if (runsBeforeCrashing === 0) {
            throw new Music21Exception('Could not invert chord: inversion may not exist');
        }
        this.sortPitches();
    }

    override playMidi(
        tempo: number = 120,
        nextElement = undefined,
        {
            instrument=undefined,
            channel=undefined,
            playLegato=false,
        }: {
            instrument?: instrument.Instrument,
            channel?: number,
            playLegato?: boolean,
        }={}
    ) {
        const milliseconds = super.playMidi(tempo, nextElement, { instrument, channel, playLegato });
        if (channel === undefined) {
            channel = this.activeChannel();
        }
        let midNum: number;
        const volume = this.midiVolume;
        // TODO: Tied Chords.
        for (let j = 0; j < this._notes.length; j++) {
            midNum = this._notes[j].pitch.midi;
            try {
                MIDI.noteOn(channel, midNum, volume, 0);
                MIDI.noteOff(channel, midNum, milliseconds / 1000);
            } catch (e) {
                // do nothing -- might not have an output channel because of audio not connected
            }
        }
        return milliseconds;
    }

    /**
     * Returns the Pitch object that is a Generic interval (2, 3, 4, etc., but not 9, 10, etc.) above
     * the `.root()`
     *
     * In case there is more than one note with that designation (e.g., `[A-C-C#-E].getChordStep(3)`)
     * the first one in `.pitches` is returned.
     */
    getChordStep(chordStep: number, testRoot?: pitch.Pitch): pitch.Pitch|undefined {
        if (testRoot === undefined) {
            testRoot = this.root();
        }
        if (chordStep >= 8) {
            chordStep %= 7;
        }
        const thisPitches = this.pitches;
        const testRootDNN = testRoot.diatonicNoteNum;
        for (let i = 0; i < thisPitches.length; i++) {
            const thisPitch = thisPitches[i];
            let thisInterval
                = (thisPitch.diatonicNoteNum - testRootDNN + 1) % 7; // fast kludge
            if (thisInterval <= 0) {
                thisInterval += 7;
            }
            if (thisInterval === chordStep) {
                return thisPitch;
            }
        }
        return undefined;
    }

    get third(): pitch.Pitch|undefined {
        return this.getChordStep(3);
    }

    get fifth(): pitch.Pitch|undefined {
        return this.getChordStep(5);
    }

    get seventh(): pitch.Pitch|undefined {
        return this.getChordStep(7);
    }
}

export const chordDefinitions = {
    major: ['M3', 'm3'],
    minor: ['m3', 'M3'],
    diminished: ['m3', 'm3'],
    augmented: ['M3', 'M3'],
    'major-seventh': ['M3', 'm3', 'M3'],
    'dominant-seventh': ['M3', 'm3', 'm3'],
    'minor-seventh': ['m3', 'M3', 'm3'],
    'diminished-seventh': ['m3', 'm3', 'm3'],
    'half-diminished-seventh': ['m3', 'm3', 'M3'],
};
