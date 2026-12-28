// S-SASICFILE: the slave ASIC's file side, on a body whose second card slot is the slave ASIC's (src/fw/models.mjs
// card_fs.slave_file: E134, the E-M1X with its two image processors; docs/hle-gaps/4.8.md 4.8.29, 4.8.31). D unless
// tagged, E134's addresses.
//
// E134's logsec layer sends drive 1's requests to file_cci_com.c (the drive dispatch 0x506747a7: drives 0, 2 and 8 to
// the master's own sdmem 0x5067ab03, drive 1 to 0x50658ecf), which writes each as a 16-byte message and sends it to the
// slave ASIC through sys_sasic_cmd_snd (0x5003a38c, from its send 0x50657570): {+0 0x81, +1 the command, +2 the drive,
// +3 the sequence number, +4 the slave buffer's id, +5 0xff, +8 u16 sectors, +12 u32 LBA} (0x506590ee..0x5065912a;
// the command from the request's operation by the table 0x6079578c, 0x506575f0). The data move over CCI between the
// master's memory and the slave's buffers, whose slave addresses the master keeps in its buffer table (0xa29107ec, 35
// entries of 32 bytes, +0 the id, +4 the slave address; 0x50658b96, 0x506568c2): 0x50657400 starts a CCI transfer
// (0x5003761c to the slave, 0x50037928 from it) with the block {+0 the master's address, +4 the slave's, +8 bytes,
// +12 a callback, +16 its argument} (0x5065747d..0x506574c0) and waits up to 5 s for the callback, which stores its
// d0 at the argument and sets the flag the argument names (0x506573ee). The slave's answer is a message of type 1
// (the receive table 0x5005f82c, run-time 0x6008084c: {1, 0x60679be6}, the handler 0x50658bc6), which the mailbox's
// receive callback (0x5003a798) hands through an inter-core post (0x50036c00) and the soft interrupt's queue
// (0x5004b791) to 0x5003a722, which calls the handler with the message (`calls (a1)` at 0x5003a75d) in interrupt
// context; the handler queues it for the waiting requester (0x50658ca5), which takes it by its sequence number
// (0x50657e10) and acts on its command (the response table 0x60795830): 1, 10 and 11 read the slave's card information
// (512 bytes at the slave's 0xa9e380c0: sdmem's three per-drive records, 340 bytes at +0, 92 at +340, 3 at +432, copied
// into the master's records of the drive, 0x50657357 with 0x50678751, 0x5067a902, 0x5067873b); 2, 12 and 13 read the
// sectors from the slave buffer the request named (0x50657961); 3, 4 and 14 write (the data went to the slave buffer
// before the request, 0x50657a71); its byte 5 is the status (0 OK: 0x506566d3).
//
// The lab runs neither the slave ASIC nor its link. S-SASICFILE answers at the master's seams instead:
//   - sys_sasic_cmd_snd from file_cci_com's send with a 0x81 message: the slave's work is done on the second slot's
//     card at once and the send returns 0; the answer, the request's 16 bytes with type 1 at +0 and status 0 at +5
//     (the slave echoes the request: the master reads the sectors and LBA of a read from the answer, 0x50657961), goes
//     to the handler 0x50658bc6 at the next idle point, in interrupt context (the S-IOEXP pattern, src/lab/power.mjs)
//   - the CCI transfers from 0x50657400: the bytes are copied between the master's memory and the lab's model of the
//     slave's (a sparse store of the slave addresses), and the callback is called with 0 at the next idle point
//   - the commands: 1 (the card's information), the slave's records as the master's own sdmem leaves them for its
//     first slot's card (I: the slave ASIC runs the same sdmem on its port 0, whose records the master copies into its
//     own without a change but the second record's self-pointer at +12, which it sets itself; the lab's cards differ in
//     their capacity alone, src/lab/sdcard.mjs, so the first slot's card's records are the second's where the two
//     capacities agree; otherwise, or with the first slot empty, the session stops: not modelled); 2, 12 and 13 the
//     sectors read from the card into the named buffer; 3 and 14 the buffer's sectors written to the card. Since
//     4.8.32 (docs/hle-gaps/4.8.md; logsec's operation for each command by 0x506575f0, the master's handling by the
//     tables 0x607957e8 and 0x60795830): 10 and 11 as 1 (the answer's handling is 1's, 0x50657cbc; 10 is logsec
//     operation 11, the card's initialisation again, sdmem's 0x5067b7f0 with mode 5 where 1's operation 2 has 4; 11 is
//     operation 3, which leaves sdmem's records as they are, 0x5067af38: so the same records, I); 4 as 3 (the async
//     write FILECLBK's code 0xf3 turns on, 0x506506e6, 0x5065074e: the same request and data, 0x50657a71; the master
//     answers its requester itself with a command 5 at once, 0x50657bc4, and the slave's answer, command 4, frees the
//     buffer, 0x50658d43); 6, the card's power off (logsec operation 1, FILECLBK's sdmem code 0x12), no data: the
//     slave's sdmem runs operation 1 even with no card in the slot (0x5067ad42) and ends it with status 0
//     (0x5067b927, I: the slave runs the master's sdmem), the master's handling of the answer clears its own records
//     and buffers (0x50657cc9). Any other command (8, 9, 15, 16, 18: their blockers in 4.8.32), a buffer the master's
//     table does not hold, or a transfer outside a buffer stops the session. 8 and 9 (4.8.33) stop with their gates
//     named: the master sends 8, the speed class control (sdmem operation 9, CMD20), only for a card whose SCR has
//     bit 32 (CMD20 support) in the drive's record, or from the debug shell's "scc" with no check, and the function
//     byte it passes stays in the master (the message carries no pointer); it sends 9 (operation 10) only where the
//     record's byte +336 is not 0, and the slave's work there turns on its own SD host's state (0x50677662) and job 24
//     (0x5067d42e). Both gates are the slave card's records the master copies in from the card information, which
//     the lab gives as its first slot's (above): the lab's cards have neither, so no session sends 8 or 9 (X)
// The rest is the firmware's: the requests, the master's buffer cache, the waits, the answers' handling, and above
// them the FAT, DCF and REC_FILE layers on drive 1.
import { FirmwareError, ISR_CALLER, ISR_SP, disasm, runtime, where } from './hle.mjs';
import * as K from './kernel.mjs';
import { A } from '../fw/model.mjs';

