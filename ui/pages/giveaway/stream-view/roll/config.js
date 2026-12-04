// StreamView slot content and presentation settings.
// The StreamView host can supply live participants and a winner later.
window.GS_CONFIG = {
  participants: [],
  winner: '',

  devControls: true,
  sound: true,

  // A single accent colour lets the stylesheet establish the visual identity.
  accent: '#d8b66a',

  reel: {
    faces: 24,
    faceHeight: 84,
    idleSpeed: 0.7,
    spinMaxSpeed: 30,
    spinAccel: 12,
    holdSpeed: 4,
    holdDuration: 2.5,
    decelSeconds: 6,
    spinUpBeforeStopMs: 2200
  },

  celebrateMs: 7000,
  autoReturnMs: 0
};
