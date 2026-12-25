window.pageControllers = window.pageControllers || {};

window.pageControllers.streamdeck = function () {
  const status = document.getElementById('streamdeck-status');
  const shortcutStatus = document.getElementById('streamdeck-shortcut-state');
  const currentKeys = document.getElementById('streamdeck-current-keys');
  const noticeKeys = document.getElementById('streamdeck-notice-keys');
  const editButton = document.getElementById('streamdeck-shortcut-edit');
  const editor = document.getElementById('streamdeck-shortcut-editor');
  const captureButton = document.getElementById('streamdeck-shortcut-capture');
  const captureHint = document.getElementById('streamdeck-shortcut-hint');
  const saveButton = document.getElementById('streamdeck-shortcut-save');
  const cancelButton = document.getElementById('streamdeck-shortcut-cancel');
  const api = window.electronAPI;
  if (
    !status || !shortcutStatus || !currentKeys || !noticeKeys || !editButton ||
    !editor || !captureButton || !captureHint || !saveButton || !cancelButton
  ) return;

  const preferenceKey = 'mizubot.streamdeck.pip-shortcut.v1';
  const keyNames = {
    ' ': 'Space',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    ArrowUp: 'Up',
    Backspace: 'Backspace',
    Delete: 'Delete',
    End: 'End',
    Enter: 'Return',
    Escape: 'Escape',
    Home: 'Home',
    Insert: 'Insert',
    PageDown: 'PageDown',
    PageUp: 'PageUp',
    Tab: 'Tab',
  };
  let candidateAccelerator = '';
  let isCapturing = false;

  function renderPipState(enabled) {
    status.textContent = enabled ? 'Chat PiP is on.' : 'Chat PiP is off.';
  }

  function renderAccelerator(target, value) {
    target.replaceChildren();
    value.split('+').forEach((part, index) => {
      if (index > 0) {
        const separator = document.createElement('span');
        separator.textContent = '+';
        target.append(separator);
      }
      const key = document.createElement('kbd');
      key.textContent = ({ Control: 'Ctrl', Super: 'Win' })[part] || part;
      target.append(key);
    });
    target.setAttribute('aria-label', value.split('+').join(' plus '));
  }

  function renderShortcut(value) {
    renderAccelerator(currentKeys, value);
    renderAccelerator(noticeKeys, value);
  }

  function readSavedAccelerator() {
    try {
      return { value: window.localStorage.getItem(preferenceKey), error: null };
    } catch (error) {
      console.warn('[Stream Deck] Could not read the saved shortcut:', error);
      return { value: null, error };
    }
  }

  function closeEditor() {
    editor.hidden = true;
    isCapturing = false;
    candidateAccelerator = '';
    captureButton.classList.remove('is-listening');
    captureButton.textContent = 'Press a shortcut…';
    captureHint.textContent = 'Include at least one modifier, such as Ctrl or Alt.';
    saveButton.disabled = true;
    editButton.disabled = typeof api?.setStreamDeckPipShortcut !== 'function';
  }

  function openEditor() {
    editor.hidden = false;
    captureHint.textContent = 'Include at least one modifier, such as Ctrl or Alt.';
    captureButton.focus();
  }

  function getKeyName(key) {
    if (keyNames[key]) return keyNames[key];
    if (/^[a-z]$/i.test(key)) return key.toUpperCase();
    if (/^[0-9]$/.test(key)) return key;
    if (/^F([1-9]|1[0-9]|2[0-4])$/i.test(key)) return key.toUpperCase();
    return '';
  }

  function handleShortcutKeydown(event) {
    if (editor.hidden || !isCapturing) return;
    if (event.key === 'Escape' && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
      event.preventDefault();
      isCapturing = false;
      captureButton.classList.remove('is-listening');
      captureButton.textContent = 'Press a shortcut…';
      captureHint.textContent = 'Shortcut capture cancelled.';
      return;
    }
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) return;

    event.preventDefault();
    const modifiers = [];
    if (event.ctrlKey) modifiers.push('Control');
    if (event.altKey) modifiers.push('Alt');
    if (event.shiftKey) modifiers.push('Shift');
    if (event.metaKey) modifiers.push('Super');

    const key = getKeyName(event.key);
    if (!modifiers.length) {
      captureHint.textContent = 'That key needs a modifier, such as Ctrl or Alt.';
      return;
    }
    if (!key) {
      captureHint.textContent = 'Use a letter, number, function, or navigation key.';
      return;
    }

    candidateAccelerator = `${modifiers.join('+')}+${key}`;
    captureButton.textContent = candidateAccelerator.split('+').join(' + ');
    captureButton.classList.remove('is-listening');
    captureHint.textContent = 'Ready to save this shortcut.';
    saveButton.disabled = false;
    isCapturing = false;
  }

  async function refresh() {
    if (
      typeof api?.getChatWindowState !== 'function' ||
      typeof api?.getStreamDeckPipShortcutStatus !== 'function' ||
      typeof api?.setStreamDeckPipShortcut !== 'function'
    ) {
      editButton.disabled = true;
      status.textContent = 'Desktop controls are available in the Electron app.';
      shortcutStatus.textContent = 'Unavailable';
      return;
    }

    try {
      const [chatState, shortcut] = await Promise.all([
        api.getChatWindowState(),
        api.getStreamDeckPipShortcutStatus(),
      ]);
      renderPipState(chatState?.pipEnabled === true);

      const savedPreference = readSavedAccelerator();
      if (savedPreference.error) {
        shortcutStatus.textContent = 'Could not read saved shortcut';
        status.textContent =
          `Could not read saved shortcut preference: ${savedPreference.error.message || savedPreference.error}`;
        if (shortcut?.accelerator) renderShortcut(shortcut.accelerator);
        return;
      }
      const savedAccelerator = savedPreference.value;
      if (savedAccelerator && savedAccelerator !== shortcut?.accelerator) {
        try {
          const updated = await api.setStreamDeckPipShortcut(savedAccelerator);
          if (!updated?.registered) throw new Error('The saved shortcut could not be registered.');
          shortcutStatus.textContent = 'Registered';
          renderShortcut(updated.accelerator);
          return;
        } catch (error) {
          shortcutStatus.textContent = 'Could not apply saved shortcut';
          status.textContent = `Saved shortcut could not be applied: ${error.message || error}`;
          if (shortcut?.accelerator) renderShortcut(shortcut.accelerator);
          return;
        }
      }
      if (shortcut?.accelerator) renderShortcut(shortcut.accelerator);
      shortcutStatus.textContent = shortcut?.registered
        ? 'Registered'
        : 'Unavailable · shortcut may already be in use';
    } catch (error) {
      status.textContent = `Could not load Chat PiP state: ${error.message || error}`;
      shortcutStatus.textContent = 'Could not check registration';
    }
  }

  editButton.disabled = typeof api?.setStreamDeckPipShortcut !== 'function';
  editButton.addEventListener('click', openEditor);
  captureButton.addEventListener('click', () => {
    isCapturing = true;
    candidateAccelerator = '';
    saveButton.disabled = true;
    captureButton.classList.add('is-listening');
    captureButton.textContent = 'Press a shortcut…';
    captureHint.textContent = 'Listening for a modifier and key. Press Escape to cancel.';
  });
  saveButton.addEventListener('click', async () => {
    if (!candidateAccelerator || typeof api?.setStreamDeckPipShortcut !== 'function') return;

    saveButton.disabled = true;
    editButton.disabled = true;
    let previousPreference;
    try {
      previousPreference = window.localStorage.getItem(preferenceKey);
      window.localStorage.setItem(preferenceKey, candidateAccelerator);
    } catch (error) {
      captureHint.textContent = `Could not save shortcut preference: ${error.message || error}`;
      saveButton.disabled = false;
      editButton.disabled = false;
      return;
    }

    try {
      const updated = await api.setStreamDeckPipShortcut(candidateAccelerator);
      if (!updated?.registered) throw new Error('The shortcut could not be registered.');
      renderShortcut(updated.accelerator);
      shortcutStatus.textContent = 'Registered';
      status.textContent = 'Shortcut updated. Use it in the Stream Deck Hotkey action.';
      closeEditor();
    } catch (error) {
      try {
        if (previousPreference === null) {
          window.localStorage.removeItem(preferenceKey);
        } else {
          window.localStorage.setItem(preferenceKey, previousPreference);
        }
        captureHint.textContent = `Could not register shortcut: ${error.message || error}`;
      } catch (storageError) {
        captureHint.textContent =
          `Could not register shortcut: ${error.message || error}. ` +
          `Could not restore saved preference: ${storageError.message || storageError}`;
      }
      saveButton.disabled = false;
      editButton.disabled = false;
    }
  });
  cancelButton.addEventListener('click', closeEditor);
  document.addEventListener('keydown', handleShortcutKeydown);

  window.pageControllers.__streamDeckPipStateUnsubscribe?.();
  window.pageControllers.__streamDeckPipStateUnsubscribe =
    api?.onChatPipStateChanged?.((chatState) => {
      renderPipState(chatState?.pipEnabled === true);
    }) || (() => {});

  if (window.pageControllers.__streamDeckActivateHandler) {
    document.removeEventListener(
      'page:activate',
      window.pageControllers.__streamDeckActivateHandler
    );
  }
  const handleStreamDeckActivate = (event) => {
    if (event.detail?.pageId === 'streamdeck') refresh();
  };
  document.addEventListener('page:activate', handleStreamDeckActivate);
  window.pageControllers.__streamDeckActivateHandler = handleStreamDeckActivate;

  refresh();
};

window.pageControllers.streamdeck();
