/**
 * POS Success Beep - Web Audio API implementation
 * Generates a pleasant "success" beep sound for barcode scans
 * Works across USB/Bluetooth/camera scanners
 */

let audioContext = null;

/**
 * Initialize or resume the AudioContext
 * Must be called from a user interaction (click, keydown, etc.)
 */
export const initAudioContext = () => {
  if (typeof window === "undefined") return null;

  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) return null;

  try {
    if (!audioContext) {
      audioContext = new AudioContextConstructor();
    }

    // Resume if suspended (browser autoplay policy)
    if (audioContext.state === "suspended") {
      audioContext.resume().catch((err) => {
        console.warn("[SmartMart POS] AudioContext resume failed:", err.name || err);
      });
    }

    return audioContext;
  } catch (err) {
    console.warn("[SmartMart POS] AudioContext initialization failed:", err.name || err);
    return null;
  }
};

/**
 * Play a success beep sound using Web Audio API
 * @param {Object} options - Beep configuration
 * @param {number} options.frequency - Frequency in Hz (default: 880 - A5)
 * @param {number} options.duration - Duration in seconds (default: 0.09)
 * @param {number} options.volume - Volume 0-1 (default: 0.035)
 * @param {string} options.type - Oscillator type (default: 'sine')
 */
export const playSuccessBeep = async ({
  frequency = 880,
  duration = 0.09,
  volume = 0.035,
  type = "sine"
} = {}) => {
  // Check if sound is enabled in UI store (dynamic import to avoid circular deps)
  let soundEnabled = true;
  try {
    const { useUiStore } = await import("../store/useUiStore");
    soundEnabled = useUiStore.getState().posSoundEnabled;
  } catch {
    // Store not available, proceed anyway
  }
  if (!soundEnabled) return;

  const ctx = initAudioContext();
  if (!ctx || ctx.state !== "running") return;

  try {
    const now = ctx.currentTime;

    // Create oscillator for the beep tone
    const oscillator = ctx.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);

    // Create gain node for volume envelope
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.005); // Quick attack
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration); // Exponential decay

    // Connect and play
    oscillator.connect(gain);
    gain.connect(ctx.destination);

    oscillator.start(now);
    oscillator.stop(now + duration);

    return true;
  } catch (err) {
    console.warn("[SmartMart POS] Beep playback failed:", err.name || err);
    return false;
  }
};

/**
 * Play a double beep (two quick tones) for stronger feedback
 */
export const playDoubleBeep = () => {
  playSuccessBeep({ frequency: 880, duration: 0.06, volume: 0.03 });
  setTimeout(() => {
    playSuccessBeep({ frequency: 1100, duration: 0.06, volume: 0.025 });
  }, 70);
};

/**
 * Play a lower-pitched "error" beep
 */
export const playErrorBeep = () => {
  playSuccessBeep({ frequency: 330, duration: 0.15, volume: 0.04, type: "square" });
};

/**
 * Cleanup audio context (call on page unload if needed)
 */
export const cleanupAudioContext = () => {
  if (audioContext) {
    audioContext.close().catch(() => {});
    audioContext = null;
  }
};

/**
 * Check if audio is supported and can play
 */
export const isAudioSupported = () => {
  if (typeof window === "undefined") return false;
  return !!(window.AudioContext || window.webkitAudioContext);
};