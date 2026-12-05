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
]
export const ROLES = ['lead', 'counter', 'pad', 'arp', 'bass', 'accent', 'inner', 'perc']
export const ARTICULATIONS = ['sustain', 'legato', 'marcato', 'staccato', 'pizzicato', 'tremolo']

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
