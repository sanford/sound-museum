/** A program as the end of an address. The whole program is in the link, so there is nothing to upload. */
const MARK = '#p=';
/** The longest program a link may hold. A few letters can unpack to a great many. */
export const LONGEST_PROGRAM = 100_000;

async function through(bytes: Uint8Array<ArrayBuffer>, change: CompressionStream | DecompressionStream, most = Infinity): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([bytes]).stream().pipeThrough(change).getReader(), parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) { void reader.cancel(); throw new Error('too long'); }
    parts.push(value as Uint8Array<ArrayBuffer>);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

export async function toLink(code: string): Promise<string> {
  const packed = await through(new TextEncoder().encode(code), new CompressionStream('deflate-raw'));
  let text = '';
  for (const b of packed) text += String.fromCharCode(b);
  return MARK + btoa(text).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export const isLink = (hash: string) => hash.startsWith(MARK);
/** The program in a link, or undefined if the link is damaged. */
export async function fromLink(hash: string): Promise<string | undefined> {
  try {
    const text = atob(hash.slice(MARK.length).replaceAll('-', '+').replaceAll('_', '/'));
    const code = new TextDecoder('utf-8', { fatal: true }).decode(await through(Uint8Array.from(text, (c) => c.charCodeAt(0)), new DecompressionStream('deflate-raw'), LONGEST_PROGRAM));
    return code.trim() ? code : undefined;
  } catch { return undefined; }
}
