/**
 * The HC-55516 speech chip, which gives Sinistar its voice. It stores sound as single bits: each
 * one nudges the output up or down. When three bits in a row agree, the nudges start to grow, so
 * loud speech can move fast and quiet speech stays smooth. This is called continuously variable
 * slope delta modulation, or CVSD.
 *
 * The numbers follow the chip's own registers, as worked out for the MAME emulator:
 * a 10-bit output from -512 to 511, and a 12-bit loudness whose top six bits set the nudge.
 */
export class SpeechChip {
  /** The output, from -512 to 511. */
  level = 0;
  loudness = 63;
  private last = 0;

  /** Take one bit. A 1 moves the output down, and a 0 moves it up. */
  step(bit: number): number {
    // Near the limits the chip ignores bits that push further out.
    if (bit ? this.level <= -384 : this.level >= 384) {
      this.last = ((this.last << 1) | bit) & 7;
      return this.level;
    }
    this.last = ((this.last << 1) | bit) & 7;
    const steady = this.last === 0 || this.last === 7;
    this.loudness += (steady ? 63 : 0) - (this.loudness >> 6);
    this.level -= this.level >> 4; // always sinking back towards the middle
    if (bit ? this.level > -384 : this.level < 384) this.level += (bit ? -1 : 1) * Math.max(2, this.loudness >> 6);
    return this.level;
  }
}

/** How much of the chip's range to use. Louder than this, a voice moves faster than the nudges can follow. */
export const VOLUME = 0.35;

/** Turn sound (-1 to 1, one number per bit) into bits, by always nudging the chip towards it. */
export function encode(sound: ArrayLike<number>, volume = VOLUME): Uint8Array<ArrayBuffer> {
  const chip = new SpeechChip();
  return Uint8Array.from({ length: sound.length }, (_, i) => {
    const bit = chip.level > sound[i] * 384 * volume ? 1 : 0;
    chip.step(bit);
    return bit;
  });
}

/** Sinistar's program sends a bit every 56 ticks, and takes 14 more to fetch each new byte. */
export const BIT_TICKS = 56;
export const BYTE_TICKS = 14;
export const bitsPerSecond = (clock: number, ticks = BIT_TICKS) => clock / (ticks + BYTE_TICKS / 8);

/** Eight bits to a byte, lowest first, as in the game. */
export function pack(bits: ArrayLike<number>): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(Math.ceil(bits.length / 8));
  for (let i = 0; i < bits.length; i++) out[i >> 3] |= bits[i] << (i & 7);
  return out;
}
export const unpack = (bytes: ArrayLike<number>) => Uint8Array.from({ length: bytes.length * 8 }, (_, i) => (bytes[i >> 3] >> (i & 7)) & 1);
