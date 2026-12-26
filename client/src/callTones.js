// ghanti ki awaaz (koi audio file nahi chahiye, browser khud banata hai)
let ctx = null;
let timer = null;

const ac = () => {
  ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
};

const beep = (freq, dur, vol = 0.15, when = 0) => {
  try {
    const c = ac();
    const o = c.createOscillator();
    const g = c.createGain();
    const t = c.currentTime + when;
    o.type = "sine";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  } catch {
    /* ignore */
  }
};

function stop() {
  clearInterval(timer);
  timer = null;
}

function loop(fn, every) {
  stop();
  fn();
  timer = setInterval(fn, every);
}

export const tones = {
  // call aa rahi hai
  ringtone: () =>
    loop(() => {
      beep(880, 0.18, 0.2, 0);
      beep(660, 0.18, 0.2, 0.22);
      beep(880, 0.18, 0.2, 0.6);
      beep(660, 0.18, 0.2, 0.82);
    }, 2200),
  // call laga rahe hain
  ringback: () => loop(() => beep(440, 0.9, 0.1, 0), 3000),
  stop,
  // call khatam
  end: () => {
    beep(480, 0.15, 0.12, 0);
    beep(380, 0.25, 0.12, 0.18);
  },
};