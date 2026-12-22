// Builds and animates the StreamView slot name drum.
(() => {
  const FRAME_INTERVAL_MS = 1000 / 60;
  const modulo = (value, divisor) => ((value % divisor) + divisor) % divisor;

  function Reel(element, hooks = {}) {
    if (!element) throw new Error('The reel element was not found.');

    const settings = window.GS_CONFIG.reel;
    this.element = element;
    this.hooks = hooks;
    this.faceCount = Math.max(8, Math.floor(Number(settings.faces) || 24));
    this.faceHeight = Math.max(1, Number(settings.faceHeight) || 84);
    this.step = 360 / this.faceCount;
    this.radius = (this.faceHeight / 2) / Math.tan(Math.PI / this.faceCount);
    this.names = ['...'];
    this.faces = [];
    this.nameCache = [];

    this.reset();
    element.style.transform = `translateZ(${-this.radius}px)`;

    for (let index = 0; index < this.faceCount; index += 1) {
      const face = document.createElement('div');
      const label = document.createElement('span');
      face.className = 'face';
      face.appendChild(label);
      element.appendChild(face);
      this.faces.push(face);
      this.nameCache.push(null);
    }

    this.lastFrame = performance.now();
    this.frameRequest = 0;
    this.animate = this.animate.bind(this);
    this.frameRequest = requestAnimationFrame(this.animate);
  }

  Reel.prototype.reset = function () {
    this.position = 0;
    this.speed = Number(window.GS_CONFIG.reel.idleSpeed) || 0;
    this.state = 'idle';
    this.elapsed = 0;
    this.lastTick = -1;
    this.startPosition = 0;
    this.travelDistance = 0;
    this.duration = 0;
    this.render();
  };

  Reel.prototype.setNames = function (names) {
    this.names = Array.isArray(names) && names.length ? [...names] : ['...'];
    this.nameCache.fill(null);
    this.render();
  };

  Reel.prototype.showWinner = function (winner) {
    let winnerIndex = this.names.indexOf(winner);
    if (winnerIndex < 0) {
      this.names.push(winner);
      winnerIndex = this.names.length - 1;
      this.nameCache.fill(null);
    }

    this.position = winnerIndex;
    this.speed = 0;
    this.state = 'reveal';
    this.render();
  };

  Reel.prototype.startSpin = function () {
    if (this.state !== 'idle' && this.state !== 'reveal') return false;
    this.state = 'spinning';
    return true;
  };

  Reel.prototype.beginHold = function () {
    if (this.state !== 'spinning') return false;
    this.state = 'holding';
    this.holdStartSpeed = this.speed;
    this.holdElapsed = 0;
    return true;
  };

  Reel.prototype.resumeSpin = function () {
    if (this.state !== 'holding') return false;
    this.state = 'spinning';
    return true;
  };

  Reel.prototype.release = function () {
    if (this.state !== 'reveal') return false;
    this.state = 'idle';
    this.speed = 0;
    return true;
  };

  // Choose a future whole-panel position that places the winner in the centre.
  Reel.prototype.decelerate = function (winner) {
    if (this.state !== 'spinning' && this.state !== 'holding') return false;

    let winnerIndex = this.names.indexOf(winner);
    if (winnerIndex < 0) {
      this.names.push(winner);
      winnerIndex = this.names.length - 1;
      this.nameCache.fill(null);
    }

    const settings = window.GS_CONFIG.reel;
    const currentSpeed = Math.max(this.speed, 1);
    const minimumTravel = Math.max((currentSpeed * settings.decelSeconds) / 3, 8);
    const firstTarget = Math.ceil(this.position + minimumTravel);
    const target = firstTarget + modulo(winnerIndex - firstTarget, this.names.length);

    this.startPosition = this.position;
    this.travelDistance = target - this.position;
    this.duration = Math.max(0.01, (3 * this.travelDistance) / currentSpeed);
    this.elapsed = 0;
    this.state = 'decelerating';
    return true;
  };

  Reel.prototype.animate = function (now) {
    const elapsed = Math.max(0, now - this.lastFrame);
    if (elapsed < FRAME_INTERVAL_MS) {
      this.frameRequest = requestAnimationFrame(this.animate);
      return;
    }

    this.lastFrame = now;
    const delta = Math.min(0.05, elapsed / 1000);
    this.frame(delta);
    this.frameRequest = requestAnimationFrame(this.animate);
  };

  Reel.prototype.frame = function (delta) {
    const settings = window.GS_CONFIG.reel;

    switch (this.state) {
      case 'idle': {
        const idleSpeed = Math.max(0, Number(settings.idleSpeed) || 0);
        this.speed += (idleSpeed - this.speed) * Math.min(1, delta * 1.5);
        this.position += this.speed * delta;
        break;
      }
      case 'spinning': {
        const maxSpeed = Math.max(0, Number(settings.spinMaxSpeed) || 0);
        const acceleration = Math.max(0, Number(settings.spinAccel) || 0);
        this.speed = Math.min(maxSpeed, this.speed + acceleration * delta);
        this.position += this.speed * delta;
        break;
      }
      case 'holding': {
        const holdSpeed = Math.max(0.5, Number(settings.holdSpeed) || 4);
        const holdDuration = Math.max(0.1, Number(settings.holdDuration) || 2.5);
        this.holdElapsed = Math.min(holdDuration, this.holdElapsed + delta);
        const progress = this.holdElapsed / holdDuration;
        const easedProgress = 1 - ((1 - progress) ** 3);
        this.speed = this.holdStartSpeed + (holdSpeed - this.holdStartSpeed) * easedProgress;
        this.position += this.speed * delta;
        break;
      }
      case 'decelerating': {
        this.elapsed += delta;
        const progress = Math.min(1, this.elapsed / this.duration);
        const remaining = 1 - progress;
        const easedProgress = 1 - (remaining ** 3);

        this.position = this.startPosition + this.travelDistance * easedProgress;
        this.speed = (3 * this.travelDistance * remaining ** 2) / this.duration;

        if (progress >= 1) {
          this.position = this.startPosition + this.travelDistance;
          this.speed = 0;
          this.state = 'reveal';
          this.render();
          this.hooks.onStop?.();
        }
        break;
      }
      default:
        this.speed = 0;
    }

    const tickPosition = Math.round(this.position);
    if (tickPosition !== this.lastTick) {
      this.lastTick = tickPosition;
      this.hooks.onTick?.(this.speed, this.state);
    }

    this.render();
    this.hooks.onFrame?.(delta, this.speed, this.state);
  };

  Reel.prototype.render = function () {
    const count = this.faceCount;
    const nameCount = this.names.length;

    for (let index = 0; index < count; index += 1) {
      const distance = modulo(index - this.position + count / 2, count) - count / 2;
      const face = this.faces[index];
      if (!face) continue;

      if (Math.abs(distance) > 5) {
        face.style.visibility = 'hidden';
        continue;
      }

      face.style.visibility = 'visible';
      const nameIndex = modulo(Math.round(this.position + distance), nameCount);
      const name = this.names[nameIndex];

      if (this.nameCache[index] !== name) {
        face.firstChild.textContent = name;
        this.nameCache[index] = name;
      }

      face.style.transform = `rotateX(${-distance * this.step}deg) translateZ(${this.radius}px)`;
      face.style.setProperty('--s', Math.min(1, Math.abs(distance) / 3.2).toFixed(3));
      face.classList.toggle('center', Math.abs(distance) < 0.5);
    }
  };

  window.GSReel = Reel;
})();
