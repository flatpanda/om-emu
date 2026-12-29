// S-SCPUDEV: the sub-CPU at the far end of the MN's link (docs/om1-scpu-spec.md section 3, the evidence; section 8
// step 2), a high-level model of its side of the transport: its two output lines, its SPI slave, its command manager
// and the handlers of the commands the lab's sessions send. The MN side (PER_SIO's channel and the three GIO pins) is
// src/lab/scpulink.mjs and src/dev/linkpins.mjs; this module needs neither and runs without firmware (the tests).
//
// The seam (what the sub-CPU's own firmware on the Cortex-M4 and STM32L4 machine, src/lab/scpum4.mjs, puts in this
// model's place with OM_EMU_SCPU=native):
//   connect({ready(level), message(level)}, {request, reset})
//                                            the sub-CPU's two outputs: PC3, MN pin 102 (ready), and PC2, the line
//                                            the MN reads as port 3 of its SCPU window (message); and the MN's two
//                                            lines' levels when the link is made
//   pin(name, level)                         the MN's outputs: 'request' (MN pin 103, the sub-CPU's PB12) and
//                                            'reset' (MN pin 107, its reset)
//   exchange(bytes, hz) -> bytes             one SPI transfer the MN clocks as master at hz (its configured clock;
//                                            this model takes it at once): the bytes the sub-CPU shifts out, as many
//                                            as it shifted in
//   step() -> boolean                        the sub-CPU moves on to its next action seen on the link (one level
//                                            change, or the handling of one event); false when it has none
// A-SCPUDEV-1 (I): the sub-CPU acts only when the link steps it, which the lab does at the MN's idle points
// (src/lab/scpulink.mjs), one action per step, in zero lab time: the sub-CPU answers within microseconds while the MN
// arms each wait on pin 102 before it blocks (D), so the order of the actions, not their timing, is what the MN sees.
//
// The transport (D unless tagged; the sub-CPU's code is at its own addresses, 0x08xxxxxx):
//   - the command manager 0x8004ea8: idle; request (PB12 falls) arms a 10-byte receive into the 20-byte context
//     0x20007f38 and drops PC3 (0x8012bc9); the frame received is checked by the power-on gate (0x8012d72) and run
//     by its class (0x8012fa0: 0x8f poll, other bit-7 reads, 0x0f a long write's header, other writes): a write's
//     handler runs, PC3 rises (0x8012f74); a read's reply is built, PC3 rises, the transmit is armed and PC3 drops
//     (0x8012e84), and when the MN has clocked it out PC3 rises (0x8012fbd); the MN's release of PB12 ends the
//     transaction (0x801305d). A reply is [length, command, data] with length = data + 2, at least 4, zeros after
//     the data (0x8018af8..0x8018b20); a reply of 254 data bytes or more goes out as a long read, a header chunk
//     [0xff, command, 253 data bytes] and then raw chunks of up to 255 bytes, the last padded to 4 (0x8012ed4,
//     0x8012fbd; the padding's bytes are zeros, I: the reply buffer is cleared, 0x8018b24, and the handlers' data
//     lie in it). A long write's header [7, 0x0f, u32 size, command] is followed by raw chunks of up to 255 bytes,
//     PC3 rising and dropping between them, and the handler runs on the whole (0x8012f1a, 0x8013181).
//   - the gate: before the release of a 0x85 {2} transaction (0x801305d sets the flag) only 0x85 and 0x02 are
//     taken; 0x85 with mode 1 always, mode 2 only once; anything else, the poll included, stops the sub-CPU in a
//     loop (0x8012e04): here the session stops, naming the frame.
//   - a frame longer than 10 bytes is cut by the transfer: its bytes past the tenth are the context's, 0 (the comm
//     init clears the 20 bytes, 0x8012ac4; the receive writes 10, 0x8012bd6; I: no other store to +10..+19 was found).
//     The MN's 0x01 is such a frame: its status's high byte reaches the sub-CPU as 0.
//   - the bytes the sub-CPU shifts out while it receives are 0 (I: the MN ignores them, D).
//   - reset: PC3 low while held (I: the pins are inputs then; the MN's start waits for a high level after its pulse,
//     D); released, the sub-CPU boots and is idle with PC3 high (I: where its code first raises PC3 is not found) and
//     the gate closed (its flag is RAM, 0x20008390); its RTC and backup registers keep their contents (I: the backup
//     domain, which a reset of the core leaves alone).
// The inbound direction (docs/om1-scpu-spec.md 3.4, D unless tagged): a task of the sub-CPU hands the command manager
// a message for the MN (0x80133dc: a 28-byte request {+0 command, +4 length, +8 data, +20 completion, +24 argument},
// the MN's own request layout, as event 9 of the manager's queue). The manager's loop takes it before its table
// (0x8012912..0x8012944): while the power-off flag is set (context +22) the message is dropped and its completion
// called; in any state but idle it joins the waiting queue (context +40) and PC2 drops; idle (0x8012c0b) with PB12 high
// it becomes the current message (context +116) and PC2 drops (state 1, a message waiting), with PB12 low it joins the
// queue. The MN's poll [2, 0x8f] is answered with the current message's frame [length, command, data], padded to 4,
// or [4, 0, 0, 0] without one, PC2 rising first (0x8012e84, 0x8012e1a); at the poll's release its completion runs
// and the message is gone (0x8018c54, 0x801315c). Every release then drops PC2 again for a current message or the
// queue's next one (state 1), else the manager is idle (0x8013122..0x8013156; the idle release 0x8012bef the same).
// post(command, data) hands the model such a message; port(name, level) moves an input of the port scan (below).
// The handlers (the sub-CPU's, docs/om1-scpu-spec.md 3.3; ScpuMemory below): 0x85 system control (a read, 3 bytes: the
// mode, for mode 1 its second byte and else the context's command byte, then 1: 0x8016217 reads its second byte
// through the caller's r4, the context, D; for mode 1 the handler also keeps that byte for the system-control task;
// at the release, 0x801305c..0x8013112: modes 1..5 drop every waiting message with its completion, then mode 1 sets
// the power-off flag and closes the gate, 2 clears the flag and opens the gate, 3 sets the flag and closes the gate,
// 4 sets the flag, 5 clears it, and each posts the system-control task its message, 6, 5, 9, 7 and 5; mode 6 does
// nothing), 0x01 / 0x81 the date, 0x06 / 0x86 a backup register, 0x88 the port scan, 0x82 a GIO port's level
// (0x800cfef -> 0x800cdc4: one byte, the pin's; the model's levels are the port scan's inputs, ports 45 PC13 and 37
// PC5, and another port is refused) and the power manager's 0x12 {5}, which the sub-CPU answers with its own message
// 0x12 {5} (below, PWR_SYNC; the MN's power manager waits for it, docs/hle-gaps/4.7.md 4.7.4) and its 0x14, the notice of
// its power sources (below, PWR_SOURCES), and the battery check's 0x11, which it answers with its message 0x11 (below,
// BAT_INFO). The words a body uses are its fact scpu.words, [index, byte], and a request for another is refused (on
// E143 one other is used, index 4, by the debug command that switches the sub-CPU's command trace, D:
// docs/hle-gaps/4.7.md 4.7.1); a body's fact scpu.quiet lists writes taken without an effect (E134's 0x21: what it
// means is ?). Every other command stops the session naming it and its handler: the MN's sessions send none, and an
// answer the sub-CPU makes from its hardware (0x82 of another port, 0x80, ...) is not known.
// The power states (the system-control task, sys_ctrl_task.c: its table 0x8008804, 6 states x 14 events, the state
// names it prints at 0x16d40..0x16db0, D): 0 steady (after a reset), 1 steady_wait, 2 bkground, 3 pwr_save,
// 4 hibernation, 5 standby. The messages 0x85 posts move it so (D): from steady, 5 (modes 2, 5) stays steady; 6 (mode
// 1) goes to bkground when PC13 reads low (0x80166d0), else to pwr_save when mode 1's second byte was 1, else to
// standby (0x80163a3); 9 (mode 3) to pwr_save (0x801648d); 7 (mode 4) to hibernation (0x80163ed). From steady_wait and
// bkground, 5 goes to steady; every other pair of the messages 0x85 posts (the task takes others too,
// docs/om1-scpu-spec.md 3.4) is the task's illegal message (0x8016373: logged, the state kept). Leaving steady, the
// task stops the link: PC3 drops (below, sysctrl).
// The sleep's wake (docs/hle-gaps/4.7.md 4.7.62, D and X on both images): entering hibernation the task arms the
// edges of PA0 (the MN's pin 100), PC13 and, not on E147, PC5 (0x801665a(1)) and wakes at once when PA0 is high
// (event 11) or PC13 low (event 12). An edge wakes it (events 11, 12 and 13, 0x8016535, 0x8016539, 0x801653d): the
// state steady_wait, the power-off flag cleared and the command manager started again (0x801675c -> 0x8013572), PC3
// high; for PC13 and PC5 PC2 then goes low for one tick (0x80161c2), which tells the sleeping MN by its port. The
// MN's 0x85 {5} then takes it to steady, where the port scan, off since the hibernation, reports a change of PC13.
// Its other messages (the sub-CPU's own hibernation and charge events) are not modelled, and nor is the wake from a
// power-off: with the flag set the manager ignores PB12's request (0x8012922), so a request then stops the session,
// and so does a rise of PA0.
// The port scan (per_port_scan.c, D): its task samples GIO ports 45 and 37, PC13 and PC5 (the table 0x80128e0), with
// a debounce of 3 samples (0x8012828, thresholds set at 0x80127da) into a result byte, bit 0 PC13 and bit 1 PC5
// (0x8012866..0x801289a). The 0x88 handler (0x80126d7) answers {result, busy}, the result only while the scan is not
// busy, and then enables the scan's report (its flag, set by 0x801289e). A change of the result goes to the power
// manager (0x80126a2 -> message 10, the levels inverted), whose handler (0x801a436) posts the MN the message 0x08
// {PC13's level} when PC13's level changed, through the port scan's sender (0x801271c), which sends only while the
// report is enabled. The MN takes bit 0 of the reply and of the message alike (its 0x5005d44c): UI_IN's group-4
// switch 0x0400. In the model the result follows the levels at once (I: the 3-sample debounce on the scan's cyclic
// timer is not timed), the scan is never busy (I: busy is set by 0x8012664, whose caller is not read), the report is
// disabled by a reset, and PC5's other effects in the power manager (0x801a49a -> 0x801acb0) are not modelled.
// The power sources (docs/hle-gaps/4.7.md 4.7.6, D both ends unless tagged): the MN's power manager sends 0x14 {0,
// inserted 0, inserted 1, recommend 0, recommend 1} when a slot's recommend byte changes, slot 0 the body's battery
// and slot 1 the PBH's (I: the grip's), and waits for the write's end only (its sender waits for a message of the
// sub-CPU's after 0x11 and 0x12 alone). The handler 0x8015345 gives the 5 bytes to the sub-CPU's power manager as
// its message 11 (0x80155cc), and that message's handler 0x801a4d2 keeps two bytes per slot in the manager's object
// (0x2000a7c8 + 10 * slot): the inserted byte (0 or 1, any other value 0xff) and a second one, 0xff while the
// inserted byte is 0 and else by the recommend byte (1 -> 1, 2 -> 0, any other 0xff). It does not read byte 0, sends
// the MN nothing and builds no reply (a write). Both bytes of both slots are 0xff after the image's start (X: read
// from its SRAM; kept so here after a reset, I). A slot's inserted byte changing calls 0x801acb0(8): with the PBH's
// inserted byte at 1 that may switch the grip's supply and start its IO expander (I; GIO ports 36 and 24, 0x8013ebe),
// by flags of the manager's own that the model does not keep (its object's +0x15, +0x20, +0x21), so such a frame
// stops the session; with any other value it drives GIO port 36 low at most, which no model here reads. E147's image
// (docs/hle-gaps/4.7.md 4.7.53, D) takes it alike: its handler 0x80145e9 posts message 11, whose handler 0x80256c4
// keeps the same two bytes per slot (0x2000a67c + 10 * slot), but what it calls for a changed inserted byte is an
// empty function (0x8025e50, `bx lr`: that build has no PBH), so there the PBH's byte at 1 is kept like any other. The
// images read are SCPU_IMAGES' with a sources entry; a body with another or none known (the constructor's `image`) has its
// 0x14 refused.
// The battery information (docs/hle-gaps/4.7.md 4.7.19, D both ends unless tagged): the MN's battery check sends 0x11
// {0, slot, kind, 0} (kinds 0..2; 3 and 4 add two bytes) and waits for the sub-CPU's message 0x11. The handler
// 0x80150a5 takes byte 0 = 0 only (any other: no effect), sets bit 0x10 of the system-control task's halfword at
// (0x8016c48) + 2 (0x8016116(0x10, 1); the battery task clears it when its count of requests, the byte 0x20007348,
// falls to 0, 0x8019a3e..0x8019a50) and sends the battery task (queue 60) its message 5 with data bytes 1..5. The task
// (0x8019a2d; message 5 -> 0x8019aca) answers kinds 0..2 alike: it asks the slot's pack (slot not 0 -> 1, 0x801a070)
// for its record with the pack command 0 into a cleared 63-byte buffer (0x8019aea..0x8019b26 -> 0x8014108, the UART
// exchange of that slot, A-SCPU-BAT), waits for the exchange's end and posts the MN (0x8019ce2 -> 0x80133dc) 0x11 of
// 57 bytes {0, slot, kind, 1, 0x33, result, the buffer's 51 bytes from +11}. The result is the exchange's frame check
// (0x8014340 -> 0x80143a8 -> 0x80143d8): 1 unless a frame with the header 0x3a (0xca for a command whose table byte
// says so), the command, the length and the checksum came back. With no pack on the UART, nothing comes back: result
// 1 and the buffer as cleared (X, slot 0, kind 0: the image on the lab board answers {0, 0, 0, 1, 0x33, 1, 51 zero
// bytes} 0.48 s of lab time after the request). The model posts its answer at once (A-SCPUDEV-1) for slot 0 and
// kinds 0..2: with `battery` null that one; with a percent (S-BATTERY, src/lab/play.mjs; docs/hle-gaps/4.7.md 4.7.62)
// the one of a pack that answers, result 0 and the record's byte 6 the percent, the one byte of it the MN's battery
// check reads (0x500437aa copies the record whole, 0x50042c42 takes the byte as the percent, D); the record's other
// bytes but the count are 0 here (what a pack gives there is ?). Kinds 3 and 4 write the pack's count of shots: once a
// pack has answered, the MN sends {0, slot, kind, 0, u16} after a shot, the record's count and the shots since
// (0x50042ac7, kind 3 or 4 by the pack's type; D). The task gives the pack the u16 with the pack command 1 (0x8019c44)
// and posts the 8 bytes {0, slot, kind, 1, 2, result, the same u16} (0x8019d22..0x8019d34, D), which the MN copies to
// the record's bytes 41 and 42 (0x500437db). The model's pack takes it and gives it in its record from then on (I).
// Slot 1 (the PBH's pack on its own UART, not run) and a body whose sub-CPU image has no battery entry in SCPU_IMAGES
// are refused; any other kind is logged by the task and answered with nothing (0x8019ad6..0x8019ae6). E147's image
// (another build, docs/hle-gaps/4.7.md 4.7.45, D) dispatches 0x11 to 0x8014349, its battery task is 0x80185b1, and
// both, with the frame check, the record request and the sender to the MN, are E143's instruction for instruction but
// for the branch targets, the log strings' addresses and the queue ids (the battery task's 59 for 60, the link's 51 for
// 52), so its answer is E143's.
// The multi-selectors (docs/hle-gaps/4.7.md 4.7.49, D both ends): E134's and E139's sub-CPUs, of other lineages, own them
// (joystick.c). The MN's joystick init sends the read 0xa1 without data; the handler (E134 0x801195a, E139 0x800d0fc)
// sets the module's report flag (E134 0x8011c24, E139 0x800d38a) and answers the scan's bytes, one a selector: two on
// E134 (from 0x20024c26), one on E139 (from 0x20009ca4). A byte's bits 0..4 are the levels of the selector's five GIO
// ports (E134 0x80119f4, E139 0x800d156), bit 0 the press, 1 where the line is high; the scan puts 0x1f with the
// press line and the count released (E134 0x8011a5c, E139 0x800d1ae) and takes 0x1f for a selector at rest (E134
// 0x8011bb4, E139 0x800d30c). The model answers every selector at rest (a model choice: nobody touches it). A change
// while the flag is set goes to the MN as the message 0x22 with the same bytes (E134 0x8011c02, E139 0x800d368), the
// raw producer of the MN's 0x1234..0x1237 (its handler E134 0x5010971d); the model posts none: the lab's rows enter
// at UI_IN's code entry (H-JSINJECT). A body whose image has no joystick entry in SCPU_IMAGES has its 0xa1 refused.
// The GIO write (docs/hle-gaps/4.5.md 4.5.6, D both ends): 0x02 {port, value} drives a pin by its number in the image's
// GIO table (E147's 0x8005e7c, 52 rows; the handler 0x800c511 -> 0x800c332, which sets the pin's output bit where value
// is not 0 and clears it where it is, and answers nothing: a write). The sender seen is E147's audio driver at the
// start of a sound input (0x50ac38de..0x50ac38ea, through the MN's GIO write 0x50053ea4 of a pin of type 1): port 50,
// PH1, level 0 (X). E143's and E146's drivers write that port where the board byte is 6 or more and a pin of the body
// expander below, the lab's (S-IOEXP, 4.1.25). The pin's level is kept and nothing else follows (X: the image's own
// firmware on the M4 machine drives PH1 low after it, and the session goes on the same); what the pin drives is ?
// (I, from its writer: a switch of the audio input). The ports 21, 17 and 40 (PB5, PB1 and PC8, rows of the same
// table, D) are E147's wireless module's: its supply on and off writes the first two (E147 0x518043cb, 0x518043e1,
// 0x5180444c, 0x51804458), the Bluetooth's the third (0x51804401, 0x518044fb, 0x5180442f, 0x51804538;
// docs/hle-gaps/4.10.md 4.10.15). E134's and E139's drivers write such a pin too at the start of a sound memo (X,
// docs/hle-gaps/4.5.md 4.5.11): E134's port 21, PB5 (the table 0x800a9f8, 110 rows; 0x800a9ce -> 0x800a7da), and
// E139's port 50, PD2 (0x80065ac, 83 rows; 0x8006582 -> 0x800638e), both to 0. Another port, and a body whose image has no gio entry in
// SCPU_IMAGES, is refused.
import { FirmwareError } from './hle.mjs';
import { bytesHex } from '../util/bytes.mjs';