export class SlaveFileError extends FirmwareError {}

const SECTOR = 512, CARD_INFO_BYTES = SECTOR, PAGE = 4096;
const REQUEST = 0x81, ANSWER = 1, STATUS_OK = 0;
// (docs/hle-gaps/4.8.md 4.8.32: 10 and 11 answered as 1, 4 as 3, 6 the card's power off with no data)
const READS = new Set([2, 12, 13]), WRITES = new Set([3, 4, 14]), CARD_INFO = new Set([1, 10, 11]), POWER_OFF = 6;
// (4.8.33) the speed class control and command 9, each refused with its gate in the drive's record (card_fs.slave_file
// gates: the record's SCR bytes 0..3 at +40, the SCR's bit 32 bit 0 of their top byte, 0x5067baf6..0x5067baff; the
// byte +336, 0x5067877b)
const SCC = 8, REMOUNT = 9;
// an entry of the master's buffer table (0x506568c2 by +0; the fields as its debug dump names them, 0x507744a3 "buf_id
// valid ori_len lba len cmd seq_id is_cache", X: +4 the slave address of each read and write, +8 the buffer's sectors,
// 1024, 8192 or 51200, the id spaces 0x00, 0x80 and 0xc0 the small, mid and large buffers)
const BUFFER = { id: 0, addr: 4, sectors: 8 };
// the answer's 16 bytes, in the lab's own page beside its callers (src/lab/hle.mjs CALLER, src/lab/display.mjs
// TASK_CALLERS, src/lab/cpu2.mjs AFTER2), not in its scratch ring: a lab request's message there, which FILECLBK reads
// beyond its 16 bytes (+28, +32: the queue it sends the mount's notifications to, 0x5063f6b9), must not have an answer
// after it (X: an answer allocated there was read as the queue 0x10101, whose second send blocked FILECLBK)
const ANSWER_AT = A(0xA2100700);
const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join(' ');

