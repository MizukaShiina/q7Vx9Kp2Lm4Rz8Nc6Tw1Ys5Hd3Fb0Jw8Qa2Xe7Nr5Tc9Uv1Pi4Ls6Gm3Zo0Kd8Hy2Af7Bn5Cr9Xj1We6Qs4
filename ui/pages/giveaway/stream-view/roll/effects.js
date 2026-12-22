// Slot motion, sound design and winner celebration effects.
(() => {
  const FRAME_INTERVAL_MS = 1000 / 60;
  const effects = { celebrating: false };
  const root = document.documentElement;
  const canvas = () => document.getElementById('fx');

  let audioContext = null;
  let spinLoop = null;
  let context = null;
  let glow = 0.22;
  let spinAmount = 0;
  let shakeAmount = 0;
  let particles = [];
  let animationRunning = false;
  let celebrationTimers = new Set();

  const palette = [
    '216,182,106',
    '255,231,177',
    '255,250,235',
    '125,207,226',
    '177,153,225'
  ];

  function getAudio() {
    if (!window.GS_CONFIG.sound) return null;
    if (!audioContext) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      try {
        audioContext = new AudioContextClass();
      } catch (error) {
        return null;
      }
    }

    if (audioContext.state === 'suspended') {
      audioContext.resume().catch(() => {});
    }
    return audioContext;
  }

  function playTone(startFrequency, endFrequency, offset, duration, waveform, volume) {
    const audio = getAudio();
    if (!audio) return;

    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const startAt = audio.currentTime + offset;
    const endAt = startAt + duration;

    oscillator.type = waveform;
    oscillator.frequency.setValueAtTime(startFrequency, startAt);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), endAt);
    gain.gain.setValueAtTime(volume, startAt);
    gain.gain.exponentialRampToValueAtTime(0.001, endAt);

    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(startAt);
    oscillator.stop(endAt + 0.02);
  }

  effects.unlock = getAudio;
  effects.tick = (speed) => {
    playTone(900 + Math.min(speed, 20) * 40, 300, 0, 0.05, 'square', 0.045);
  };

  effects.loopStart = () => {
    const audio = getAudio();
    if (!audio || spinLoop) return;

    const oscillator = audio.createOscillator();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();

    oscillator.type = 'sawtooth';
    oscillator.frequency.value = 60;
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    gain.gain.value = 0;

    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(audio.destination);
    oscillator.start();
    gain.gain.linearRampToValueAtTime(0.035, audio.currentTime + 0.4);

    spinLoop = { oscillator, filter, gain };
  };

  effects.loopSet = (speed) => {
    if (!spinLoop || !audioContext) return;
    const time = audioContext.currentTime;
    spinLoop.oscillator.frequency.setTargetAtTime(50 + speed * 5, time, 0.05);
    spinLoop.filter.frequency.setTargetAtTime(300 + speed * 40, time, 0.05);
  };

  effects.loopStop = () => {
    if (!spinLoop || !audioContext) return;
    const loop = spinLoop;
    spinLoop = null;
    const time = audioContext.currentTime;
    loop.gain.gain.setTargetAtTime(0, time, 0.1);
    loop.oscillator.stop(time + 0.6);
  };

  effects.fanfare = () => {
    playTone(110, 45, 0, 0.5, 'sine', 0.28);
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((frequency, index) => {
      playTone(frequency, frequency, 0.12 * index + 0.05, 0.35, 'triangle', 0.13);
    });

    for (let index = 0; index < 10; index += 1) {
      const frequency = 2000 + Math.random() * 2500;
      playTone(frequency, frequency * 1.3, 0.9 + Math.random() * 1.6, 0.12, 'sine', 0.035);
    }
  };

  effects.init = (element) => {
    const target = element || canvas();
    context = target?.getContext('2d') || null;
  };

  effects.update = (delta, speed, state) => {
    const moving = state === 'spinning' || state === 'holding' || state === 'decelerating';
    const targetSpin = moving ? Math.min(1, speed / 20) : 0;
    spinAmount += (targetSpin - spinAmount) * Math.min(1, delta * 4);

    const targetGlow = state === 'reveal'
      ? (effects.celebrating ? 1 : 0.7)
      : 0.22 + 0.55 * spinAmount;
    glow += (targetGlow - glow) * Math.min(1, delta * 3);

    root.style.setProperty('--glow', glow.toFixed(3));
    root.style.setProperty('--spin', spinAmount.toFixed(3));

    const targetShake = moving ? Math.min(1.4, speed / 20) : 0;
    if (Math.abs(targetShake - shakeAmount) > 0.05) {
      shakeAmount = targetShake;
      root.style.setProperty('--shake', shakeAmount.toFixed(2));
    }

    effects.loopSet(speed);
  };

  function drawStar(x, y, radius) {
    if (!context) return;
    context.beginPath();
    context.moveTo(x, y - radius);
    context.quadraticCurveTo(x, y, x + radius, y);
    context.quadraticCurveTo(x, y, x, y + radius);
    context.quadraticCurveTo(x, y, x - radius, y);
    context.quadraticCurveTo(x, y, x, y - radius);
    context.fill();
  }

  function addParticle(x, y, vx, vy, lifetime, size, drag, gravity) {
    particles.push({
      x, y, vx, vy,
      age: 0,
      lifetime,
      size,
      drag,
      gravity,
      color: (window.GS_SKIN.confetti || palette)[Math.floor(Math.random() * (window.GS_SKIN.confetti || palette).length)]
    });
  }

  function animateParticles() {
    if (!context || animationRunning) return;
    animationRunning = true;
    let previousTime = performance.now();

    const frame = (now) => {
      const elapsed = Math.max(0, now - previousTime);
      if (elapsed < FRAME_INTERVAL_MS) {
        requestAnimationFrame(frame);
        return;
      }

      previousTime = now;
      const delta = Math.min(0.05, elapsed / 1000);
      context.clearRect(0, 0, 1920, 1080);
      particles = particles.filter((particle) => particle.age < particle.lifetime);

      particles.forEach((particle) => {
        particle.age += delta;
        const dragFactor = Math.max(0, 1 - particle.drag * delta);
        particle.vx *= dragFactor;
        particle.vy = particle.vy * dragFactor + particle.gravity * delta;
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;

        const opacity = Math.pow(1 - particle.age / particle.lifetime, 1.3);
        context.fillStyle = `rgba(${particle.color},${opacity.toFixed(3)})`;
        context.shadowColor = `rgba(${particle.color},.9)`;
        context.shadowBlur = 8;
        drawStar(particle.x, particle.y, particle.size * 2.6);
      });

      if (particles.length) {
        requestAnimationFrame(frame);
      } else {
        animationRunning = false;
        context.clearRect(0, 0, 1920, 1080);
      }
    };

    requestAnimationFrame(frame);
  }

  function burst(amount) {
    if (!context) return;
    for (let index = 0; index < amount; index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 150 + Math.random() * 650;
      addParticle(
        960, 440,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed * 0.8 - 60,
        1.6 + Math.random() * 1.4,
        1 + Math.random() * 2.4,
        2.2,
        120
      );
    }
    animateParticles();
  }

  function releaseEmbers() {
    if (!context) return;
    for (let index = 0; index < 6; index += 1) {
      addParticle(
        960 + (Math.random() - 0.5) * 380,
        520 + Math.random() * 120,
        (Math.random() - 0.5) * 30,
        -40 - Math.random() * 70,
        2.5 + Math.random(),
        1 + Math.random() * 1.8,
        0.3,
        0
      );
    }
    animateParticles();
  }

  function rememberTimer(timer) {
    celebrationTimers.add(timer);
    return timer;
  }

  effects.celebrate = (duration = 7000, done) => {
    effects.celebrating = true;
    getAudio();
    effects.fanfare();
    burst(140);

    rememberTimer(window.setTimeout(() => burst(50), 550));
    const emberInterval = window.setInterval(releaseEmbers, 260);
    rememberTimer(emberInterval);
    rememberTimer(window.setTimeout(() => {
      window.clearInterval(emberInterval);
      celebrationTimers.delete(emberInterval);
      effects.celebrating = false;
      done?.();
    }, Math.max(0, duration)));
  };

  effects.reset = () => {
    celebrationTimers.forEach((timer) => {
      window.clearTimeout(timer);
      window.clearInterval(timer);
    });
    celebrationTimers.clear();
    effects.celebrating = false;
    particles = [];
    if (context) context.clearRect(0, 0, 1920, 1080);
    effects.loopStop();
  };

  window.GSEffects = effects;
})();
