/** The rate that recordings are read at. */
export const RECORDING_RATE = 48000;

/** Lines from Sinistar, recorded again for the museum by our own actor. */
export const LINES: [text: string, file: string][] = [
  ['Beware! I live!', 'beware-i-live'], ['I hunger!', 'i-hunger'], ['Run, coward!', 'run-coward'],
  ['Beware, coward!', 'beware-coward'], ['I am Sinistar!', 'i-am-sinistar'], ['Run! Run! Run!', 'run-run-run'],
];

/** Read any sound file the browser understands, as a single channel. */
export async function readRecording(blob: Blob): Promise<Float32Array<ArrayBuffer>> {
  const buffer = await new OfflineAudioContext(1, 1, RECORDING_RATE).decodeAudioData(await blob.arrayBuffer());
  const mono = new Float32Array(buffer.length);
  for (let c = 0; c < buffer.numberOfChannels; c++) buffer.getChannelData(c).forEach((v, i) => { mono[i] += v / buffer.numberOfChannels; });
  return mono;
}

/** Fetch one of the lines. */
export async function loadRecording(file: string): Promise<Float32Array<ArrayBuffer>> {
  const reply = await fetch(`${import.meta.env.BASE_URL}speech/${file}.mp3`);
  if (!reply.ok) throw new Error(`${file} did not load`);
  return readRecording(await reply.blob());
}