export class SlaveFile {
  // storage: the session's Storage (its second slot's card and the first slot's); f: card_fs.slave_file
  constructor(storage, f) {
    this.storage = storage; this.lab = storage.lab; this.f = f;
    this.pages = new Map();        // the slave's memory, as far as the CCI transfers and the slave's work touch it
    this.pending = [];             // the answers and the CCI callbacks due at the next idle point
    this.requests = [];            // [command, LBA, sectors, buffer id] of every request answered
    this.transfers = [0, 0];       // the CCI transfers from and to the slave
    this.answer = null;            // the answer's message (ANSWER_AT), written before each call of the handler
    this.refused = null;           // [command, the message's 16 bytes] of a request that stopped the session
  }
  install() {
    const lab = this.lab, f = this.f;
    this.answer = ANSWER_AT;
    lab.hook(f.send, (h, r) => {
      if (r.mdr >>> 0 !== runtime(f.send_ret)) return lab.passthrough(r);
      return this._request(h, r);
    }, 'S-SASICFILE');
    for (const [fn, ret, out] of [[f.cci.write, f.cci.write_ret, true], [f.cci.read, f.cci.read_ret, false]]) {
      lab.hook(fn, (h, r) => {
        if (r.mdr >>> 0 !== runtime(ret)) return lab.passthrough(r);
        return this._transfer(h, r, out);
      }, `S-SASICFILE (CCI ${out ? 'write' : 'read'})`);
    }
    lab.lt.idle_steps.push(() => this.idle_step());
    return this;
  }
  // the lab task's idle point: the answers and the callbacks due, in interrupt context
  idle_step() {
    if (!this.pending.length) return false;
    K.in_interrupt(this.lab.lt, () => { for (const done of this.pending.splice(0)) done(); });
    return 'ready';
  }
  _request(h, r) {
    const lab = this.lab, sim = lab.sim, m = sim.read(r.a0 >>> 0, 16);
    if (m[0] !== REQUEST) throw new SlaveFileError(`S-SASICFILE: a message ${hex(m)} from ${where(r.mdr)}, not file_cci_com's request 0x${REQUEST.toString(16)}`);
    const cmd = m[1], buf = m[4], n = m[8] | m[9] << 8, lba = (m[12] | m[13] << 8 | m[14] << 16 | m[15] << 24) >>> 0;
    const card = this.storage.second?.card;
    if (!card?.present && cmd !== POWER_OFF) throw new SlaveFileError(`S-SASICFILE: command ${cmd} with no card in the second slot`);
    if (cmd === POWER_OFF) { /* the slave's sdmem powers its card off and clears its records: no data (see the head) */ }
    else if (CARD_INFO.has(cmd)) this._write(this.f.card_info, this._card_info(card));
    else if (READS.has(cmd)) this._write(this._buffer(buf, n, cmd), card.read(lba, n));
    else if (WRITES.has(cmd)) {
      const data = this._read(this._buffer(buf, n, cmd), n * SECTOR);
      for (let i = 0; i < n; i++) card.writeSector(lba + i, data.subarray(SECTOR * i, SECTOR * (i + 1)));
    } else {
      this.refused = [cmd, Array.from(m)];
      throw new SlaveFileError(`S-SASICFILE: command ${cmd} (${hex(m)}) from ${where(r.mdr)}: not modelled${this._gate(cmd, m[2])}`);
    }
    this.requests.push([cmd, lba, n, buf]);
    const answer = Uint8Array.from(m);
    answer[0] = ANSWER; answer[5] = STATUS_OK;
    this.pending.push(() => {
      sim.write(this.answer, answer);
      lab.calls(this.f.reply, { a0: this.answer }, ISR_SP, ISR_CALLER, 2000000);
    });
    return h.finish(r, { d0: 0 });
  }
  _transfer(h, r, out) {
    const lab = this.lab, sim = lab.sim, a = r.a0 >>> 0;
    const master = sim.u32(a) >>> 0, slave = sim.u32(a + 4) >>> 0, n = sim.u32(a + 8) >>> 0, cb = sim.u32(a + 12) >>> 0, arg = sim.u32(a + 16) >>> 0;
    if (!this._inside(slave, n)) throw new SlaveFileError(`S-SASICFILE: a CCI ${out ? 'write to' : 'read from'} the slave's ${h8(slave)} (${n} bytes) from ${where(r.mdr)}: not the card information nor a buffer of the master's table`);
    // (the master's buffer is a bus address: MM's pool of a High Res Shot's file, past the DRAM, is on the bus alone, as
    // for the SD host's DMA in storage.mjs)
    const dma = sim.m?.devices.bus, bus = dma?.backs(master) && dma.span(master, n) ? dma : null;
    if (!out) (bus ?? sim).write(master, this._read(slave, n));
    else if (bus) { const b = new Uint8Array(n); bus.read(master, b); this._write(slave, b); }
    else this._write(slave, sim.read(master, n));
    this.transfers[out ? 1 : 0] += 1;
    this.pending.push(() => lab.calls(disasm(cb), { a0: arg, d0: 0 }, ISR_SP, ISR_CALLER, 2000000));
    return h.finish(r, { d0: 0 });
  }
  // why 8 and 9 are not answered, with the state of their gate in the master's record of the drive (see the head)
  _gate(cmd, drive) {
    const sim = this.lab.sim, [[base, size]] = this.f.sdmem, rec = base + size * drive, g = this.f.gates;
    if (cmd === SCC) {
      const bit = sim.read(rec + g.scc[1] + 3, 1)[0] & 1;
      return ` (the speed class control, CMD20: the function byte stays in the master and the slave's answer is not read; drive ${drive}'s record has the SCR's CMD20 support bit ${bit ? 'set' : 'clear, so only the debug shell\'s "scc" sends it'}; docs/hle-gaps/4.8.md 4.8.33)`;
    }
    if (cmd === REMOUNT) {
      const flag = sim.read(rec + g.remount[1], 1)[0];
      return ` (sdmem operation 10: sent where drive ${drive}'s record's byte +${g.remount[1]} is not 0, here ${flag}; the slave's work turns on its own SD host's state and job 24; docs/hle-gaps/4.8.md 4.8.33)`;
    }
    return '';
  }
  // the slave's card information: the master's sdmem records of its first slot's card (see the head)
  _card_info(card) {
    const first = this.storage.card;
    if (!first?.present || !this.storage.mounted) throw new SlaveFileError('S-SASICFILE: the slave\'s card information with the first slot empty or unmounted: not modelled (the lab takes it from the first slot\'s card)');
    if (first.sectors !== card.sectors) throw new SlaveFileError(`S-SASICFILE: the slave's card information for a card of ${card.sectors} sectors, the first slot's has ${first.sectors}: not modelled (the lab takes it from the first slot's card, whose registers are the second's only at the same capacity)`);
    const out = new Uint8Array(CARD_INFO_BYTES);
    let at = 0;
    for (const [base, size] of this.f.sdmem) { out.set(this.lab.sim.read(base, size), at); at += size; }
    return out;
  }
  // the master's buffer table: [id, the slave address, its sectors] of each entry (BUFFER's fields)
  _entries() {
    const sim = this.lab.sim, { table, count, size } = this.f.buffers;
    return Array.from({ length: count }, (_, k) => {
      const e = table + size * k;
      return [sim.read(e + BUFFER.id, 1)[0], sim.u32(e + BUFFER.addr) >>> 0, sim.u32(e + BUFFER.sectors) >>> 0];
    });
  }
  // a slave buffer's address by its id in the master's table, checked to hold the request's n sectors
  _buffer(id, n, cmd) {
    const e = this._entries().find(([b]) => b === id);
    if (!e || n > e[2]) throw new SlaveFileError(`S-SASICFILE: command ${cmd} names the slave buffer ${id} for ${n} sectors: ${e ? `it holds ${e[2]}` : 'the master\'s table holds no such buffer'}`);
    return e[1];
  }
  _inside(slave, n) {
    if (slave === this.f.card_info && n <= CARD_INFO_BYTES) return true;
    return this._entries().some(([, at, sectors]) => slave >= at && slave + n <= at + sectors * SECTOR);
  }
  _write(addr, bytes) {
    for (let i = 0; i < bytes.length;) {
      const p = Math.floor((addr + i) / PAGE), o = (addr + i) % PAGE, k = Math.min(PAGE - o, bytes.length - i);
      let page = this.pages.get(p);
      if (!page) this.pages.set(p, (page = new Uint8Array(PAGE)));
      page.set(bytes.subarray(i, i + k), o);
      i += k;
    }
  }
  _read(addr, n) {
    const out = new Uint8Array(n);
    for (let i = 0; i < n;) {
      const p = Math.floor((addr + i) / PAGE), o = (addr + i) % PAGE, k = Math.min(PAGE - o, n - i), page = this.pages.get(p);
      if (page) out.set(page.subarray(o, o + k), i);
      i += k;
    }
    return out;
  }
}