export class ScpuError extends FirmwareError {}
export const SCPUDEV_LABELS = ['S-SCPUDEV', 'A-SCPUDEV-1'];     // the labels a session with the sub-CPU's model reports

const DATE_BYTES = 9;
export const RX_BYTES = 10, CONTEXT_BYTES = 20;
const SET_DATE = 0x01, GET_DATE = 0x81, WRITE_WORD = 0x06, READ_WORD = 0x86, SYSCTRL = 0x85;
export const POLL = 0x8f, CHUNK = 0x0f;
const GIO_WRITE = 0x02;
const PORT_SCAN = 0x88, SCAN_REPORT = 0x08, GIO_READ = 0x82, PWR_WRITE = 0x12, PWR_SOURCES = 0x14, RAIL_IC = 0x10, RAIL_SWITCH = 0x91;
export const BAT_INFO = 0x11;
// the battery information's answer for kinds 0..2 (0x8019d38..0x8019d4a): its form byte 0x33 (the record's 51 bytes
// follow the result), the result of an exchange no pack answered (0x80143d8), and the message's size (0x8019cf0)
const BAT_RECORD = 0x33, BAT_NO_ANSWER = 1, BAT_INFO_BYTES = 57;
// S-BATTERY's record: result 0 (a valid frame of the pack's, 0x80143d8) and the pack's percent at the record's byte 6,
// which the MN's 0x50042c42 takes as u8 (E143; docs/hle-gaps/4.7.md 4.7.62)
const BAT_ANSWERED = 0, BAT_TEMPERATURE = 0, BAT_PERCENT = 6, BAT_COUNT = 41, BAT_INFO_RECORD = 6;
// ... and what the camera's Battery Status page shows of the pack (docs/hle-gaps/4.10.md 4.10.19): byte 17 a date,
// (year - 1980) << 9 | month << 5 | day, and byte 19 a number (u16 each), of which the MN makes the serial number's 13
// digits (E143 0x500470e3), and from byte 30 the pack's name of five characters (the USB answer 0x51028531 compares
// it with the same name). The values are S-BATTERY's own, a pack made on 2022-01-01 with the number 1 (I); the
// degradation, byte 43 (I), stays 0, a new pack. Bytes 0 and 1 are the pack's temperature in 0.1 K, which the sub-CPU's
// charge takes 2732 from (0x801cec8, D) and the MN does not read
const BAT_DATE = 17, BAT_NUMBER = 19, BAT_NAME = 30;
const PACK = { date: (2022 - 1980) << 9 | 1 << 5 | 1, number: 1, name: 'BLX-1' };
// the power manager's handshake: the MN's 0x12 {5} becomes its message 12 (0x801570b -> 0x801534c), whose handler
// answers with the message 0x12 {5} (0x801a53c -> 0x801526e), D (docs/om1-scpu-spec.md 3.3, 3.4)
const PWR_SYNC = 5;
// the supply's 0x13, both ways: the MN's bytes, and the bytes of the sub-CPU's {0, on, mV, mA}
const SUPPLY = 0x13, SUPPLY_STOP = 0, SUPPLY_TAKEN = 2, SUPPLY_BYTES = 6;
export const PD_SUPPLY = 3;                                     // the PD command that asks for it
// the power manager's two source slots (0x14's bytes 1 + slot and 3 + slot; its object's 10 bytes a slot) and the
// byte it keeps for a value it does not know, both bytes' value after the image's start (X)
const SOURCE_SLOTS = ['body', 'PBH'], SOURCE_UNKNOWN = 0xff;
// the sub-CPU images the model's handlers of a body's own commands are read from, by sha256 (src/fw/models.mjs
// scpu_lle, else scpu_sha256), D; a command whose part an entry does not give is refused on that image. The power manager's 0x14
// and the battery information's 0x11: E143's, which E146 carries too, and E147's. battery: the 0x11's handler and the
// battery task; sources: the 0x14's handler, message 11's, the manager's object (its slots, 10 bytes each) and pbh,
// what a changed inserted byte calls to bring the grip up, null where that function is empty. The multi-selectors'
// The USB power's supply (S-USBCHARGER, docs/hle-gaps/4.10.md 4.10.19; D, E143's image, E147's the same code at the
// addresses of `supply`). The MN's PD command 3 (0x40 {3, .., camera, communication}, 0x801b4ca) asks for the supply
// where its byte 3's low bits are 1 or 2 (0x801b4b0): the power manager's message 19 (0x801a640) starts it if the body's
// battery is in and its pack has answered (0x801a9cc: the slot's bytes 1 and 0), else forgets the request; started
// (message 21, 0x801a6ae), the MN gets 0x13 {0, 1, mV, mA} (0x80152b0, two u16 LE), and stopped (messages 23 and 24,
// 0x801a6da) 0x13 with zeros. The MN's 0x13 (0x801535e) {2} is its word that it took the supply (message 28, 0x801a7fe,
// which only tells the PD task), {0} asks for the stop, which the MN does with packs at 10 percent or less on a weak
// adapter (0x50044393) so that they charge (message 20, 0x801a688), {1} for another start (message 27), refused: the MN
// sends it without a battery, where the supply never starts. In bkground, the camera off with the cable in, the PD
// profile starts the charging in place of the supply (message 6, 0x801a38e)
// The peripheral rails (E134: its MN's PER_PCNT asks the sub-CPU, not a power IC of its own; D, E134's image, whose handlers
// are found by the command's two halves, 0x80319c4..0x80319d4, the tables' pointers at 0x8031bec). 0x10 {0 or 1, 7 bytes}
// (0x802002c) is the power IC's task's message 5 or 6 (its table 0x8004fbc: 0x801ff16 and 0x801ff1c), whose driver
// (0x8031d48) writes the IC a table of registers, and posts the MN nothing. 0x10 {2, 1, value, 0, u32 register} is its
// message 7, one register's write (0x801ff22), at whose end it posts the MN 0x10 {3, 1, value, ...} (0x801ff5a), all of
// which the MN's handler ignores (0x50050d06: it only sets the event PER_PCNT waits for). Byte 3 is not stored, and bytes
// 4 to 7 are the word at +8 of the IC driver's request record 0x20028fec (0x801ff76, 0x801ff78), which the write's own
// code 0x801ff22 does not set and whose content is ?: both are 0 here, I. 4 is refused. What the registers do is ?. 0x91
// {channel, 0xff on or 0 off} (0x8011f70) answers {channel, the byte, result}: channels 7, 8 and 9 count their users
// (0x8012224 and the table 0x801222c), the first drives the channel's GIO port high and the last low, and 8 holds 7 too
// (0x801201c, 0x801206a); result 3 beyond the count's bound, 4 off at none, 2 another byte. The count of another
// channel under 10 is read behind the table (0x80120b0: index 3): refused here
// 0xa1: E134's and E139's. joystick: its handler and how many selectors it answers for, a byte each. gio: the 0x02's
// handler and the ports whose writes are known to end at the pin (44, PC12: what the firmware update sets high after the
// sub-CPU's step, fwupdate.mjs; what it drives is ?). The hibernation's wakes: the function that arms the
// edges (handler), and their ports (E143's PC5 from hardware phase 4 on, which the lab's board has, X; E147's image arms
// no PC5)
export const SCPU_IMAGES = new Map([
  ['2d930ac588014c250391d6af3a49fe7372852fc5eafbac5d2ac73df04be94807', { body: 'E143',
    battery: { handler: 0x80150a5, task: 0x8019a2d }, sources: { handler: 0x8015345, message: 0x801a4d2, slots: 0x2000a7c8, pbh: 0x801acb0 },
    supply: { handler: 0x801535f, start: 0x801a640, notice: 0x80152b0 },
    gio: { handler: 0x800cfe7, ports: { 44: 'PC12' } },
    wakes: { handler: 0x801665a, ports: ['PA0', 'PC13', 'PC5'] } }],
  ['9a9e7abef58daf72da495f8e18140043ecf2632b0ae5ea820e83be2ae2d0e377', { body: 'E147',
    battery: { handler: 0x8014349, task: 0x80185b1 }, sources: { handler: 0x80145e9, message: 0x80256c4, slots: 0x2000a67c, pbh: null },
    supply: { handler: 0x8014603, start: 0x8025842, notice: 0x8014554 },
    gio: { handler: 0x800c511, ports: { 17: 'PB1', 21: 'PB5', 40: 'PC8', 44: 'PC12', 50: 'PH1' } }, wakes: { handler: 0x801585e, ports: ['PA0', 'PC13'] } }],
  ['dbe849ba727d546f2cb56f3d3b05a3d8d046090caf8a7375328a3510f7d473f0', { body: 'E134', joystick: { handler: 0x801195a, selectors: 2 },
    rails: { ic: 0x802002c, handler: 0x8011f70, channels: { 7: { gio: 0x52, max: 4 }, 8: { gio: 0x09, max: 2, holds: 7 }, 9: { gio: 0x73, max: 2 } } },
    gio: { handler: 0x800a9ce, ports: { 21: 'PB5' } } }],
  ['0f0f90933d52df1e7fccc410b5b3f3a34ebfcebd385c94a4f960d599b43a0d09', { body: 'E139', joystick: { handler: 0x800d0fc, selectors: 1 },
    gio: { handler: 0x8006582, ports: { 50: 'PD2' } } }],
]);
// the read 0xa1 (the joystick init's) and a selector's byte at rest
const JOYSTICK = 0xa1, JOYSTICK_REST = 0x1f;
// the images a command ('battery', 'sources') is read from, for its refusal
const imagesRead = (what) => [...SCPU_IMAGES.values()].filter((x) => x[what]).map((x) => `${x.body}'s sub-CPU image (its handler ${hx(x[what].handler, 7)})`).join(' and ');
const blankSources = () => SOURCE_SLOTS.map(() => ({ inserted: SOURCE_UNKNOWN, second: SOURCE_UNKNOWN }));
// the port scan's inputs, by the GIO port the scan reads (0x80128e0) and the result bit it gives (D)
export const SCAN_PORTS = { PC13: { gio: 45, bit: 0 }, PC5: { gio: 37, bit: 1 } };
// The levels the model starts with unless the session gives its own (a model choice; src/lab/play.mjs USB_IDLE gives
// PC13 high, no cable, on E143 by default, docs/hle-gaps/4.3.md 4.3.28): PC13 low gives the result bit 0, which the
// MN turns into UI_IN's switch 0x0400 at state 0, the state the lab's idle image of the E143 family keeps it in (src/lab/play.mjs
// IDLE_SWITCH_STATES); PC5's level is ? (the MN masks its bit off). PC13 is active low, so this is a USB cable in
// (docs/hle-gaps/4.10.md 4.10.2, D): its message 10 carries the inverted level (0x80126a2), the handler 0x801a436
// sends 0x08 {0} for PC13 low with 0x8015d44(1), PC13 low wakes the sub-CPU from standby (WKUP2) and selects
// bkground at a power-off, and the application's USB test 0x50abb032 answers "connected" for state 0. A session
// started with no cable (src/lab/play.mjs USB_IDLE 'out') gives the model PC13 high (the constructor's scan): the
// lever's off then makes the application call shutDown itself, which H-POWER follows, and the 0x85's message 6 takes
// the model to standby (docs/hle-gaps/4.10.md 4.10.3, X)
export const SCAN_IDLE = { PC13: 0, PC5: 0 };
// the wake sources of hibernation, by the port that gives the edge: [the levels it wakes at, whether PC2 pulses]
// (PC13 is never low in hibernation, so only its fall comes; PC5's rise and its fall wake, X)
const WAKES = { PA0: [[1], false], PC13: [[0], true], PC5: [[0, 1], true] };
// the power states (the system-control task's, by number) and the message each 0x85 mode posts it (0x80130c0..)
const POWER_STATES = ['steady', 'steady_wait', 'bkground', 'pwr_save', 'hibernation', 'standby'];
const SYSCTRL_MESSAGE = { 1: 6, 2: 5, 3: 9, 4: 7, 5: 5 };
// the longest message the poll's reply carries: its length byte is length + 2 (0x8012e40..0x8012e54)
const MESSAGE_MAX = 253;
// the date a get answers while the RTC is not valid, and its status (0x80114ec, 0x8011540: 2019-01-01 00:00:00, 10501)
const RTC_DEFAULT = [2019, 1, 1, 0, 0, 0];
export const RTC_INVALID = 10501;
const RTC_VALID_REG = 1;
const hx = (v, n = 2) => '0x' + (v >>> 0).toString(16).padStart(n, '0');

