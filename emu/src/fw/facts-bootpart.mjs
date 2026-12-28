// The part of the boot that the camera application starts itself (E120 alone; src/lab/camapp.mjs S-USTART5,
// docs/model-survey.md finding 216). The application reports how far its start has come to the boot's step function
// (E118 0x50176392, E120 0x5016bdb1, E122 0x5018653c, D), which keeps each report's bits in a word. The first report,
// 0xffffff, only leaves its bits there on E118 and E122. E120 loads its image in parts, by a loader of its own: there the
// function also waits for the part under way, asks for part 7, waits for it and starts the task USTART5:
//   mov 0xffffff,d2; cmp d2,d3; bne; mov (WORD),d0; and d2,d0; bne; mov imm,a0; call PRINT; call WAIT; mov 7,d0; call LOAD
// Returns {word, mask}, the run-time word and the report's bits, or null on an image without the form (X: E120's alone of
// the 19 has it, once); throws for two.
import { u32 } from '../util/bytes.mjs';
import { oneAt } from './facts-scan.mjs';

const _ = null, REPORT = [0xfc, 0xce, 0xff, 0xff, 0xff, 0x00, 0xab, 0xc9, _, 0xfc, 0xa4, _, _, _, _, 0xf2, 0x08, 0xc9, _,
  0xfc, 0xdc, _, _, _, _, 0xdd, _, _, _, _, 0x00, 0x04, 0xdd, _, _, _, _, 0xe0, 0x2c, 0x80, 0x07, 0xdd];
export function bootPart(img) {
  const at = oneAt(img, REPORT, 'bootPart', 'reports that start a part of the boot');
  return at === null ? null : { word: u32(img, at + 11), mask: u32(img, at + 2) };
}
