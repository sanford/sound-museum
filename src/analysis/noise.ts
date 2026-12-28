import { LASER, renderBurst, renderCrackle, renderExplosion, renderRumble, type BurstParams, type CrackleParams, type ExplosionParams, type RumbleParams } from '../engines/noise.ts';
import { renderFlap, renderFlutter, type FlapParams, type FlutterParams } from '../engines/flutter.ts';
import { clampTo, count, dial, frames, hz, play, rough, seconds, times, type Explain, type Step } from './kit.ts';

const COIN = 'Imagine flipping a coin, over and over.';
const FAST = 9000; // coin flips a second that already sound like a hiss
const texture = (rate: number) => (rate > FAST ? 'hiss' : rate > 2500 ? 'rough, gritty noise' : 'crackle');

export const explainBurst: Explain<BurstParams> = (p, clock) => {
  const full = renderBurst(p, 30 * clock).length / clock;
  const rate = clock / (49 + 8 * p.startDelay);
  const steps: Step[] = [{
    title: 'Start by flipping a coin',
    text: `${COIN} Heads, push the speaker out. Tails, let it rest. Do that ${hz(rate)} and you get a ${texture(rate)}. There’s no pattern for your ear to find, and that’s what noise is.`,
    picture: { close: (clock / rate) * 60 }, render: play(renderBurst, { ...p, fade: 0, delayStep: 0 }, 0.6),
  }];
  if (p.delayStep) steps.push({
    title: 'Get slower and slower',
    text: `Every ${count(p.count)} flips, wait a little longer between them. The hiss gets rougher and deeper, as if it were running out of power.`,
    picture: 'whole', render: play(renderBurst, { ...p, fade: 0 }, full),
  });
  steps.push({ title: 'Fade it out', text: `At the same time, make each push a little smaller. ${p.delayStep ? 'Fast and loud at first, then slow and soft' : 'Loud at first, then soft'}: zap! Left alone, it lasts ${seconds(full)}.`, picture: 'whole', render: play(renderBurst, p) });
  return {
    gist: `random noise that fades${p.delayStep ? ' and slows down' : ''}`,
    how: `The program flips a coin thousands of times a second and pushes the speaker out for every heads.${p.delayStep ? ' The flips slow down and the pushes shrink.' : ' The pushes shrink as it goes.'}`, steps,
    tries: [
      { text: 'Make a tiny laser. Raise “Fade per step” to 8.', set: { fade: p.fade === 8 ? 16 : 8 } },
      { text: 'Turn it into a gust of wind. Set “Delay change” to 0 so it never slows down.', set: { delayStep: p.delayStep ? 0 : 1 } },
    ],
  };
};

export const explainCrackle: Explain<CrackleParams> = (p, clock) => {
  const rate = (delay: number) => clock / (43 + 6 * delay);
  const down = p.delayStep > 0;
  const end = !p.delayStep ? p.startDelay : down ? 255 : 1;
  const middle = Math.round(Math.sqrt(p.startDelay * end));
  const length = renderCrackle(p, 30 * clock).length / clock;
  const steps: Step[] = [{
    title: 'Start by flipping a coin',
    text: `${COIN} Heads, the speaker flips to its other side: out if it was in, and in if it was out. Tails, it stays where it is. At ${rate(middle) > 1000 ? 'thousands' : 'hundreds'} of flips a second, the switches blur into a ${texture(rate(middle))}.`,
    picture: { close: (clock / rate(middle)) * 50 }, render: play(renderCrackle, { ...p, startDelay: middle, delayStep: 0 }, 0.6),
  }];
  if (p.delayStep) steps.push({
    title: 'Change the speed',
    text: 'Wait longer between flips and the hiss breaks up into separate crackles. Wait less and the crackles close up into a hiss. Find the place where one turns into the other.',
    ...dial('Wait between flips', Math.min(p.startDelay, end), Math.max(p.startDelay, end), middle, (v) => ({
      note: `${rough(rate(v))} flips a second`, picture: { close: (clock / rate(middle)) * 50 }, render: play(renderCrackle, { ...p, startDelay: v, delayStep: 0 }, 0.6),
    })),
  }, {
    title: down ? 'Slow down' : 'Speed up',
    text: `Now let the program move the slider. The flips come ${hz(rate(p.startDelay))} at first, and ${hz(rate(end))} by the end. ${down ? 'So it begins as a hiss and crumbles into a slow crackle, like something breaking apart.' : 'So it begins as a slow crackle and closes up into a hiss, like something coming together.'} It takes ${seconds(length)}.`,
    picture: 'whole', render: play(renderCrackle, p),
  });
  else steps[0].render = play(renderCrackle, p);
  return {
    gist: down ? 'random clicks that start as a hiss and slow down' : p.delayStep ? 'random clicks that speed up into a hiss' : 'a steady crackle',
    how: `The program flips a coin over and over. Heads, the speaker flips to its other side: out if it was in, and in if it was out. Tails, it stays where it is.${p.delayStep ? ` The flips get ${down ? 'slower and slower' : 'faster and faster'}.` : ''}`, steps,
    tries: [
      { text: `Run it the other way. ${down ? 'Start with a long delay and make “Delay change” negative.' : 'Start with a short delay and make “Delay change” positive.'}`, set: down ? { startDelay: 200, delayStep: -Math.max(1, p.delayStep) } : { startDelay: 1, delayStep: Math.max(1, -p.delayStep) } },
      { text: 'Stretch it into popcorn. Raise “Flips per step”.', set: { count: clampTo(p.count * 6, 1, 128) === p.count ? 12 : clampTo(p.count * 6, 1, 128) } },
    ],
  };
};