// The 9 date bytes {u16 year, month, day, hour, minute, second, u16 status} <-> seconds since 1970 (calendar arithmetic
// in UTC: the counts are local time, with no zone in them)
export function dateBytes(t, status) {
  const d = new Date(t * 1000), b = new Uint8Array(DATE_BYTES), dv = new DataView(b.buffer);
  dv.setUint16(0, d.getUTCFullYear(), true);
  b.set([d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()], 2);
  dv.setUint16(7, status, true);
  return b;
}
const fields = (b) => [b[0] | b[1] << 8, b[2], b[3], b[4], b[5], b[6]];
// The sub-CPU's check of a date (0x801155a, D): 0 not a date (year 2000..2099, month 1..12, a day of the month, hour
// < 24, minute and second < 60), 1 a date from 2019 on, 2 one before
export function dateClass(b) {
  const [y, mo, d, h, mi, s] = fields(b);
  if (y < 2000 || y > 2099 || mo < 1 || mo > 12 || d < 1 || d > new Date(Date.UTC(y, mo, 0)).getUTCDate() || h >= 24 || mi >= 60 || s >= 60) return 0;
  return y >= 2019 ? 1 : 2;
}
const secondsOf = (b) => { const [y, mo, d, h, mi, s] = fields(b); return Date.UTC(y, mo - 1, d, h, mi, s) / 1000; };

