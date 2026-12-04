// Musical time. Integer ticks at a fixed PPQ; tempo is fixed within a phrase
// (design doc §6). The audio sample frame is the master clock.

export const PPQ = 480
export const TICKS_PER_BAR = PPQ * 4 // 4/4 only until Milestone A extends meters

export function framesPerTick(bpm, sampleRate) {
  return (sampleRate * 60) / (bpm * PPQ)
}
