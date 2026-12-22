// Puts the skin's extras on screen.
(() => {
  const skin = window.GS_SKIN;
  const stage = document.getElementById('stage');
  const machine = document.getElementById('machine');

  if (skin.accent) window.GS_CONFIG.accent = skin.accent;

  function layer(html, className, parent, first) {
    if (!html) return;
    const box = document.createElement('div');
    box.className = className;
    box.style.cssText = 'position:absolute;inset:0;pointer-events:none;' +
      (className === 'skin-top' ? 'z-index:16;' : '') +
      (className === 'skin-machine' ? 'z-index:12;' : '');
    box.innerHTML = html.split('{dir}').join(window.GS_SKIN_DIR);
    if (first) parent.prepend(box);
    else parent.appendChild(box);
  }

  layer(skin.behind, 'skin-behind', stage, true);
  layer(skin.onMachine, 'skin-machine', machine);
  layer(skin.onTop, 'skin-top', stage);

  const syncPresentation = () => {
    stage.dataset.state = machine.dataset.state;
    const winner = machine.dataset.state === 'reveal' ? window.GS_CONFIG.winner : '';
    const current = machine.querySelector('.face.center span')?.textContent || '';
    const name = winner || current;
    stage.querySelectorAll('[data-skin-candidate]').forEach((element) => {
      if (element.textContent !== name) element.textContent = name;
    });
  };

  const observer = new MutationObserver(syncPresentation);
  observer.observe(machine, { attributes: true, attributeFilter: ['data-state'] });
  observer.observe(document.getElementById('reel'), {
    attributes: true,
    attributeFilter: ['class'],
    childList: true,
    characterData: true,
    subtree: true
  });
  syncPresentation();
})();
