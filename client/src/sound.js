let ctx = null;

// Asli mp3 chahiye toh yahan naam likho, jaise "/notification.mp3" (neeche guide hai)
const SOUND_FILE = "/notification.mp3";

function getCtx() {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  return ctx;
}

// Browser ko batao ki user ne page use kiya, tab awaaz ki ijaazat milti hai
const unlock = () => {
  const c = getCtx();
  if (c && c.state === "suspended") c.resume();
};
["click", "keydown", "touchstart"].forEach((e) =>
  window.addEventListener(e, unlock, { passive: true })
);

function note(c, freq, start, dur, vol) {
  const osc = c.createOscillator();
  const osc2 = c.createOscillator();
  const gain = c.createGain();
  const overtone = c.createGain();

  osc.type = "sine";
  osc.frequency.value = freq;
  osc2.type = "sine";
  osc2.frequency.value = freq * 2.01;
  overtone.gain.value = 0.3;

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(vol, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

  osc.connect(gain);
  osc2.connect(overtone);
  overtone.connect(gain);
  gain.connect(c.destination);

  osc.start(start);
  osc2.start(start);
  osc.stop(start + dur + 0.05);
  osc2.stop(start + dur + 0.05);
}

function synth(kind) {
  const c = getCtx();
  if (!c) return;
  Promise.resolve(c.resume ? c.resume() : null).then(() => {
    const t = c.currentTime + 0.03;
    if (kind === "soft") {
      note(c, 987.77, t, 0.2, 0.18);
      note(c, 1318.5, t + 0.09, 0.28, 0.16);
    } else {
      note(c, 1174.66, t, 0.55, 0.26);
      note(c, 1567.98, t + 0.17, 0.7, 0.26);
      note(c, 1174.66, t + 0.7, 0.55, 0.22);
      note(c, 1567.98, t + 0.87, 1.0, 0.24);
    }
  });
}

export function playMessageSound(kind = "full") {
  if (SOUND_FILE) {
    const a = new Audio(SOUND_FILE);
    a.volume = kind === "soft" ? 0.5 : 1;
    a.play().catch(() => synth(kind));
    return;
  }
  synth(kind);
}