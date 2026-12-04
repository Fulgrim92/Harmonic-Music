// Identifiers shared by the score format, the arranger and the DSP engine.
// Order matters: the index is the numeric id carried in compiled events.

export const PATCHES = ['glass_piano', 'harp', 'warm_pad', 'felt_bass']
export const ROLES = ['lead', 'counter', 'pad', 'arp', 'bass', 'accent']

export const PATCH_GLASS_PIANO = 0
export const PATCH_HARP = 1
export const PATCH_WARM_PAD = 2
export const PATCH_FELT_BASS = 3

// Compiled event layout, used everywhere after compilation:
// [start, duration, midiPitch, velocity, patchId, roleId]
export const EVENT_STRIDE = 6
