const KEY = 'app193.sound';

export function isSoundEnabled() {
  try {
    return localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
}

export function setSoundEnabled(enabled) {
  try {
    localStorage.setItem(KEY, enabled ? 'on' : 'off');
  } catch {
    /* sem armazenamento: o aviso sonoro só vale nesta sessão */
  }
}

let audioContext = null;

/** Dois toques curtos para avisar de nova ocorrência. Precisa ter sido ativado por um clique. */
export function beep() {
  if (!isSoundEnabled()) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioContext = audioContext || new Ctx();
    [0, 0.25].forEach((delay) => {
      const osc = audioContext.createOscillator();
      const gain = audioContext.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.value = 0.15;
      osc.connect(gain);
      gain.connect(audioContext.destination);
      osc.start(audioContext.currentTime + delay);
      osc.stop(audioContext.currentTime + delay + 0.18);
    });
  } catch {
    /* navegador bloqueou o áudio */
  }
}