export const explainRumble: Explain<RumbleParams> = (p, clock) => {
  const steps: Step[] = [];
  const still: RumbleParams = { ...p, randomSpeed: 0, slows: 0, hold: 8 };
  const quick = p.speed >= 60;
  steps.push({
    title: 'Pick a place and go there',
    text: 'The program picks a random spot, slides the speaker over to it, then picks another. With big, fast slides like these, you hear a hiss.',
    picture: { close: clock * 0.012 }, render: play(renderRumble, { ...still, speed: Math.max(p.speed, 128) }),
  });
  if (!quick) steps.push({
    title: 'Slow the slides down', text: 'Now take smaller steps on the way. Move the slider down and listen to the hiss drain out.',
    ...dial('Size of each step', p.speed, 128, 40, (v) => ({ note: v > 60 ? 'a hiss' : v > 15 ? 'a roar' : 'a rumble', picture: { close: clock * 0.03 }, render: play(renderRumble, { ...still, speed: v }) })),
  }, { title: 'Go there slowly', text: `The real sound uses the smallest steps on that slider, size ${p.speed}. The speaker can’t wiggle quickly any more, so the hiss disappears and only a deep rumble is left. It’s like hearing a party through a wall.`, picture: { close: clock * 0.06 }, render: play(renderRumble, still) });
  if (p.randomSpeed) steps.push({ title: 'Mix fast and slow', text: 'Roll the dice for the speed of every slide too. Some are quick and hissy, some are slow and rumbly. The mix sounds rough and natural, like fire or falling rocks.', picture: { close: clock * 0.05 }, render: play(renderRumble, { ...p, slows: 0, hold: 8 }) });
  if (p.slows) {
    const length = renderRumble(p, 30 * clock, clock).length / clock;
    steps.push({ title: 'Run out of energy', text: `Every so often, the program takes away 1/${2 ** p.slowShift} of the speed. The slides get lazier and the sound gets deeper, until it’s too slow to go on. Real explosions do this too: a sharp crack first, then a rumble rolling away. This one takes ${seconds(length)}.`, picture: 'whole', render: play(renderRumble, p) });
  } else steps[steps.length - 1] = { ...steps[steps.length - 1], text: `${steps[steps.length - 1].text} It keeps going until the game asks for another sound.`, render: play(renderRumble, p) };
  return {
    gist: p.slows ? 'random noise that slows down until it stops' : quick ? 'a steady, random roar' : 'a deep, steady rumble',
    how: `The speaker slides to one random spot after another.${p.slows ? ' The slides get slower and slower, so a roar sinks into a rumble.' : ''}`, steps,
    tries: [
      p.slows ? { text: 'Make it enormous. Raise “Slow-down interval” so it takes longer to die away.', set: { segment: p.segment >= 3000 ? 600 : 3500 } } : { text: 'Hit the gas. Raise “Speed” and listen to the roar brighten.', set: { speed: p.speed > 12 ? 2 : 24 } },
      p.slows ? { text: 'Make it far away. Bring “Explosion speed” down to 40.'.replace('Explosion speed', 'Speed'), set: { speed: p.speed === 40 ? 20 : 40 } } : { text: 'Switch off the engine. Turn on “Die away”.', set: { slows: 1, speed: 60 } },
    ],
  };
};

