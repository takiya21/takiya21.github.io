// ギターの音をその場で合成する(Karplus-Strong法)
let ctx, voices = [];
const buffers = new Map();

function bufferOf(midi) {
  if (!buffers.has(midi)) {
    const rate = ctx.sampleRate, freq = 440 * 2 ** ((midi - 69) / 12), period = Math.round(rate / freq - 0.5);
    const buffer = ctx.createBuffer(1, rate * 2, rate), d = buffer.getChannelData(0);
    let low = 0, mean = 0;
    for (let i = 0; i < period; i++) { low = low * 0.5 + (Math.random() * 2 - 1) * 0.5; d[i] = low; mean += low / period; }
    for (let i = 0; i < period; i++) d[i] -= mean;
    for (let i = period; i < d.length; i++) d[i] = 0.498 * (d[i - period] + (i > period ? d[i - period - 1] : 0));
    buffers.set(midi, { buffer, tune: freq / (rate / (period + 0.5)) });
  }
  return buffers.get(midi);
}

/** 音を出す入り口。伴奏と共用する */
export async function audio() {
  ctx ??= new AudioContext();
  await ctx.resume();
  return ctx;
}

/** 音(MIDIの番号)を gap 秒ずつずらして鳴らす。前に鳴っていた音は止める */
export async function pluck(midis, gap = 0) {
  await audio();
  for (const v of voices) v.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
  voices = midis.map((midi, i) => {
    const src = ctx.createBufferSource(), gain = ctx.createGain(), { buffer, tune } = bufferOf(midi);
    src.buffer = buffer; src.playbackRate.value = tune; gain.gain.value = midis.length > 1 ? 0.28 : 0.7;
    src.connect(gain).connect(ctx.destination); src.start(ctx.currentTime + i * gap);
    return gain;
  });
}
