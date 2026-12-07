(function () {
  'use strict';
  if (window.mizubotSpotifyOAuth) return;

  const BUTTON_ID = 'spotify-oauth-connect';
  const STATUS_ID = 'spotify-oauth-status';
  const SCOPES = [
    'user-read-playback-state',
    'user-read-currently-playing',
    'user-modify-playback-state',
  ];

  let pending = false;

  function clientId() {
    return String(document.getElementById('creds-field-spotify-client_id')?.value || '').trim();
  }

  function setStatus(tone, message) {
    const status = document.getElementById(STATUS_ID);
    if (!status) return;
    status.className = 'spotify-oauth-helper__status' + (tone ? ' is-' + tone : '');
    status.textContent = message;
  }

  function fillField(key, value) {
    const input = document.getElementById('creds-field-spotify-' + key);
    if (!input || (input.tagName !== 'INPUT' && input.tagName !== 'TEXTAREA')) return false;
    input.value = value;
    input.dataset.userEdited = '1';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  function evaluate() {
    const button = document.getElementById(BUTTON_ID);
    if (!button) return;
    const connected = Boolean(document.getElementById('creds-field-spotify-refresh_token')?.value.trim());
    button.textContent = connected ? 'Reconnect Spotify' : 'Get Spotify OAuth';
    button.disabled = pending || !clientId();
  }

  async function startFlow() {
    if (pending) return;
    const currentClientId = clientId();
    if (!currentClientId) {
      setStatus('error', 'Enter your Spotify Client ID before connecting.');
      evaluate();
      return;
    }

    if (!window.electronAPI || typeof window.electronAPI.startSpotifyOAuth !== 'function') {
      setStatus('error', 'Spotify authorization is available in the Electron WebUI only.');
      return;
    }

    pending = true;
    evaluate();
    setStatus('busy', 'Waiting for Spotify authorization in your browser…');

    try {
      const result = await window.electronAPI.startSpotifyOAuth({
        clientId: currentClientId,
        scopes: SCOPES,
      });
      if (!result?.ok) {
        setStatus('error', result?.error || 'Spotify authorization failed.');
        return;
      }
      if (clientId() !== currentClientId) {
        setStatus('error', 'The Client ID changed during authorization. Start again with the current ID.');
        return;
      }
      if (!result.accessToken || !result.refreshToken || !result.expiresAt) {
        setStatus('error', 'Spotify did not return all required tokens and expiry information.');
        return;
      }

      const accessFilled = fillField('access_token', result.accessToken);
      const refreshFilled = fillField('refresh_token', result.refreshToken);
      const expiryFilled = fillField('access_token_expires_at', result.expiresAt);
      if (!accessFilled || !refreshFilled || !expiryFilled) {
        setStatus('error', 'Spotify authorized, but the token fields are unavailable. Reload the Credentials page.');
        return;
      }

      setStatus('ok', 'Spotify tokens are ready. Click Save Credentials to store them on the bot.');
    } catch (error) {
      setStatus('error', 'Spotify authorization failed: ' + (error.message || String(error)));
    } finally {
      pending = false;
      evaluate();
    }
  }

  function setup() {
    document.addEventListener('click', (event) => {
      if (event.target?.closest?.('#' + BUTTON_ID)) startFlow();
    });
    document.addEventListener('input', (event) => {
      if (event.target?.id === 'creds-field-spotify-client_id') evaluate();
    });
    document.addEventListener('page:activate', (event) => {
      if (!event.detail || event.detail.pageId === 'credentials') evaluate();
    });
    const observer = new MutationObserver(evaluate);
    observer.observe(document.body, { childList: true, subtree: true });
    evaluate();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setup, { once: true });
  } else {
    setup();
  }

  window.mizubotSpotifyOAuth = { evaluate, startFlow };
})();