export const explainExplosion: Explain<ExplosionParams> = (p, clock) => {
  const blast: RumbleParams = { speed: p.speed, randomSpeed: 1, slows: 1, segment: p.segment, slowShift: p.slowShift, hold: 20, seed: p.seed };
  const steps: Step[] = [];
  if (p.laserFrames) steps.push({ title: 'A flash of laser', text: `First comes ${frames(p.laserFrames)} of noise: a computer flipping a coin, thousands of times a second, and pushing the speaker out for every heads.`, picture: 'whole', render: play(renderBurst, { ...LASER, seed: p.seed }, p.laserFrames / 60.096) });
  if (p.zaps) steps.push({
    title: `${p.laserFrames ? 'Then crackle' : 'Crackle'}, ${times(p.zaps)}`,
    text: `Each crackle is a run of coin flips. Heads, the speaker flips to its other side: out if it was in, and in if it was out. Tails, it stays where it is. The flips slow down, so a hiss turns into a slow crackle. ${p.zaps > 1 ? `The next crackle cuts in after ${frames(p.zapFrames)}, before that one can finish.` : ''}`,
    picture: 'whole', render: play(renderExplosion, { ...p, laserFrames: 0, blasts: 1 }, (p.zaps * p.zapFrames) / 60.096),
  });
  steps.push({ title: 'The big one', text: `The explosion works differently. The speaker slides to one random spot after another, and the slides get slower and slower. It starts as a roar and sinks into a rumble.`, picture: 'whole', render: play(renderRumble, blast) });
  if (p.laserFrames || p.zaps || p.blasts > 1) steps.push({
    title: 'Put it together',
    text: `Play the parts one after another, each cutting off the last.${p.blasts > 1 ? ` The explosion starts ${times(p.blasts)}, ${frames(p.blastFrames)} apart, and only the last one gets to finish.` : ''} The sound board can only make one sound at a time, so a big moment has to be built from small ones in a hurry.`,
    picture: 'whole', render: play(renderExplosion, p),
  });
  else steps[steps.length - 1].render = play(renderExplosion, p);
  return {
    gist: 'crackles and an explosion', steps,
    tries: [
      { text: 'Light a string of firecrackers. Raise “Zaps” to 20.', set: { zaps: p.zaps === 20 ? 10 : 20 } },
      { text: 'Make it a much bigger bang. Raise “Slow-down interval” to 3,500.', set: { segment: p.segment === 3500 ? 2000 : 3500 } },
    ],
  };
};

const flips = (delay: number, clock: number) => clock / (140 + 48 * delay);
const gets = (step: number) => (step > 0 ? 'louder' : 'quieter');
const moves = (step: number) => (step > 0 ? ' The flips slow down a little as well.' : step < 0 ? ' The flips speed up a little as well.' : '');

export const explainFlutter: Explain<FlutterParams> = (p, clock) => ({
  gist: `a quick burst of random clicks that gets ${gets(p.levelStep)}`,
  steps: [
    { title: 'Start by flipping a coin', text: `${COIN} Heads, push the speaker out. Tails, let it rest. At ${hz(flips(p.delay, clock))}, that makes a soft, rustling crackle.`, picture: { close: (clock / flips(p.delay, clock)) * 50 }, render: play(renderFlutter, { ...p, level: 200, levelStep: 1, count: 1e6, delayStep: 0 }, 0.6) },
    { title: p.levelStep > 0 ? 'Let it swell' : 'Let it fade', text: `Make each push a little ${p.levelStep > 0 ? 'bigger' : 'smaller'} as it goes, so it gets ${gets(p.levelStep)}. We’ve stretched it out here so you can hear it happen.`, picture: 'whole', render: play(renderFlutter, { ...p, count: p.count * 10 }, 3) },
    { title: 'Keep it very short', text: `Now do it in a hurry, and stop after only ${seconds(renderFlutter(p, 30 * clock).length / clock)}.${moves(p.delayStep)} Short bursts of noise are all around you: footsteps, rustling leaves, the flick of a wing.`, picture: 'whole', render: play(renderFlutter, p) },
  ],
  tries: [
    { text: 'Give the bird enormous feathers. Raise “Samples per step” to 60.', set: { count: p.count === 60 ? 30 : 60 } },
    { text: 'Make something heavier. Raise “Starting delay” to 60.', set: { delay: p.delay === 60 ? 100 : 60 } },
  ],
});

export const explainFlap: Explain<FlapParams> = (p, clock) => {
  const second: FlutterParams = { delay: p.delay2, delayStep: p.delayStep2, level: p.level2, levelStep: p.levelStep2, count: p.count2, seed: p.seed };
  const swell: FlutterParams = { delay: p.delay, delayStep: p.delayStep, level: p.level, levelStep: p.levelStep, count: p.count, seed: p.seed };
  const long = (x: FlutterParams) => seconds(renderFlutter(x, 30 * clock).length / clock);
  return {
    gist: 'two quick bursts of random clicks, one swelling and one fading',
    steps: [
      { title: 'The wing pushes', text: `${COIN} Heads, push the speaker out. Tails, let it rest. The pushes get bigger as they go, so this burst swells for ${long(swell)}.${moves(p.delayStep)}`, picture: 'whole', render: play(renderFlutter, swell) },
      { title: 'The air rushes past', text: `The second burst flips its coin much faster, so it sounds more like a hiss. It starts loud and fades away in ${long(second)}.${moves(p.delayStep2)}`, picture: 'whole', render: play(renderFlutter, second) },
      { title: 'Whoosh!', text: 'Play one straight after the other. A slow swell, then a quick fading hiss, and your brain fills in the wing.', picture: 'whole', render: play(renderFlap, p) },
    ],
    tries: [
      { text: 'Flap like a dragon. Raise both “samples” sliders to 40.', set: { count: p.count === 40 ? 60 : 40, count2: 40 } },
      { text: 'Flap like a hummingbird. Bring “Swell samples” down to 1 and “Fade samples” to 4.', set: { count: 1, count2: 4 } },
    ],
  };
};
