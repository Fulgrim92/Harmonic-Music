import { createEngine, enqueueEvents, renderBlock } from './engine.js'

// Thin AudioWorklet shell around the pure engine. Bundled into a string and
// loaded from a Blob URL by main.js.

class QualiaProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this.engine = createEngine(sampleRate)
    this.port.onmessage = (e) => {
      const msg = e.data
      if (msg.type === 'events') enqueueEvents(this.engine, msg.events, msg.count)
      else if (msg.type === 'stats') this.port.postMessage({ type: 'stats', stats: this.engine.stats })
    }
  }

  process(_inputs, outputs) {
    const out = outputs[0]
    if (out.length === 0) return true
    renderBlock(this.engine, currentFrame, out[0], out.length > 1 ? out[1] : null, out[0].length)
    return true
  }
}

registerProcessor('qualia', QualiaProcessor)