// The sub-CPU's battery-backed state (D unless tagged, its RTC driver and backup-register handlers): the backup
// registers (HAL_RTCEx_BKUPWrite / Read, 0x800b414 / 0x800b41e; a request {index, byte} names register index + byte,
// 0x8017af8 / 0x8017afe) and the RTC's calendar. Register 1 says whether the RTC holds a date the MN set: 0 not, 1 a
// date from 2019 on, 2 one before (0x80114ae, 0x80114b8). A set (0x80116ab): with a status other than 0 it clears
// register 1; with status 0 and a date, it sets register 1 by the date's class and the RTC to the date; a status-0
// non-date changes nothing. A get (0x8011709 -> 0x80114ec): with register 1 at 0, RTC_DEFAULT with status RTC_INVALID;
// else the RTC's date with status 0, but a date before 2019 under register 1 = 1 clears register 1 and answers the
// default (the RTC read's own error path, which needs the hardware, is not modelled). A blank sub-CPU's registers read
// 0 (A-SCPU-2). The RTC advances with now(), whole seconds (lab time in a hermetic session; under S-NVRAM the host's
// local time read at the session's start plus the lab time since, src/lab/menu.mjs store_init).
// saved: a host's kept state {clock_offset, clock_status, words} or null (S-NVRAM's file: words the registers
// by number; a file from before the registers were kept whole, without register 1, takes it from clock_status: 0 a
// valid RTC, I); persist(state): called with the state after each change, or null.
export class ScpuMemory {
  constructor(now, saved = null, persist = null) {
    this.now = now;
    this.offset = saved?.clock_offset ?? null;            // the RTC's date in seconds since 1970 less now(), or null
    this.regs = new Map(Object.entries(saved?.words ?? {}).map(([i, v]) => [Number(i), v >>> 0]));
    if (saved && !this.regs.has(RTC_VALID_REG) && this.offset !== null && (saved.clock_status ?? 0) === 0) {
      this.regs.set(RTC_VALID_REG, dateClass(dateBytes(this.now() + this.offset, 0)));
    }
    this.persist = persist;
  }
  // the RTC's date now in seconds since 1970 (local time), or null before any set
  seconds() { return this.offset === null ? null : this.now() + this.offset; }
  reg(n) { return this.regs.get(n) ?? 0; }
  setReg(n, v) { this.regs.set(n, v >>> 0); this.save(); }
  setDate(b) {
    const status = b[7] | b[8] << 8;
    if (status !== 0) { this.setReg(RTC_VALID_REG, 0); return; }
    const c = dateClass(b);
    if (!c) return;
    this.offset = secondsOf(b) - this.now();
    this.setReg(RTC_VALID_REG, c);
  }
  date() {
    const fallback = () => { const b = new Uint8Array(DATE_BYTES), dv = new DataView(b.buffer); dv.setUint16(0, RTC_DEFAULT[0], true); b.set(RTC_DEFAULT.slice(1), 2); dv.setUint16(7, RTC_INVALID, true); return b; };
    const valid = this.reg(RTC_VALID_REG);
    if (valid === 0) return fallback();
    const t = this.seconds();
    if (t === null) throw new ScpuError(`S-SCPUDEV: get date (0x81) with backup register ${RTC_VALID_REG} = ${valid} and an RTC no date was set on: what the RTC reads then is not known`);
    const b = dateBytes(t, 0);
    if (dateClass(b) === 2 && valid === 1) { this.setReg(RTC_VALID_REG, 0); return fallback(); }
    return b;
  }
  state() { return { clock_offset: this.offset, clock_status: this.reg(RTC_VALID_REG) ? 0 : RTC_INVALID, words: Object.fromEntries(this.regs) }; }
  save() { if (this.persist) this.persist(this.state()); }
}

