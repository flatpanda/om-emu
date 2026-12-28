// The probe on the image library's requests (docs/hle-gaps/4.3.md 4.3.121; bin/session.mjs --image-requests, off by
// default): an observer at the library's dispatch reads the head of each request as its handler is called, writes
// nothing and answers nothing (take.mjs iseq_watch, whose observer sits at the same place, calls it: lab.image_watch).
// The newest head's text goes to the machine too, so that a device of the library's that refuses a run names the
// request it belongs to (src/dev/imgreq.mjs asked). A request issued again is a call of the handler of its own.
import { imageKinds } from '../fw/facts-imglib.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { requestHead, headText } from '../dev/imgreq.mjs';
import { MODEL, ON_LAB_MODEL } from '../fw/model.mjs';
import { disasm } from './hle.mjs';
import { ValueError } from './errors.mjs';

const KEPT = 256;
// The body's kinds; throws ValueError where the image has no dispatch of this form, as E118's, E120's and E122's have none:
// an empty list there would read as if the firmware had asked for nothing
export function probeKinds(image) {
  const K = ruleOf(image, 'imageKinds', () => imageKinds(image));
  if (!K) throw new ValueError(`--image-requests: ${MODEL}'s image library has no dispatch of the form the probe reads, so its requests cannot be listed (docs/hle-gaps/4.3.md 4.3.121)`);
  return K;
}
// log: where the heads go, {at: the request's address, from: the caller, task, lab_ns, ...requestHead's}; dropped: how
// many of the oldest it lost. Returns the body's kinds (probeKinds)
export function watchRequests(lab, log) {
  const K = probeKinds(lab.image);
  lab.image_watch = (l, r) => {
    const at = r.a0 >>> 0, head = requestHead((a, n) => l.sim.read(a, n), at, K.names, ON_LAB_MODEL);
    l.sim.m.image_request = headText(head);
    log.push({ at, from: disasm(r.mdr >>> 0), lab_ns: l.lab_time(), ...head });
    if (log.length > KEPT) { log.shift(); log.dropped = (log.dropped ?? 0) + 1; }
  };
  lab.observe(K.dispatch, lab.image_watch, 'obs-image-request');
  return K;
}
