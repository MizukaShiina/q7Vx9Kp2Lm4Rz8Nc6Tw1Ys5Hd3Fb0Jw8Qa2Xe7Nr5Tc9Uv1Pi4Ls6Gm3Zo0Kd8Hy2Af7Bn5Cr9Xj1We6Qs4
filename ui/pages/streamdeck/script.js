window.pageControllers = window.pageControllers || {};

window.pageControllers.streamdeck = function () {
  var grid = document.getElementById('streamdeck-grid');
  var status = document.getElementById('streamdeck-status');
  var editor = document.getElementById('streamdeck-config-editor');
  var saveButton = document.getElementById('streamdeck-save-config');
  var saveState = document.getElementById('streamdeck-save-state');
  if (!grid || !status || !editor || !saveButton) return;

  var storageKey = 'mizubot:streamdeck-config';
  var config = [];

  function defaultConfig() {
    return [
      { id: 'pip', action: 'pip_toggle', title: 'Chat PiP', description: 'Turn the desktop chat overlay on or off.', shortcut: 'Ctrl+Alt+P' },
      { id: 'giveaway_start', action: 'giveaway_start', title: 'Start giveaway', description: 'Open a new giveaway and accept entries.', shortcut: 'Ctrl+Alt+1' },
      { id: 'giveaway_stop', action: 'giveaway_stop', title: 'Stop giveaway', description: 'Finish the giveaway after a winner is drawn.', shortcut: 'Ctrl+Alt+2' }
    ];
  }

  function normalizeConfig(value) {
    if (!Array.isArray(value)) return defaultConfig();
    return value.slice(0, 12).map(function (item, index) {
      return {
        id: String(item && item.id || ('action_' + (index + 1))).slice(0, 64),
        action: ['pip_toggle', 'giveaway_start', 'giveaway_stop'].includes(item && item.action)
          ? item.action
          : 'pip_toggle',
        title: String(item && item.title || 'Quick action').trim().slice(0, 48),
        description: String(item && item.description || '').trim().slice(0, 120),
        shortcut: String(item && item.shortcut || '').trim().slice(0, 32)
      };
    });
  }

  async function loadConfig() {
    if (typeof window.electronAPI?.loadStreamDeckConfig === 'function') {
      try {
        config = normalizeConfig(await window.electronAPI.loadStreamDeckConfig());
        return;
      } catch (error) {
        console.error('[Stream Deck] Could not load local config:', error);
      }
    }
    try {
      config = normalizeConfig(JSON.parse(window.localStorage.getItem(storageKey) || 'null'));
    } catch (error) {
      config = defaultConfig();
    }
  }

  async function saveConfig() {
    saveButton.disabled = true;
    saveState.textContent = 'Saving…';
    try {
      if (typeof window.electronAPI?.saveStreamDeckConfig === 'function') {
        config = normalizeConfig(await window.electronAPI.saveStreamDeckConfig(config));
      } else {
        window.localStorage.setItem(storageKey, JSON.stringify(config));
      }
      saveState.textContent = 'Saved locally';
      status.textContent = 'Configuration saved';
      renderCards();
    } catch (error) {
      saveState.textContent = 'Save failed';
      status.textContent = 'Could not save configuration';
      console.error('[Stream Deck] Could not save config:', error);
    } finally {
      saveButton.disabled = false;
    }
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function renderEditor() {
    editor.innerHTML = config.map(function (item, index) {
      return (
        '<div class="streamdeck-config__row streamdeck-config__edit" data-config-index="' + index + '">' +
          '<label>Label<input class="streamdeck-config__input" data-field="title" maxlength="48" value="' + escapeHtml(item.title) + '"></label>' +
          '<label>Action<select class="streamdeck-config__input" data-field="action">' +
            '<option value="pip_toggle"' + (item.action === 'pip_toggle' ? ' selected' : '') + '>Toggle chat PiP</option>' +
            '<option value="giveaway_start"' + (item.action === 'giveaway_start' ? ' selected' : '') + '>Start giveaway</option>' +
            '<option value="giveaway_stop"' + (item.action === 'giveaway_stop' ? ' selected' : '') + '>Stop giveaway</option>' +
          '</select></label>' +
          '<label>Shortcut<button class="streamdeck-config__input streamdeck-shortcut-button" type="button" data-field="shortcut">' +
            escapeHtml(item.shortcut || 'Record shortcut') +
          '</button></label>' +
        '</div>'
      );
    }).join('');

    editor.querySelectorAll('[data-config-index]').forEach(function (row) {
      var shortcutButton = row.querySelector('[data-field="shortcut"]');
      if (shortcutButton) {
        shortcutButton.addEventListener('click', function () {
          var index = Number(row.dataset.configIndex);
          shortcutButton.textContent = 'Press a key…';
          shortcutButton.classList.add('is-listening');

          var listener = function (event) {
            event.preventDefault();
            event.stopPropagation();
            if (event.key === 'Escape') {
              shortcutButton.textContent = config[index].shortcut || 'Record shortcut';
              shortcutButton.classList.remove('is-listening');
              document.removeEventListener('keydown', listener, true);
              return;
            }
            if (['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) return;

            var key = event.key;
            if (key === ' ') key = 'Space';
            else if (key.length === 1) key = key.toUpperCase();

            var parts = [];
            if (event.ctrlKey) parts.push('Ctrl');
            if (event.altKey) parts.push('Alt');
            if (event.shiftKey) parts.push('Shift');
            if (event.metaKey) parts.push('Super');
            parts.push(key);

            var accelerator = parts.join('+');
            config[index].shortcut = accelerator;
            shortcutButton.textContent = accelerator;
            shortcutButton.classList.remove('is-listening');
            saveState.textContent = 'Unsaved changes';
            document.removeEventListener('keydown', listener, true);
          };

          document.addEventListener('keydown', listener, true);
        });
      }

      row.querySelectorAll('[data-field]').forEach(function (input) {
        if (input.dataset.field === 'shortcut') return;
        input.addEventListener('change', function () {
          var index = Number(row.dataset.configIndex);
          var field = input.dataset.field;
          config[index][field] = input.value.trim();
          saveState.textContent = 'Unsaved changes';
        });
        input.addEventListener('input', function () {
          saveState.textContent = 'Unsaved changes';
        });
      });
    });
  }

  async function setPipEnabled(enabled) {
    var api = window.electronAPI;
    if (typeof api?.setChatPipEnabled !== 'function') {
      status.textContent = 'PiP controls require the Electron app';
      return false;
    }
    try {
      var state = await api.setChatPipEnabled(enabled);
      status.textContent = state?.pipEnabled ? 'PiP chat is on' : 'PiP chat is off';
      renderCards();
      return state?.pipEnabled === true;
    } catch (error) {
      status.textContent = 'Could not change PiP: ' + (error.message || error);
      return false;
    }
  }

  async function runGiveawayAction(action) {
    var bridge = window.connection && window.connection.getBridge
      ? window.connection.getBridge()
      : null;
    if (!bridge || typeof window.connection.isConnected !== 'function' || !window.connection.isConnected()) {
      status.textContent = 'Unable to send · bot disconnected';
      return;
    }
    var command = action === 'giveaway_start' ? 'start_giveaway' : 'stop_giveaway';
    try {
      status.textContent = 'Sending · ' + command;
      var response = await bridge.sendWithResponse(command, {}, 10000);
      status.textContent = response?.ok
        ? 'Complete · ' + command
        : 'Failed · ' + (response?.error || 'Command rejected');
    } catch (error) {
      status.textContent = 'Unable to send · ' + (error.message || error);
    }
  }

  async function executeConfiguredAction(action) {
    if (action === 'pip_toggle') {
      var api = window.electronAPI;
      if (typeof api?.getChatWindowState !== 'function') {
        status.textContent = 'PiP controls require the Electron app';
        return;
      }
      var current = await api.getChatWindowState();
      await setPipEnabled(!(current?.pipEnabled === true));
      return;
    }
    await runGiveawayAction(action);
  }

  function actionIcon(action) {
    if (action === 'pip_toggle') return '▣';
    if (action === 'giveaway_stop') return '■';
    return '▶';
  }

  function actionTone(action) {
    if (action === 'giveaway_stop') return 'streamdeck-card__icon--violet';
    if (action === 'pip_toggle') return 'streamdeck-card__icon--cyan';
    return 'streamdeck-card__icon--amber';
  }

  async function renderCards() {
    var pipEnabled = false;
    if (typeof window.electronAPI?.getChatWindowState === 'function') {
      try {
        var state = await window.electronAPI.getChatWindowState();
        pipEnabled = state?.pipEnabled === true;
      } catch (error) {
        console.warn('[Stream Deck] Could not read PiP state:', error);
      }
    }

    grid.innerHTML = config.map(function (item) {
      var isPip = item.action === 'pip_toggle';
      var stateText = isPip ? (pipEnabled ? 'On' : 'Off') : 'Ready';
      var buttonText = isPip
        ? (pipEnabled ? 'Turn PiP off' : 'Turn PiP on')
        : item.action === 'giveaway_start' ? 'Start giveaway' : 'Stop giveaway';
      return (
        '<article class="streamdeck-card">' +
          '<div class="streamdeck-card__top">' +
            '<span class="streamdeck-card__icon ' + actionTone(item.action) + '" aria-hidden="true">' + actionIcon(item.action) + '</span>' +
            '<span class="streamdeck-card__tag">' + escapeHtml(stateText) + '</span>' +
          '</div>' +
          '<h4>' + escapeHtml(item.title) + '</h4>' +
          '<p>' + escapeHtml(item.description) + '</p>' +
          '<div class="streamdeck-keys"><kbd>' + escapeHtml(item.shortcut || 'No label') + '</kbd></div>' +
          '<button class="streamdeck-card__button" type="button" data-action="' + item.action + '"' +
            (isPip && pipEnabled ? ' aria-pressed="true"' : ' aria-pressed="false"') + '>' +
            escapeHtml(buttonText) + ' <span aria-hidden="true">↗</span>' +
          '</button>' +
        '</article>'
      );
    }).join('');

    grid.querySelectorAll('[data-action]').forEach(function (button) {
      button.addEventListener('click', async function () {
        button.disabled = true;
        await executeConfiguredAction(button.dataset.action);
        button.disabled = false;
      });
    });
  }

  saveButton.addEventListener('click', async function () {
    await saveConfig();
  });

  if (window.pageControllers.__streamDeckShortcutCleanup) {
    window.pageControllers.__streamDeckShortcutCleanup();
  }
  if (typeof window.electronAPI?.onStreamDeckShortcut === 'function') {
    window.pageControllers.__streamDeckShortcutCleanup =
      window.electronAPI.onStreamDeckShortcut(executeConfiguredAction);
  }

  (async function initialize() {
    await loadConfig();
    renderEditor();
    await renderCards();
  })();

  window.sendStreamDeckAction = runGiveawayAction;
};

window.pageControllers.streamdeck();