// the command manager's states (the sub-CPU's table 0x8004ea8 has six: 0 idle, 1 a message waiting, 2 receiving, 3
// transmitting, 4 waiting for the release, 5 a long write); RESET is the model's, while the reset line is held
const S = { IDLE: 'idle', MESSAGE: 'message waiting', RX: 'receive', TX: 'transmit', RELEASE: 'release', LONG: 'long write', RESET: 'reset' };
// the sub-CPU's handlers of the MN's commands (docs/om1-scpu-spec.md 3.3), named in a refusal
const HANDLERS = new Map([[0x01, 0x80116ab], [0x81, 0x8011709], [0x02, 0x800cfe7], [0x82, 0x800cfef], [0x04, 0x8018b2f], [0x84, 0x8018b67],
  [0x06, 0x8017b05], [0x86, 0x8017b27], [0x07, 0x80125a1], [0x87, 0x80125a7], [0x80, 0x8015ec3], [0x85, 0x8016217], [0x88, 0x80126d7],
  [0x11, 0x80150a5], [0x12, 0x801570b], [0x13, 0x801535f], [0x14, 0x8015345], [0x40, 0x8015b81], [0x90, 0x8021aed]]);

// What only a whole boot sends (the option `boot`, bin/boot.mjs; docs/hle-gaps/4.6.md 4.6.40; the MN's side D, E143):
// - 0x40, PC_PD_COM's request {u8 request, u8 sequence, u16} (0x5102b8f7): the sender waits 5000 ms for the flag of its
//   sequence (0x5102b9c5), which only the sub-CPU's own message 0x40 sets (0x5000441b, by the byte +1), so it is answered with
//   one. A-SCPUPD: its halfword +2, which the requests 8 (the state) and 3 (the supply) take, is 0, no partner, and it comes at
//   the sub-CPU's next step; the sub-CPU's USB PD side is not modelled. The other requests are refused
// - 0x80, read as the build time the MN prints. A-SCPUBUILD: it is 0; the image's own is not read
const PD_REQUEST = 0x40, PD_ASKED = [3, 8], BUILD_TIME = 0x80;

