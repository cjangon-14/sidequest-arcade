import { read, write } from "./storage.js";

let context = null;

export const soundEnabled = () => read("sound", true);

export function setSound(on) {
  write("sound", on);
  if (on) play([[660, 0.08], [880, 0.12]]);
}

/**
 * Play a short sequence of notes: [[frequency, seconds], ...].
 * Stays silent until the visitor has interacted with the page.
 */
export function play(notes, { type = "square", volume = 0.06 } = {}) {
  if (!soundEnabled()) return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  try {
    context ??= new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === "suspended") context.resume();
    let at = context.currentTime;
    for (const [frequency, length] of notes) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(volume, at);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + length);
      at += length * 0.8;
    }
  } catch { /* audio not available */ }
}

// Shared cues, so every game wins and loses in the same voice.
export const cues = {
  win: () => play([[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.25]]),
  lose: () => play([[392, 0.14], [330, 0.14], [262, 0.3]]),
  draw: () => play([[440, 0.12], [440, 0.2]]),
  tap: () => play([[520, 0.05]]),
};
