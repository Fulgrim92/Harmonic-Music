import { createEngine, enqueueEvents, renderBlock, setRoleMute, setQuality, setSamples, setSamplesEnabled, aliasSamples, warmUp } from './engine.js'

// Thin AudioWorklet shell around the pure engine. Bundled into a string and
// loaded from a Blob URL by main.js. Messages are handled outside process().

class QualiaProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this.engine = createEngine(sampleRate)
    warmUp(this.engine) // compile every render path before the first real block
    this.port.onmessage = (e) => {
      const msg = e.data
      if (msg.type === 'events') enqueueEvents(this.engine, msg.events, msg.count)
      else if (msg.type === 'mute') setRoleMute(this.engine, msg.role, msg.muted)
      else if (msg.type === 'quality') setQuality(this.engine, msg.quality)
      else if (msg.type === 'samples-alias') aliasSamples(this.engine, msg.patch, msg.from)
      else if (msg.type === 'samples-enabled') setSamplesEnabled(this.engine, msg.on)
      else if (msg.type === 'samples') {
        setSamples(this.engine, msg.patch, msg.data, msg.zones, msg.rate)
        this.port.postMessage({ type: 'samples-ready', patch: msg.patch })
      }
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