export class ScpuDev {
  // memory: an ScpuMemory; body: {words: the backup words the body uses, [index, byte]; quiet: its writes without
  // an effect (facts scpu.words, scpu.quiet); image: its sub-CPU image's sha256, without which, or with one whose entry
  // in SCPU_IMAGES does not give them, the power manager's 0x14, the battery check's 0x11 and the 0xa1 are refused}
  // battery: the percent the body's battery pack answers the 0x11 with (S-BATTERY), or null for a pack that does not
  constructor(memory, { words, quiet, image = null, scan = SCAN_IDLE, battery = null, boot = false }) {
    this.boot = boot;                                    // takes PD_REQUEST and BUILD_TIME too (bin/boot.mjs)
    this.memory = memory;
    this.words = words;
    if (battery !== null && !(Number.isInteger(battery) && battery >= 0 && battery <= 100)) throw new ScpuError(`S-BATTERY: a pack of ${battery} percent: 0 to 100`);
    this.battery = battery;
    this.batteryNow = null;                             // () => the percent now (battery.mjs), in place of battery
    this.batteryKelvin = null;                           // () => the pack's temperature, 0.1 K (S-PACKTEMP, heat.mjs)
    this.adapter = null;                                 // S-USBCHARGER: the USB power behind the cable, {mv, ma}, or null
    this.supply = false; this.charging = false;          // it supplies the camera; it charges the pack
    this.batteryCount = 0;                               // the shots the pack counts (kinds 3 and 4)
    this.image = SCPU_IMAGES.get(image) ?? null;          // what is read from its image: the 0x14, the 0x11, the 0xa1
    for (const c of quiet) if (c & 0x80 || c === CHUNK || [SET_DATE, WRITE_WORD, SYSCTRL, GIO_WRITE, PWR_WRITE, PWR_SOURCES, BAT_INFO].includes(c)) throw new ScpuError(`S-SCPUDEV: quiet command ${hx(c)}: not a write of its own`);
    this.quiet = new Set(quiet);
    this.labels = SCPUDEV_LABELS;   // what the session's stand-ins name (player.mjs)
    this.lines = null;
    this.state = S.IDLE;
    this.out = { ready: 1, message: 1 };     // the levels of PC3 and PC2: running, idle, no message
    this.input = { request: 1, reset: 0, wake: 0 };   // the MN's lines as the sub-CPU last saw them
    this.powered = false;                    // the gate's flag (0x20008390 +0)
    this.ctx = new Uint8Array(CONTEXT_BYTES);
    this.rx = null;                          // the armed receive {buf, count, got}
    this.tx = null;                          // the armed transmit {bytes, pos}
    this.long = null;                        // a long write {cmd, size, buf, got} or a long read {left}
    this.events = [];                        // the command manager's queue: request, release, rx, tx, boot, message; and wake PA0, PC13, PC5
    this.actions = [];                       // level changes not yet made: [line, level]
    this.frames = [];                        // every frame taken: {cmd, data, reply} (hex), the link's oracle
    // the inbound direction: messages posted and not yet taken by the manager, the current message (context +116),
    // the waiting queue (context +40), the power-off flag (context +22); each message {cmd, data, fate}, fate null
    // until it is 'sent' (its poll released), 'dropped' (its completion called unsent) or 'lost' (a reset)
    this.inbox = [];
    this.slot = null;
    this.queue = [];
    this.dropping = false;
    this.power = POWER_STATES[0];            // the system-control task's state
    this.offArg = 0;                         // mode 1's second byte, kept by the 0x85 handler (the task's +21)
    this.scan = { ...SCAN_IDLE, ...scan };   // the port scan's input levels (USB_IDLE's choice of PC13)
    this.reported = this.scan.PC13;          // PC13 as the scan last took it
    this.scanReport = false;                 // the scan's report enabled (by a 0x88 read)
    this.selectors = Array(this.image?.joystick?.selectors ?? 0).fill(JOYSTICK_REST);   // the multi-selectors' bytes
    this.sources = blankSources();           // the power manager's two slots: the two bytes it keeps of each
    this.railIc = null; this.rails = {};     // the power IC's last request (0x10), and the rails' users by channel (0x91)
    this.gio = {};                           // the output pins the MN's 0x02 drove, by name: 0 or 1
    this.log = [];                           // the sub-CPU's own events: messages, power states (text)
  }
  // ---- the model's inputs on the sub-CPU's side (an LLE's own tasks make these)
  // A message for the MN (0x80133dc's request): command (bit 7 clear, not 0 or 0x0f) and data bytes; returns the
  // message, whose fate says what became of it
  post(cmd, data = []) {
    const bytes = Uint8Array.from(data);
    if (!Number.isInteger(cmd) || cmd <= 0 || cmd > 0x7f || cmd === CHUNK) this.fail(`post ${cmd}: not a message command (1..0x7f, not 0x0f)`);
    if (bytes.length > MESSAGE_MAX) this.fail(`post ${hx(cmd)} with ${bytes.length} bytes: the poll's reply carries ${MESSAGE_MAX} at most`);
    if (this.state === S.RESET) this.fail(`post ${hx(cmd)} while the reset is held: the sub-CPU does not run`);
    const m = { cmd, data: bytes, fate: null };
    this.inbox.push(m);
    this.events.push('message');
    return m;
  }
  // A level of the port scan's inputs (SCAN_PORTS): the result follows it, and a change of PC13's level posts the
  // report 0x08 {level} once a 0x88 read has enabled it (the power manager's 0x801a436 through 0x801271c)
  port(name, level) {
    if (!Object.hasOwn(SCAN_PORTS, name)) this.fail(`no scan port ${name} (${Object.keys(SCAN_PORTS).join(', ')})`);
    const v = level ? 1 : 0;
    if (this.scan[name] === v) return null;
    this.scan[name] = v;
    this.edge(name, v);
    const m = name === 'PC13' ? this.report() : null;
    if (name === 'PC13' && v) { this.charging = false; this.supplyStop('the cable is out'); }
    return m;
  }
  // the MN's PD command 3, its request's bytes (S-USBCHARGER: PC_PD_COM's relay, 0x40, is not run)
  pdSupply(data) {
    if (!this.image?.supply) this.fail(`PD command ${PD_SUPPLY} (${bytesHex(data)}): the supply is read from ${imagesRead('supply')} only, and this body's image is another`);
    const ask = data[3] & 0x7f, body = this.sources[0];
    if (this.adapter === null || this.scan.PC13 || (ask !== 1 && ask !== 2)) { this.log.push(`USB power: request ${bytesHex(data)}, nothing to start`); return; }
    if (this.supply) return;
    if (body.inserted !== 1 || body.second !== 0) { this.log.push('USB power: no battery that answered, no supply (0x801a9cc)'); return; }
    this.settle();
    this.supply = true;
    const { mv, ma } = this.adapter;
    this.log.push(`USB power: the supply starts, ${mv} mV ${ma} mA (S-USBCHARGER)`);
    this.post(SUPPLY, [0, 1, mv & 255, mv >> 8, ma & 255, ma >> 8]);
  }
  // the pack's percent up to now, before the supply changes (battery.mjs now takes the time since its last call as one)
  settle() { this.batteryNow?.(); }
  supplyStop(why) {
    if (!this.supply) return;
    this.settle();
    this.supply = false;
    this.log.push(`USB power: the supply stops, ${why}`);
    this.post(SUPPLY, new Uint8Array(SUPPLY_BYTES));
  }
  // the scan's report of a change of PC13; the scan is off from hibernation (0x8016810 -> 0x8012692: its flag 0) until
  // steady (0x801670c -> 0x801289e: 1), and the change is reported then (X: right after the MN's 0x85 {5})
  report() {
    if (this.power === 'hibernation' || this.power === 'steady_wait') return null;
    const v = this.scan.PC13, was = this.reported;
    this.reported = v;
    return this.scanReport && v !== was ? this.post(SCAN_REPORT, [v]) : null;
  }
  // a wake source's level changed: its edge is armed in hibernation alone
  edge(source, v) {
    if (this.power !== 'hibernation' || this.state === S.RESET) return;
    if (!this.image?.wakes) this.fail(`${source} changes in hibernation: its wakes are read from ${imagesRead('wakes')} only, and this body's image is another`);
    if (this.image.wakes.ports.includes(source) && WAKES[source][0].includes(v)) this.events.push(`wake ${source}`);
  }
  wake(source) {
    if (this.power !== 'hibernation') { this.log.push(`system control: the wake by ${source} in state ${this.power}: nothing`); return; }
    this.power = 'steady_wait'; this.dropping = false; this.state = S.IDLE;
    this.log.push(`system control: the wake by ${source}, hibernation -> steady_wait`);
    this.later('ready', 1);
    if (WAKES[source][1]) { this.later('message', 0); this.later('message', 1); }
  }
  scanResult() { return Object.entries(SCAN_PORTS).reduce((r, [n, p]) => r | this.scan[n] << p.bit, 0); }
  // lines: {ready(level), message(level)}; inputs: the MN's lines' levels now {request, reset, wake}, taken without an event
  // (the sub-CPU has been running before the MN's code looks at it: idle, as the reset pulse would leave it)
  connect(lines, inputs) {
    this.lines = lines;
    this.input = { request: inputs.request ? 1 : 0, reset: inputs.reset ? 1 : 0, wake: inputs.wake ? 1 : 0 };
    if (this.input.reset) this.hold();
  }
  fail(what) { throw new ScpuError(`S-SCPUDEV: ${what}`); }
  // ---- the MN's side
  pin(name, level) {
    const v = level ? 1 : 0;
    if (name === 'reset') {
      if (v === this.input.reset) return;
      this.input.reset = v;
      if (v) this.hold();
      else this.events.push('boot');
      return;
    }
    if (name === 'wake') {
      if (v === this.input.wake) return;
      this.input.wake = v;
      if (v && ['bkground', 'pwr_save', 'standby'].includes(this.power)) this.fail(`PA0 rises after a power-off (the sub-CPU ${this.power}): its wake from there is not modelled`);
      this.edge('PA0', v);
      return;
    }
    if (name !== 'request') this.fail(`no input ${name}`);
    if (v === this.input.request) return;
    this.input.request = v;
    if (this.state !== S.RESET) this.events.push(v ? 'release' : 'request');
  }
  exchange(bytes) {
    const n = bytes.length;
    if (this.rx) {
      const r = this.rx;
      if (r.got + n > r.count) this.fail(`the MN clocks ${n} bytes into a receive of ${r.count} with ${r.got} taken`);
      r.buf.set(bytes, r.got);
      r.got += n;
      if (r.got === r.count) { this.rx = null; this.events.push('rx'); }
      return new Uint8Array(n);
    }
    if (this.tx) {
      const t = this.tx;
      if (t.pos + n > t.bytes.length) this.fail(`the MN clocks ${n} bytes out of a transmit of ${t.bytes.length} with ${t.pos} sent`);
      const outBytes = t.bytes.slice(t.pos, t.pos + n);
      t.pos += n;
      if (t.pos === t.bytes.length) { this.tx = null; this.events.push('tx'); }
      return outBytes;
    }
    return this.fail(`the MN clocks ${n} bytes (${bytesHex(bytes)}) while the sub-CPU's SPI is not armed (state ${this.state})`);
  }
  pending() { return this.actions.length > 0 || this.events.length > 0; }
  step() {
    if (this.actions.length) { const [line, v] = this.actions.shift(); this.drive(line, v); return true; }
    if (this.events.length) { this.handle(this.events.shift()); return true; }
    return false;
  }
  // ---- the sub-CPU's side
  drive(line, v) {
    if (this.out[line] === v) return;
    this.out[line] = v;
    if (this.lines) this.lines[line](v);
  }
  later(line, v) { this.actions.push([line, v]); }
  hold() {
    this.state = S.RESET;
    this.events.length = 0; this.actions.length = 0;
    this.rx = null; this.tx = null; this.long = null;
    this.powered = false;
    for (const m of [...this.inbox, ...(this.slot ? [this.slot] : []), ...this.queue]) m.fate = 'lost';
    this.inbox = []; this.slot = null; this.queue = [];
    this.dropping = false; this.power = POWER_STATES[0]; this.offArg = 0; this.scanReport = false; this.reported = this.scan.PC13;
    this.sources = blankSources();           // I: the manager's object is loaded again at the start (its values X)
    this.gio = {};
    this.drive('ready', 0);
    this.drive('message', 1);                // I: an input while the reset is held, as PC3
  }
  // a message dropped: its completion called without a send (0x8012962)
  drop(m, why) { m.fate = 'dropped'; this.log.push(`dropped ${hx(m.cmd)} ${bytesHex(m.data)}: ${why}`); }
  // the manager's loop takes a posted message before its table (0x8012912..0x8012944) and idle's handler (0x8012c0b)
  message() {
    const m = this.inbox.shift();
    if (this.dropping) return this.drop(m, 'the power-off flag');
    if (this.state === S.IDLE && this.input.request) { this.slot = m; this.later('message', 0); this.state = S.MESSAGE; return; }
    this.queue.push(m);
    if (this.state !== S.IDLE) this.later('message', 0);
  }
  // after a release: the current message or the queue's next drops PC2 (state 1), else idle (0x8013122..0x8013156)
  next() {
    if (!this.slot && this.queue.length) this.slot = this.queue.shift();
    if (this.slot) { this.later('message', 0); this.state = S.MESSAGE; } else this.state = S.IDLE;
  }
  armRx(buf, count) { this.rx = { buf, count, got: 0 }; }
  armTx(bytes) { this.tx = { bytes, pos: 0 }; }
  handle(ev) {
    const bad = () => this.fail(`event ${ev} in state ${this.state}: the command manager has no transition (its invalid handler 0x80132f1)`);
    if (ev.startsWith('wake ')) return this.wake(ev.slice(5));
    if (this.state !== S.RESET) {
      if (ev === 'message') return this.message();
      if (ev === 'request' && this.dropping) return this.fail(`a request after a power-off (0x85 mode ${this.ctx[2]}, the sub-CPU ${this.power}): the command manager ignores it while its power-off flag is set (0x8012922), and nothing here woke it (from hibernation the MN's pin 100 does; from the other states the wake is not modelled)`);
    }
    switch (this.state) {
      case S.RESET:
        if (ev !== 'boot') return bad();
        this.state = S.IDLE; this.ctx.fill(0);
        this.later('ready', 1);
        if (!this.input.request) this.events.push('request');   // PB12 already low when its interrupt is armed (as 0x8013358)
        return;
      case S.IDLE:
        if (ev === 'request') { this.armRx(this.ctx, RX_BYTES); this.later('ready', 0); this.state = S.RX; return; }
        if (ev === 'release') { this.later('ready', 1); return this.next(); }   // 0x8012bef
        return bad();
      case S.MESSAGE:                                                           // the receive, the message kept (0x8012d11)
        if (ev === 'request') { this.armRx(this.ctx, RX_BYTES); this.later('ready', 0); this.state = S.RX; return; }
        return bad();
      case S.RX:
        if (ev === 'request') return;                                         // 0x8012d2d
        if (ev === 'rx') return this.frame();
        return bad();
      case S.TX:
        if (ev === 'tx') return this.sent();
        return bad();
      case S.RELEASE:
        if (ev === 'release') return this.release();
        return bad();
      case S.LONG:
        if (ev === 'rx') return this.chunk();
        return bad();
      default: return bad();
    }
  }
  // the gate (0x8012d72): null to take the frame, else why the sub-CPU stops
  gate(cmd, mode) {
    if (cmd === SYSCTRL) {
      if (mode === 2) return this.powered ? 'a second power-on (0x85 {2})' : null;
      if (mode === 1 || this.powered) return null;
      return `0x85 mode ${mode} before the power-on`;
    }
    if (cmd === GIO_WRITE || this.powered) return null;
    return `${hx(cmd)} before the power-on (0x85 {2})`;
  }
  frame() {
    const c = this.ctx, len = c[0], cmd = c[1];
    const why = this.gate(cmd, c[2]);
    if (why) this.fail(`frame ${bytesHex(c.subarray(0, RX_BYTES))}: ${why}: the sub-CPU's gate stops it in a loop (0x8012e04) and the MN's watchdog would end the session`);
    if (len < 2 || len - 2 > CONTEXT_BYTES - 2) this.fail(`frame ${bytesHex(c.subarray(0, RX_BYTES))}: length ${len} outside its context`);
    if (cmd === CHUNK) return this.longStart();
    const data = c.slice(2, len);
    if (cmd === POLL) {
      // PC2 released (0x8012e9e), the current message's frame or the empty one (0x8012e1a, 0x8012e60..0x8012e7c)
      this.later('message', 1);
      return this.reply(cmd, data, this.slot ? this.replyFrame(this.slot.cmd, this.slot.data) : new Uint8Array([4, 0, 0, 0]));
    }
    if (cmd & 0x80) return this.reply(cmd, data, this.replyFrame(cmd, this.read(cmd, data)));
    this.write(cmd, data);
    this.frames.push({ cmd: hx(cmd), data: bytesHex(data), reply: null });
    this.later('ready', 1);
    this.state = S.RELEASE;
  }
  // [length, command, data] padded to 4 (0x8018af8); a long read past 253 data bytes (0x8012ed4)
  replyFrame(cmd, data) {
    const n = data.length;
    if (n + 2 >= 256) {
      this.long = { left: data.slice(253) };
      const b = new Uint8Array(255); b[0] = 0xff; b[1] = cmd; b.set(data.subarray(0, 253), 2);
      return b;
    }
    const b = new Uint8Array(Math.max(4, n + 2)); b[0] = b.length; b[1] = cmd; b.set(data, 2);
    return b;
  }
  reply(cmd, data, bytes) {
    this.frames.push({ cmd: hx(cmd), data: bytesHex(data), reply: bytesHex(bytes) });
    this.later('ready', 1);
    this.armTx(bytes);
    this.later('ready', 0);
    this.state = S.TX;
  }
  // a transmit done (0x8012fbd): the next chunk of a long read, else wait for the release with PC3 high
  sent() {
    const left = this.long?.left;
    if (left && left.length) {
      const n = Math.min(255, left.length), b = new Uint8Array(Math.max(4, n));
      b.set(left.subarray(0, n));
      this.long.left = left.slice(n);
      this.later('ready', 1); this.armTx(b); this.later('ready', 0);
      return;
    }
    this.long = null;
    this.later('ready', 1);
    this.state = S.RELEASE;
  }
  // the release (0x801305d): a poll's message delivered, 0x85's effects, then the next message or idle
  release() {
    const cmd = this.ctx[1], mode = this.ctx[2];
    if (cmd === POLL && this.slot) {
      this.slot.fate = 'sent';
      this.log.push(`sent ${hx(this.slot.cmd)} ${bytesHex(this.slot.data)}`);
      this.slot = null;
    }
    if (cmd === SYSCTRL && mode !== 6) {
      const id = SYSCTRL_MESSAGE[mode];
      if (id === undefined) this.fail(`0x85 mode ${mode}: the message its release posts the system-control task is not known (modes 1..6 are read)`);
      for (const m of this.queue.splice(0)) this.drop(m, `the release of 0x85 mode ${mode}`);
      if (mode === 1 || mode === 3) this.powered = false;
      if (mode === 2) this.powered = true;
      this.dropping = mode === 1 || mode === 3 || mode === 4;
      this.sysctrl(id);
    }
    this.next();
  }
  // the system-control task takes a message from 0x85 (its table 0x8008804, the messages 5, 6, 7 and 9 only)
  sysctrl(id) {
    const from = this.power;
    let to = null;
    if (from === 'steady') {
      if (id === 5) to = 'steady';
      else if (id === 6) to = !this.scan.PC13 ? 'bkground' : this.offArg === 1 ? 'pwr_save' : 'standby';
      else if (id === 7) to = 'hibernation';
      else if (id === 9) to = 'pwr_save';
    } else if ((from === 'steady_wait' || from === 'bkground') && id === 5) to = 'steady';
    if (to === null) { this.log.push(`system control: message ${id} illegal in state ${from}`); return; }
    if (to !== from) this.log.push(`system control: message ${id}, ${from} -> ${to}`);
    // leaving steady, the task's transition stops the command manager's link first: PB12's edge interrupt off
    // (0x80134e0) and PC3 low (0x8013498: GIO port 35 = 0), from bkground's 0x801678c (through 0x80134a0, while the
    // state it reads is steady), pwr_save's 0x80167e2 (0x80134e6), standby's 0x8016872 (0x8013488) and
    // hibernation's 0x8016810 (0x8013510), D; the MN polls pin 102 low after its power-off (docs/hle-gaps/4.7.md 4.7.4)
    if (from === 'steady' && to !== 'steady') { this.later('ready', 0); this.log.push('the link stopped: PC3 low'); }
    this.power = to;
    this.charging = to === 'bkground' && this.adapter !== null && !this.scan.PC13 && this.sources[0].inserted === 1;
    if (this.charging) { this.settle(); this.supply = false; this.log.push(`USB power: the camera is off and charges, ${this.adapter.mv} mV ${this.adapter.ma} mA (S-USBCHARGER)`); }
    if (from === 'steady_wait') this.report();
    if (to === 'hibernation') { if (this.input.wake) this.edge('PA0', 1); else if (!this.scan.PC13) this.edge('PC13', 0); }
  }
  // a long write's header [7, 0x0f, u32 size, command] (0x8012f1a) and its chunks (0x8013181)
  longStart() {
    const c = this.ctx, size = (c[2] | c[3] << 8 | c[4] << 16 | c[5] << 24) >>> 0, cmd = c[6];
    if (!size || size > 0x10000) this.fail(`long write ${bytesHex(c.subarray(0, RX_BYTES))}: size ${size}`);
    this.long = { cmd, size, buf: new Uint8Array(size), got: 0 };
    this.later('ready', 1);
    this.armRx(this.long.buf.subarray(0, Math.min(255, size)), Math.min(255, size));
    this.later('ready', 0);
    this.state = S.LONG;
  }
  chunk() {
    const l = this.long;
    l.got += Math.min(255, l.size - l.got);
    if (l.got < l.size) {
      const n = Math.min(255, l.size - l.got);
      this.later('ready', 1); this.armRx(l.buf.subarray(l.got, l.got + n), n); this.later('ready', 0);
      return;
    }
    this.long = null;
    if (l.cmd & 0x80) this.fail(`long write of read command ${hx(l.cmd)}: the sub-CPU sends no reply to it`);
    this.write(l.cmd, l.buf);
    this.frames.push({ cmd: hx(l.cmd), data: bytesHex(l.buf), reply: null, long: true });
    this.later('ready', 1);
    this.state = S.RELEASE;
  }
  // ---- the handlers
  size(cmd, data, n, name) { if (data.length !== n) this.fail(`${name} (${hx(cmd)}) with ${data.length} data bytes: its senders send ${n}`); }
  unknown(cmd, data) {
    const h = HANDLERS.get(cmd);
    return this.fail(`command ${hx(cmd)} (data ${bytesHex(data)}): not modelled (${h ? `the sub-CPU's handler ${hx(h, 7)}; ` : 'no handler in the sub-CPU\'s table; '}only 0x85, 0x01 / 0x81, 0x06 / 0x86, 0x88, 0x82 of the scan's ports${this.image?.sources ? ', 0x12 {5}, 0x14 and 0x11 of slot 0' : ' and 0x12 {5}'}${this.quiet.size ? ` and the body's quiet ${[...this.quiet].map((c) => hx(c)).join(', ')}` : ''} are${this.selectors.length ? ', and 0xa1' : ''}${this.image?.rails ? ', and the rails\' 0x10 and 0x91' : ''}${this.image?.gio ? `, and 0x02 of port ${Object.keys(this.image.gio.ports).join(', ')}` : ''})`);
  }
  // the register a word request {index, ..., byte} names, refused unless the body uses it
  word(data) {
    const index = data[0], byte = data[data.length - 1];
    if (!this.words.some(([i, b]) => i === index && b === byte)) this.fail(`backup word index ${index} byte ${byte}: not modelled (only ${this.words.map(([i, b]) => `index ${i} byte ${b}`).join(', ')})`);
    return index + byte;
  }
  write(cmd, data) {
    if (cmd === SET_DATE) { this.size(cmd, data, DATE_BYTES, 'set date'); this.memory.setDate(data); return; }
    if (cmd === WRITE_WORD) { this.size(cmd, data, 6, 'write backup word'); this.memory.setReg(this.word(data), new DataView(data.buffer, data.byteOffset + 1, 4).getUint32(0, true)); return; }
    if (cmd === PWR_WRITE && data[0] === PWR_SYNC) { this.size(cmd, data, 1, 'power manager sync'); this.post(PWR_WRITE, [PWR_SYNC]); return; }
    if (cmd === PWR_SOURCES) {
      if (!this.image?.sources) this.fail(`command ${hx(cmd)} (data ${bytesHex(data)}): the power manager's source notice is read from ${imagesRead('sources')} only (docs/hle-gaps/4.7.md 4.7.6, 4.7.53), and this body's image is another`);
      this.size(cmd, data, 1 + 2 * SOURCE_SLOTS.length, 'power sources');
      this.setSources(data);
      return;
    }
    if (cmd === BAT_INFO) return this.batteryInfo(data);
    if (cmd === PD_REQUEST && this.boot && PD_ASKED.includes(data[0])) {
      this.size(cmd, data, 4, 'PD request');
      this.post(PD_REQUEST, [data[0], data[1], 0, 0]);
      return;
    }
    if (cmd === SUPPLY && this.image?.supply && this.adapter !== null && (data[0] === SUPPLY_STOP || data[0] === SUPPLY_TAKEN)) {
      this.size(cmd, data, 1, 'USB supply');
      if (data[0] === SUPPLY_STOP) this.supplyStop('the main CPU asks for it'); else this.log.push('USB power: the main CPU took the supply');
      return;
    }
    if (cmd === GIO_WRITE && this.image?.gio) {                             // {port, value} (0x800c511 -> 0x800c332)
      this.size(cmd, data, 2, 'GIO write');
      const pin = this.image.gio.ports[data[0]];
      if (pin === undefined) this.fail(`GIO write of port ${data[0]} = ${data[1]}: only the ports ${Object.entries(this.image.gio.ports).map(([n, p]) => `${n} ${p}`).join(', ')} are known to end at their pin (docs/hle-gaps/4.5.md 4.5.6)`);
      this.gio[pin] = data[1] ? 1 : 0;
      this.log.push(`GIO write: port ${data[0]} ${pin} ${this.gio[pin]}`);
      return;
    }
    if (cmd === RAIL_IC && this.image?.rails) {
      this.size(cmd, data, 8, 'power IC');
      if (data[0] === 2) {
        const reg = new DataView(data.buffer, data.byteOffset + 4, 4).getUint32(0, true);
        this.log.push(`power IC: register ${hx(reg)} = ${hx(data[2])}`);
        this.post(RAIL_IC, [3, 1, data[2], 0, 0, 0, 0, 0]);
        return;
      }
      if (data[0] > 1) this.fail(`power IC (${hx(cmd)}) request ${data[0]}: only its start, its stop and a register's write, 0, 1 and 2, are modelled`);
      this.railIc = data[0] ? 'stop' : 'start';
      this.log.push(`power IC: ${this.railIc}`);
      return;
    }
    if (this.quiet.has(cmd)) return;
    this.unknown(cmd, data);
  }
  // the power manager's message 11 (0x801a4d2, E147's 0x80256c4), a slot at a time: the inserted byte, 0x801acb0(8)
  // when it changed (which reads the PBH's inserted byte as it is then; empty in E147's image), the second byte
  setSources(data) {
    const pbh = SOURCE_SLOTS.indexOf('PBH');
    SOURCE_SLOTS.forEach((name, i) => {
      const s = this.sources[i], was = s.inserted, v = data[1 + i], r = data[1 + SOURCE_SLOTS.length + i];
      s.inserted = v === 0 || v === 1 ? v : SOURCE_UNKNOWN;
      if (s.inserted !== was && this.image.sources.pbh !== null && this.sources[pbh].inserted === 1) {
        this.fail(`command ${hx(PWR_SOURCES)} (data ${bytesHex(data)}): the ${name}'s inserted byte changes (${hx(was)} -> ${hx(s.inserted)}) `
          + 'with the PBH\'s at 1: the sub-CPU\'s power manager may then switch the grip\'s supply and start its IO expander '
          + '(0x801acb0(8): GIO ports 36 and 24, 0x8013ebe) by flags of its own that are not modelled, and what the MN sees '
          + 'of it is not known');
      }
      s.second = s.inserted === 0 ? SOURCE_UNKNOWN : r === 1 ? 1 : r === 2 ? 0 : SOURCE_UNKNOWN;
    });
    const text = (s, i) => `${SOURCE_SLOTS[i]} inserted ${hx(s.inserted)} second byte ${hx(s.second)}`;
    this.log.push(`power sources: ${this.sources.map(text).join(', ')}`);
  }
  // the battery information request 0x11 (0x80150a5 -> the battery task's message 5, 0x8019aca; E147's 0x8014349,
  // 0x801864e): the answer of slot 0's pack, or of one that does not answer, posted as the task's message 0x11 (0x8019ce2)
  batteryInfo(data) {
    const bad = (why) => this.fail(`command ${hx(BAT_INFO)} (data ${bytesHex(data)}): ${why}`);
    if (!this.image?.battery) bad(`the battery task's answer is read from ${imagesRead('battery')} only (docs/hle-gaps/4.7.md 4.7.19, 4.7.45), and this body's image is another`);
    if (data.length < 3) bad('shorter than its builders\' {0, slot, kind, 0}');
    if (data[0] !== 0) { this.log.push(`battery information ${bytesHex(data)}: byte 0 not 0, not taken (0x80150a5)`); return; }
    const slot = data[1], kind = data[2];
    if (kind > 4) { this.log.push(`battery information: kind ${kind} logged by the battery task, no answer (0x8019ae2)`); return; }
    this.size(BAT_INFO, data, kind >= 3 ? 6 : 4, 'battery information');
    if (slot !== 0) bad(`slot ${slot}: the PBH's pack is asked on its own UART (0x8014108's table by slot), which was not run; only slot 0 (the body's) is modelled`);
    const msg = new Uint8Array(BAT_INFO_BYTES);
    const pack = this.batteryNow ? this.batteryNow() : this.battery;
    if (kind >= 3) {
      if (pack !== null) this.batteryCount = data[4] | data[5] << 8;
      this.log.push(`battery information: slot ${slot} kind ${kind}, ${data[4] | data[5] << 8} shots to ${pack === null ? `a pack that does not answer (result ${BAT_NO_ANSWER})` : 'the pack (S-BATTERY)'}`);
      this.post(BAT_INFO, new Uint8Array([0, slot, kind, 1, 2, pack === null ? BAT_NO_ANSWER : BAT_ANSWERED, data[4], data[5]]));
      return;
    }
    msg.set([0, slot, kind, 1, BAT_RECORD, pack === null ? BAT_NO_ANSWER : BAT_ANSWERED]);
    if (pack !== null) {
      msg[BAT_INFO_RECORD + BAT_PERCENT] = pack;
      for (const [at, v] of [[BAT_TEMPERATURE, this.batteryKelvin?.() ?? 0], [BAT_COUNT, this.batteryCount], [BAT_DATE, PACK.date], [BAT_NUMBER, PACK.number]]) msg.set([v & 255, v >> 8], BAT_INFO_RECORD + at);
      msg.set([...PACK.name].map((c) => c.charCodeAt(0)), BAT_INFO_RECORD + BAT_NAME);
    }
    this.log.push(`battery information: slot ${slot} kind ${kind}, ${pack === null ? `no pack answering (result ${BAT_NO_ANSWER})` : `the pack at ${pack} percent (S-BATTERY)`}`);
    this.post(BAT_INFO, msg);
  }
  // a rail's switch (0x8011faa): its result
  rail(ch, on) {
    const { channels } = this.image.rails, c = channels[ch];
    if (ch >= 10) return 1;
    if (!c) this.fail(`rail ${ch}: only ${Object.keys(channels).join(', ')} have a count and a port in the sub-CPU's table`);
    if (on !== 0xff && on !== 0) return 2;
    const n = (k) => this.rails[k] ?? 0, step = (k, by) => {
      const was = n(k);
      this.rails[k] = was + by;
      if (!was || !this.rails[k]) this.log.push(`rail ${k} ${this.rails[k] ? 'on' : 'off'} (GIO port ${channels[k].gio})`);
    };
    if (on ? n(ch) >= c.max : !n(ch)) return on ? 3 : 4;
    if (c.holds !== undefined) step(c.holds, on ? 1 : -1);
    step(ch, on ? 1 : -1);
    return 0;
  }
  read(cmd, data) {
    if (cmd === BUILD_TIME && this.boot) { this.size(cmd, data, 0, 'build time'); return new Uint8Array(4); }
    if (cmd === GET_DATE) { this.size(cmd, data, 0, 'get date'); return this.memory.date(); }
    if (cmd === READ_WORD) {
      this.size(cmd, data, 2, 'read backup word');
      const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, this.memory.reg(this.word(data)), true);
      return b;
    }
    if (cmd === SYSCTRL) {
      this.size(cmd, data, 3, 'system control');
      if (data[0] === 1) this.offArg = data[1];                             // kept for the system-control task (0x8016248..4e)
      return new Uint8Array([data[0], data[0] === 1 ? data[1] : SYSCTRL, 1]);
    }
    if (cmd === GIO_READ) {                                                 // {port} -> its level (0x800cfef -> 0x800cdc4)
      this.size(cmd, data, 1, 'GIO read');
      const pin = Object.keys(SCAN_PORTS).find((n) => SCAN_PORTS[n].gio === data[0]);
      if (pin === undefined) this.fail(`GIO read of port ${data[0]}: only the levels of the port scan's inputs (${Object.entries(SCAN_PORTS).map(([n, p]) => `${p.gio} ${n}`).join(', ')}) are modelled`);
      return new Uint8Array([this.scan[pin]]);
    }
    if (cmd === PORT_SCAN) {                                                // {result, busy}, the report enabled (0x80126d7)
      this.size(cmd, data, 0, 'port scan');
      this.scanReport = true;
      return new Uint8Array([this.scanResult(), 0]);
    }
    if (cmd === RAIL_SWITCH && this.image?.rails) {                         // {channel, on} -> {channel, on, result}
      if (data.length < 2) this.fail(`rail switch (${hx(cmd)}) with ${data.length} data bytes`);
      return new Uint8Array([data[0], data[1], this.rail(data[0], data[1])]);
    }
    if (cmd === JOYSTICK && this.selectors.length) {                        // the selectors' bytes, at rest
      this.size(cmd, data, 0, 'multi-selectors');
      return Uint8Array.from(this.selectors);
    }
    return this.unknown(cmd, data);
  }
}
