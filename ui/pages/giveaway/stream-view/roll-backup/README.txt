GIVEAWAY STREAMVIEW SLOT

Included files
- config.js
- app.js
- reel.js
- effects.js
- index.html
- style.css

The logo loads from WebUI/assets/logo.svg.

IMPORTANT CSS HOOKS
The remodel keeps the existing IDs and class names used by the stylesheet:
#stage, #floor, #scene, #sway, #shaker, #machine, #halo, #logo,
.side, .front, .crown, .bezel, .gems, #bulbs, #window, .reel, .face,
.band, .streaks, .shade, .glass, .beam, .flash, .deck, .core, .rule,
#fx, and #dev.

The JavaScript also sets these root CSS variables:
--accent, --glow, --spin, --shake

BROWSER API
window.GiveawaySlot.start()
window.GiveawaySlot.reveal(winner)
window.GiveawaySlot.returnToIdle()
window.GiveawaySlot.reset()
window.GiveawaySlot.setParticipants(participants, winner)
window.GiveawaySlot.setWinner(winner)
window.GiveawaySlot.getState()

OBS MODE
Add ?obs=1 to the page URL to hide development controls.
Add ?winner=Name to select a winner for a test run.

Development controls are hidden in the embedded StreamView iframe with ?obs=1.
