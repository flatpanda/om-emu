// The lab thread's messages to the main thread (host/labworker.mjs's Player env, and test/memlab.mjs's, so the memory
// bound of test/test_memprobe.mjs runs this code): each document as JSON text, the frame's composite and the HDMI
// output's picture each transferred (it is an array of its own; the main thread then holds it and nothing here
// can), the sound's events by structured clone (their samples copied). post(message, transferList). Node-only
// (host/).
export function labPosts(post) {
  return {
    onStatus: (doc) => post({ type: 'status', seq: doc.seq, text: JSON.stringify(doc) }),
    onFrame: (w, h, raw, meta) => post({ type: 'frame', ...meta, w, h, raw }, [raw.buffer]),
    onHdmiFrame: (w, h, raw, meta) => { const b = raw.slice(); post({ type: 'hdmiframe', w, h, raw: b, meta }, [b.buffer]); },
    onAudio: (events) => post({ type: 'audio', events }),
    onResult: (seq, res) => post({ type: 'result', seq, text: JSON.stringify(res) }),
    onStop: () => post({ type: 'stop' }),
    onLogEntry: (e) => post({ type: 'log', idx: e.idx, text: JSON.stringify(e) }),
    onLogUpdate: (e) => post({ type: 'logfix', idx: e.idx, text: JSON.stringify(e) }),
    onLogTrim: (n) => post({ type: 'logtrim', n }),
  };
}
