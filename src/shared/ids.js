// Identifiers shared by the score format, the orchestrator, MIDI and the DSP
// engine. Order matters: the index is the numeric id carried in compiled events.
// Append only, so saved scores keep their meaning.

export const PATCHES = [
  'glass_piano', 'harp', 'warm_pad', 'felt_bass',
  'violins', 'violas', 'cellos', 'contrabasses', 'strings_pizz',
  'flute', 'oboe', 'clarinet',
  'horn', 'trumpet', 'trombone',
  'choir_aah', 'choir_ooh',
  'timpani', 'celesta', 'glockenspiel', 'cymbal', 'bass_drum',
  // Brass band (appended in 1.4)
  'cornet', 'flugelhorn', 'euphonium', 'tuba',
  // Drum kit for the Pulse cards (appended for the Infinite Score; synthesized)
  'kick', 'snare', 'hat', 'hat_open', 'ride',
  // Combo and machine (Band cards; synthesized)
  'epiano', 'vibes', 'upright', 'saw_lead', 'synth_pad', 'synth_pluck', 'sub_bass',
  // Smithed turning points, one pair per band (docs/design-cards/sound-smith.md)
  'strike_light', 'strike_wood', 'strike_arc', 'gather_light', 'gather_wood', 'gather_arc',
]
export const ROLES = ['lead', 'counter', 'pad', 'arp', 'bass', 'accent', 'inner', 'perc']
export const ARTICULATIONS = ['sustain', 'legato', 'marcato', 'staccato', 'pizzicato', 'tremolo']

// A note's articulation field may also carry a seat (1 left, 2 middle, 3 right)
// in its higher bits: the note then sounds from there, further away. 0 = the
// instrument's own seat. Used by the gates' leaks and the echo of a ridden path.
export const SEAT_SHIFT = 3

export const PATCH_GLASS_PIANO = 0
export const PATCH_HARP = 1
export const PATCH_WARM_PAD = 2
export const PATCH_FELT_BASS = 3

// Control "patches" carried in the same event stream.
export const CONTROL_EXPRESSION = 250 // ramp a role's expression to `pitch` field (0..1) over `duration`
export const CONTROL_SPACE = 251 // set the hall size to `pitch` field (0..1)
export const CONTROL_PLAYER = 252 // live player dynamics, `pitch` field 0..1 (0.5 = neutral)
export const CONTROL_PRESENCE = 253 // ramp a role's player-owned presence to `pitch` field (0..1.3, 1 = as scored) over `duration`

// Compiled event layout, used everywhere after compilation:
// [start, duration, midiPitch | value, velocity, patchId | control, roleId, articulationId]
export const EVENT_STRIDE = 7

// Recorded-sample zone layout (engine, loaders and pack tool):
// [root, lo, hi, velLo, velHi, start, length, loopStart, loopEnd, gain, articulation]
// start/length/loop in frames; loop relative to start; -1 = one-shot.
export const ZONE_STRIDE = 11

// Smithed sounds (src/audio/smith-recipes.js): the MIDI note they are written
// in, and how long a gather lasts there, in seconds, until the downbeat.
export const SMITH_ROOT = 50
export const SMITH_GATHER = 0.75

// Pause and resume (main thread): the output gain falls with this time constant
// (seconds) for PAUSE_FADE_MS before the context is suspended, and rises the
// same way after it resumes. Tested in tests/pause.test.mjs.
export const PAUSE_FADE_TAU = 0.01
export const PAUSE_FADE_MS = 50
