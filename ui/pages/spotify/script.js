window.pageControllers = window.pageControllers || {};

window.pageControllers.spotify = function () {
  const root = document.querySelector('.spotify-page');
  const deviceSelect = document.getElementById('spotify-device-select');
  const refreshButton = document.getElementById('spotify-device-refresh');
  const deviceName = document.getElementById('spotify-selected-device-name');
  const deviceType = document.getElementById('spotify-selected-device-type');
  const deviceState = document.getElementById('spotify-device-state');
  const deviceStateLabel = document.getElementById('spotify-device-state-label');
  const deviceMessage = document.getElementById('spotify-device-message');
  const controlMessage = document.getElementById('spotify-control-message');
  const nowPlayingHeading = document.getElementById('spotify-now-playing');
  const trackName = document.getElementById('spotify-track-name');
  const trackArtists = document.getElementById('spotify-track-artists');
  const trackAlbum = document.getElementById('spotify-track-album');
  const artwork = document.getElementById('spotify-artwork');
  const artworkImage = document.getElementById('spotify-artwork-image');
  const contextLabel = document.getElementById('spotify-context');
  const progress = document.getElementById('spotify-progress');
  const progressCurrent = document.getElementById('spotify-progress-current');
  const progressDuration = document.getElementById('spotify-progress-duration');
  const shuffleButton = document.getElementById('spotify-shuffle');
  const repeatButton = document.getElementById('spotify-repeat');
  const searchContainer = document.getElementById('spotify-search-container');
  const searchForm = document.getElementById('spotify-search-form');
  const searchInput = document.getElementById('spotify-search-query');
  const searchButton = document.getElementById('spotify-search-button');
  const searchMessage = document.getElementById('spotify-search-message');
  const searchResults = document.getElementById('spotify-search-results');
  const queueCount = document.getElementById('spotify-queue-count');
  const queueRefreshButton = document.getElementById('spotify-queue-refresh');
  const queueCurrent = document.getElementById('spotify-queue-current');
  const queueList = document.getElementById('spotify-queue-list');
  const queueMessage = document.getElementById('spotify-queue-message');
  const volume = document.getElementById('spotify-volume');
  const volumeValue = document.getElementById('spotify-volume-value');
  const playbackButtons = {
    spotify_play: document.getElementById('spotify-play'),
    spotify_pause: document.getElementById('spotify-pause'),
    spotify_next: document.getElementById('spotify-next'),
    spotify_previous: document.getElementById('spotify-previous'),
  };
  if (
    !root || !deviceSelect || !refreshButton || !deviceName || !deviceType ||
    !deviceState || !deviceStateLabel || !deviceMessage || !controlMessage ||
    !nowPlayingHeading ||
    !trackName || !trackArtists || !trackAlbum || !artwork || !artworkImage || !contextLabel ||
    !progress || !progressCurrent || !progressDuration || !shuffleButton ||
    !repeatButton || !searchContainer || !searchForm || !searchInput || !searchButton ||
    !searchMessage || !searchResults || !queueCount || !queueRefreshButton ||
    !queueCurrent || !queueList || !queueMessage || !volume || !volumeValue ||
    Object.values(playbackButtons).some((button) => !button)
  ) return;

  window.pageControllers.__spotifyStateUnsubscribe?.();
  window.pageControllers.__spotifyQueueUnsubscribe?.();
  window.pageControllers.__spotifyStateUnsubscribe = null;
  window.pageControllers.__spotifyQueueUnsubscribe = null;
  window.pageControllers.__spotifyStateBridge = null;

  const preferenceKey = 'mizubot.spotify.selected-device-id.v1';
  let devices = [];
  let runtimeDeviceBridge = null;
  let runtimeDeviceId = '';
  let busy = false;
  let controlBusy = false;
  let refreshPromise = null;
  let queueRefreshPromise = null;
  let playbackState = null;
  let currentQueue = { current_playing: null, queue: [] };
  let progressAnchorMs = 0;
  let progressAnchorTime = 0;
  let seeking = false;
  let endRefreshRequestedFor = '';
  let searchBusy = false;
  let queueBusy = false;
  let lastSearchQuery = '';
  if (window.pageControllers.__spotifyProgressInterval) {
    clearInterval(window.pageControllers.__spotifyProgressInterval);
  }

  function getBridge() {
    const bridge = window.connection?.getBridge?.();
    return bridge?.connected && bridge?.authenticated ? bridge : null;
  }

  function setStatus(message, tone = '') {
    deviceMessage.textContent = message;
    if (tone) deviceMessage.dataset.tone = tone;
    else delete deviceMessage.dataset.tone;
  }

  function setConnectionState(message, state) {
    deviceStateLabel.textContent = message;
    deviceState.dataset.state = state;
  }

  function setControlStatus(message, tone = '') {
    controlMessage.textContent = message;
    if (tone) controlMessage.dataset.tone = tone;
    else delete controlMessage.dataset.tone;
  }

  function formatTime(milliseconds) {
    const totalSeconds = Math.max(0, Math.floor((milliseconds || 0) / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }

  function updateRangeFill(input) {
    const max = Number(input.max) || 0;
    const value = Number(input.value) || 0;
    const percentage = max ? Math.min(100, (value / max) * 100) : 0;
    input.style.setProperty('--range-progress', `${percentage}%`);
  }

  function currentProgress() {
    if (!playbackState) return 0;
    const elapsed = playbackState.is_playing
      ? performance.now() - progressAnchorTime
      : 0;
    return Math.min(
      playbackState.item?.duration_ms || 0,
      progressAnchorMs + elapsed
    );
  }

  function updateProgressDisplay() {
    if (!playbackState?.item?.duration_ms) {
      progress.value = '0';
      progress.max = '0';
      progressCurrent.textContent = '0:00';
      progressDuration.textContent = '0:00';
      updateRangeFill(progress);
      return;
    }

    const duration = playbackState.item.duration_ms;
    const position = seeking ? Number(progress.value) : currentProgress();
    progress.max = String(duration);
    if (!seeking) progress.value = String(position);
    progressCurrent.textContent = formatTime(position);
    progressDuration.textContent = formatTime(duration);
    updateRangeFill(progress);

    const trackId = trackIdentity(playbackState.item);
    const refreshKey = `${playbackState.device?.id || ''}:${trackId}`;
    if (
      playbackState.is_playing &&
      playbackState.device?.id === deviceSelect.value &&
      position >= duration &&
      trackId &&
      endRefreshRequestedFor !== refreshKey
    ) {
      const bridge = getBridge();
      if (bridge) {
        endRefreshRequestedFor = refreshKey;
        void sendAction(bridge, 'spotify_refresh_playback_state').catch((error) => {
          setControlStatus(error.message || String(error), 'error');
        });
      }
    }
  }

  function renderPlaybackState(state) {
    const previousTrackId = trackIdentity(playbackState?.item);
    const nextTrackId = trackIdentity(state?.item);
    const previousProgress = Number(playbackState?.progress_ms) || 0;
    const nextProgress = Number(state?.progress_ms) || 0;
    if (
      previousTrackId !== nextTrackId ||
      nextProgress + 5000 < previousProgress
    ) {
      endRefreshRequestedFor = '';
    }
    playbackState = state && typeof state === 'object' ? state : null;
    progressAnchorMs = Number(playbackState?.progress_ms) || 0;
    progressAnchorTime = performance.now();

    const item = playbackState?.item;
    nowPlayingHeading.textContent = item?.name || 'Nothing playing';
    trackName.textContent = item?.name || 'Nothing playing';
    trackArtists.textContent = item?.artists?.join(', ') || '';
    trackAlbum.textContent = item?.album || '';
    contextLabel.textContent = playbackState?.device?.name
      ? `On ${playbackState.device.name}`
      : '';
    const activeDeviceName = playbackState?.device?.name;
    deviceStateLabel.textContent = playbackState?.is_playing
      ? `Playing${activeDeviceName ? ` on ${activeDeviceName}` : ''}`
      : playbackState
        ? `Paused${activeDeviceName ? ` on ${activeDeviceName}` : ''}`
        : 'No active playback';
    deviceState.dataset.state = getBridge() ? 'connected' : 'disconnected';

    if (item?.image) {
      artworkImage.src = item.image;
      artworkImage.hidden = false;
      artwork.classList.add('has-artwork');
    } else {
      artworkImage.removeAttribute('src');
      artworkImage.hidden = true;
      artwork.classList.remove('has-artwork');
    }
    artwork.setAttribute(
      'aria-label',
      item?.name ? `Album artwork for ${item.name}` : 'No album artwork'
    );

    const activeOnSelectedDevice =
      Boolean(deviceSelect.value) &&
      playbackState?.device?.id === deviceSelect.value;
    shuffleButton.setAttribute(
      'aria-pressed',
      String(Boolean(activeOnSelectedDevice && playbackState?.shuffle_state))
    );
    shuffleButton.dataset.active = String(
      Boolean(activeOnSelectedDevice && playbackState?.shuffle_state)
    );
    repeatButton.setAttribute(
      'aria-pressed',
      String(Boolean(activeOnSelectedDevice && playbackState?.repeat_state !== 'off'))
    );
    const repeatMode = activeOnSelectedDevice
      ? playbackState?.repeat_state || 'off'
      : 'off';
    const repeatLabel = {
      off: 'off',
      context: 'all',
      track: 'one',
    }[repeatMode] || 'off';
    repeatButton.dataset.mode = repeatMode;
    repeatButton.setAttribute('aria-label', `Repeat ${repeatLabel}`);
    repeatButton.title = `Repeat ${repeatLabel}`;

    const selectedDevice = devices.find((device) => device.id === deviceSelect.value);
    const currentVolume = activeOnSelectedDevice
      ? playbackState?.device?.volume_percent
      : selectedDevice?.volume_percent;
    if (Number.isInteger(currentVolume)) {
      volume.value = String(currentVolume);
      volumeValue.textContent = `${currentVolume}%`;
    } else {
      volumeValue.textContent = '--%';
    }
    updateRangeFill(volume);
    updateProgressDisplay();
    updateSelectDisabled();
  }

  function bindSpotifyState(bridge) {
    if (window.pageControllers.__spotifyStateBridge === bridge) return;
    window.pageControllers.__spotifyStateUnsubscribe?.();
    window.pageControllers.__spotifyQueueUnsubscribe?.();
    window.pageControllers.__spotifyStateBridge = bridge;
    window.pageControllers.__spotifyStateUnsubscribe =
      bridge.onSpotifyStateUpdate?.(renderPlaybackState, true) || (() => {});
    window.pageControllers.__spotifyQueueUnsubscribe =
      bridge.onSpotifyQueueUpdate?.(handleSpotifyQueueUpdate) || (() => {});
  }

  function updateDeviceDetails(device) {
    deviceName.textContent = device?.name || 'No device selected';
    deviceType.textContent = device?.type || 'Choose a device';
  }

  function updateSelectDisabled() {
    deviceSelect.disabled = busy || !getBridge() || devices.length === 0;
    refreshButton.disabled = busy || !getBridge();
    const controlsDisabled =
      busy || controlBusy || !getBridge() || !deviceSelect.value;
    const connected = Boolean(getBridge());
    Object.values(playbackButtons).forEach((button) => {
      button.disabled = controlsDisabled;
    });
    searchInput.disabled = !connected || searchBusy;
    searchButton.disabled = !connected || searchBusy;
    queueRefreshButton.disabled =
      !connected || !deviceSelect.value || queueBusy;
    searchResults.querySelectorAll('[data-spotify-add]').forEach((button) => {
      button.disabled =
        !connected || !deviceSelect.value || queueBusy || button.dataset.playable !== 'true';
    });
    const stateMatchesSelection =
      Boolean(deviceSelect.value) &&
      playbackState?.device?.id === deviceSelect.value;
    shuffleButton.disabled = controlsDisabled || !stateMatchesSelection;
    repeatButton.disabled = controlsDisabled || !stateMatchesSelection;
    progress.disabled =
      controlsDisabled || !stateMatchesSelection || !playbackState?.item?.duration_ms;
    const selectedDevice = devices.find((device) => device.id === deviceSelect.value);
    volume.disabled = controlsDisabled || !selectedDevice?.supports_volume;
    const playingOnSelectedDevice =
      stateMatchesSelection && Boolean(playbackState?.is_playing);
    playbackButtons.spotify_play.disabled =
      controlsDisabled || playingOnSelectedDevice;
    playbackButtons.spotify_pause.disabled =
      controlsDisabled || !playingOnSelectedDevice;
    playbackButtons.spotify_play.hidden = playingOnSelectedDevice;
    playbackButtons.spotify_pause.hidden = !playingOnSelectedDevice;
  }

  function readSavedDeviceId() {
    try {
      return window.localStorage.getItem(preferenceKey) || '';
    } catch (error) {
      console.warn('[Spotify] Could not read the saved device preference:', error);
      return null;
    }
  }

  function saveDeviceId(deviceId) {
    try {
      window.localStorage.setItem(preferenceKey, deviceId);
      return true;
    } catch (error) {
      console.warn('[Spotify] Could not save the device preference:', error);
      return false;
    }
  }

  function forgetDeviceId() {
    try {
      window.localStorage.removeItem(preferenceKey);
      return true;
    } catch (error) {
      console.warn('[Spotify] Could not clear the saved device preference:', error);
      return false;
    }
  }

  function renderDeviceOptions() {
    deviceSelect.replaceChildren();
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = devices.length ? 'Choose a device' : 'No devices available';
    deviceSelect.appendChild(placeholder);

    for (const device of devices) {
      const option = document.createElement('option');
      option.value = device.id;
      option.textContent = `${device.name} (${device.type})`;
      deviceSelect.appendChild(option);
    }

    updateSelectDisabled();
  }

  async function sendAction(bridge, action, payload = {}) {
    if (!bridge?.connected || !bridge?.authenticated) {
      throw new Error('Connect and log in to the bot first.');
    }
    const response = await bridge.sendWithResponse(action, payload);
    if (!response?.ok) {
      throw new Error(response?.error || `${action} was rejected by the bot.`);
    }
    return response.result;
  }

  function setSearchMessage(message, tone = '') {
    searchMessage.textContent = message;
    if (tone) searchMessage.dataset.tone = tone;
    else delete searchMessage.dataset.tone;
  }

  function showSearchDropdown() {
    searchContainer.classList.add('is-open');
    searchInput.setAttribute('aria-expanded', 'true');
  }

  function hideSearchDropdown() {
    searchContainer.classList.remove('is-open');
    searchInput.setAttribute('aria-expanded', 'false');
  }

  function setQueueMessage(message, tone = '') {
    queueMessage.textContent = message;
    if (tone) queueMessage.dataset.tone = tone;
    else delete queueMessage.dataset.tone;
  }

  function trackIdentity(track) {
    if (!track) return '';
    return track.id || track.uri || `${track.name || ''}:${track.artists?.join(',') || ''}`;
  }

  function createTrackArtwork(track, className) {
    const artwork = document.createElement('span');
    artwork.className = className;
    artwork.setAttribute('aria-hidden', 'true');
    if (track.image) {
      const image = document.createElement('img');
      image.src = track.image;
      image.alt = '';
      artwork.appendChild(image);
    } else {
      artwork.classList.add('spotify-track-art--empty');
      const detail = document.createElement('span');
      artwork.appendChild(detail);
    }
    return artwork;
  }

  function createTrackDetails(track, className) {
    const details = document.createElement('span');
    details.className = className;

    const name = document.createElement('strong');
    name.textContent = track.name || 'Unknown track';
    details.appendChild(name);

    const artist = document.createElement('span');
    artist.textContent = track.artists?.join(', ') || 'Unknown artist';
    details.appendChild(artist);

    return details;
  }

  function renderSearchResults(tracks) {
    searchResults.replaceChildren();
    for (const track of tracks) {
      const result = document.createElement('article');
      result.className = 'spotify-search-result';
      result.appendChild(createTrackArtwork(track, 'spotify-search-result__art'));
      result.appendChild(createTrackDetails(track, 'spotify-search-result__details'));

      const duration = document.createElement('span');
      duration.className = 'spotify-search-result__duration';
      duration.textContent = formatTime(track.duration_ms);
      result.appendChild(duration);

      const addButton = document.createElement('button');
      addButton.className = 'spotify-search-result__add';
      addButton.type = 'button';
      addButton.textContent = 'Add';
      addButton.setAttribute(
        'aria-label',
        `Add ${track.name || 'track'} to the Spotify queue`
      );
      addButton.dataset.spotifyAdd = 'true';
      addButton.dataset.playable = String(
        track.is_playable && track.uri?.startsWith('spotify:track:')
      );
      addButton.addEventListener('click', () => {
        void handleAddToQueue(track, addButton);
      });
      result.appendChild(addButton);
      searchResults.appendChild(result);
    }
    updateSelectDisabled();
  }

  function createQueueItem(track, index) {
    const item = document.createElement('article');
    item.className = 'spotify-queue-item';

    const number = document.createElement('span');
    number.className = 'spotify-queue-item__number';
    number.textContent = index === null ? '' : String(index + 1);
    item.appendChild(number);
    item.appendChild(createTrackArtwork(track, 'spotify-queue-art'));
    item.appendChild(createTrackDetails(track, 'spotify-queue-item__details'));

    const duration = document.createElement('span');
    duration.className = 'spotify-queue-item__duration';
    duration.textContent = formatTime(track.duration_ms);
    item.appendChild(duration);
    return item;
  }

  function renderQueue(queue) {
    currentQueue = {
      current_playing: queue.current_playing || null,
      queue: Array.isArray(queue.queue) ? queue.queue : [],
    };
    const count = currentQueue.queue.length;
    queueCount.textContent = `${count} ${count === 1 ? 'track' : 'tracks'}`;
    queueCurrent.replaceChildren();
    queueList.replaceChildren();

    if (currentQueue.current_playing) {
      const label = document.createElement('p');
      label.className = 'spotify-queue-current__label';
      label.textContent = 'NOW PLAYING';
      queueCurrent.append(label, createQueueItem(currentQueue.current_playing, null));
    }

    if (count) {
      currentQueue.queue.forEach((track, index) => {
        queueList.appendChild(createQueueItem(track, index));
      });
    } else {
      const empty = document.createElement('p');
      empty.className = 'spotify-queue-empty';
      empty.textContent = 'Nothing queued yet.';
      queueList.appendChild(empty);
    }
  }

  function handleSpotifyQueueUpdate(queue) {
    if (
      !queue ||
      !Array.isArray(queue.queue) ||
      !(queue.current_playing === null || typeof queue.current_playing === 'object')
    ) {
      setQueueMessage('The bot sent an invalid Spotify queue.', 'error');
      return;
    }
    renderQueue(queue);
    setQueueMessage('');
  }

  function resetQueue(message) {
    currentQueue = { current_playing: null, queue: [] };
    queueCount.textContent = 'Not loaded';
    queueCurrent.replaceChildren();
    queueList.replaceChildren();
    const empty = document.createElement('p');
    empty.className = 'spotify-queue-empty';
    empty.textContent = message;
    queueList.appendChild(empty);
    setQueueMessage('');
  }

  function loadQueue({ quiet = false } = {}) {
    if (queueRefreshPromise) return queueRefreshPromise;
    const bridge = getBridge();
    if (!bridge || !deviceSelect.value) {
      resetQueue(
        bridge
          ? 'Select a Spotify device to load its queue.'
          : 'Connect and select a device to load its queue.'
      );
      return Promise.resolve();
    }

    queueBusy = true;
    updateSelectDisabled();
    if (!quiet) setQueueMessage('Loading queue…');
    queueRefreshPromise = (async () => {
      try {
        const result = await sendAction(bridge, 'spotify_get_queue');
        if (
          !result ||
          !Array.isArray(result.queue) ||
          !(result.current_playing === null || typeof result.current_playing === 'object')
        ) {
          throw new Error('The bot returned an invalid Spotify queue.');
        }
        renderQueue(result);
        setQueueMessage('');
      } catch (error) {
        setQueueMessage(error.message || String(error), 'error');
      } finally {
        queueBusy = false;
        queueRefreshPromise = null;
        updateSelectDisabled();
      }
    })();
    return queueRefreshPromise;
  }

  async function handleSearchSubmit(event) {
    event.preventDefault();
    const query = searchInput.value.trim();
    showSearchDropdown();
    if (!query) {
      setSearchMessage('Enter a track or artist to search.');
      searchInput.focus();
      return;
    }

    const bridge = getBridge();
    if (!bridge) {
      setSearchMessage('Connect and log in to search Spotify.', 'error');
      return;
    }

    searchBusy = true;
    lastSearchQuery = query;
    updateSelectDisabled();
    setSearchMessage('Searching Spotify…');
    try {
      const tracks = await sendAction(bridge, 'spotify_search_tracks', { query });
      if (!Array.isArray(tracks)) {
        throw new Error('The bot returned invalid Spotify search results.');
      }
      renderSearchResults(tracks);
      setSearchMessage(
        tracks.length ? `${tracks.length} tracks found.` : 'No matching tracks found.',
        tracks.length ? '' : 'warning'
      );
    } catch (error) {
      renderSearchResults([]);
      setSearchMessage(error.message || String(error), 'error');
    } finally {
      searchBusy = false;
      updateSelectDisabled();
    }
  }

  async function handleAddToQueue(track, button) {
    const bridge = getBridge();
    if (!bridge || !deviceSelect.value) {
      setQueueMessage('Connect and select a Spotify device before adding tracks.', 'error');
      return;
    }

    queueBusy = true;
    updateSelectDisabled();
    setQueueMessage(`Adding ${track.name || 'track'} to the queue…`);
    try {
      await sendAction(bridge, 'spotify_add_to_queue', { uri: track.uri });
      currentQueue.queue.push(track);
      renderQueue(currentQueue);
      setQueueMessage('Track added to the queue.', 'success');
      searchInput.value = '';
      lastSearchQuery = '';
      renderSearchResults([]);
      setSearchMessage('');
      hideSearchDropdown();
    } catch (error) {
      setQueueMessage(error.message || String(error), 'error');
    } finally {
      queueBusy = false;
      updateSelectDisabled();
      button.blur();
    }
  }

  async function bindDevice(bridge, device, savePreference) {
    const result = await sendAction(bridge, 'spotify_select_device', {
      device_id: device.id,
    });
    if (result?.device_id !== device.id) {
      throw new Error('The bot did not confirm the selected Spotify device.');
    }

    deviceSelect.value = device.id;
    runtimeDeviceBridge = bridge;
    runtimeDeviceId = device.id;
    updateDeviceDetails(device);
    setConnectionState('Selected for this session', 'connected');

    return !savePreference || saveDeviceId(device.id);
  }

  async function clearRuntimeSelection(bridge) {
    await sendAction(bridge, 'spotify_clear_device');
    if (runtimeDeviceBridge === bridge) {
      runtimeDeviceBridge = null;
      runtimeDeviceId = '';
    }
  }

  async function handlePlaybackControl(action) {
    const bridge = getBridge();
    if (!bridge) {
      setControlStatus('Connect and log in to the bot first.', 'error');
      updateSelectDisabled();
      return;
    }
    if (!deviceSelect.value) {
      setControlStatus('Choose a Spotify device before using playback controls.', 'error');
      return;
    }

    controlBusy = true;
    updateSelectDisabled();
    const actionLabel = {
      spotify_play: 'Play',
      spotify_pause: 'Pause',
      spotify_next: 'Next track',
      spotify_previous: 'Previous track',
    }[action];
    setControlStatus(`${actionLabel} command sent…`);

    try {
      await sendAction(bridge, action);
      setControlStatus(`${actionLabel} command sent.`, 'success');
    } catch (error) {
      setControlStatus(error.message || String(error), 'error');
    } finally {
      controlBusy = false;
      updateSelectDisabled();
    }
  }

  function showDisconnected() {
    runtimeDeviceBridge = null;
    runtimeDeviceId = '';
    setConnectionState('Bot disconnected', 'disconnected');
    setStatus('Log in and connect to the bot to load Spotify devices.');
    resetQueue('Connect and select a device to load its queue.');
    updateSelectDisabled();
  }

  async function loadDevices({ force = false } = {}) {
    const bridge = getBridge();
    if (
      !force &&
      bridge &&
      runtimeDeviceBridge === bridge &&
      runtimeDeviceId &&
      deviceSelect.value === runtimeDeviceId
    ) {
      const cachedQueue = bridge.getSpotifyQueue?.(runtimeDeviceId);
      if (cachedQueue) handleSpotifyQueueUpdate(cachedQueue);
      return;
    }
    if (refreshPromise) return refreshPromise;
    refreshPromise = loadDevicesInternal().finally(() => {
      refreshPromise = null;
    });
    return refreshPromise;
  }

  async function loadDevicesInternal() {
    const bridge = getBridge();
    if (!bridge) {
      showDisconnected();
      return;
    }

    busy = true;
    setConnectionState('Loading devices', 'connected');
    setStatus('Loading Spotify devices…');
    updateSelectDisabled();

    try {
      const result = await sendAction(bridge, 'spotify_get_devices');
      if (!Array.isArray(result)) {
        throw new Error('The bot returned an invalid Spotify device list.');
      }

      devices = result.filter((device) =>
        device && typeof device.id === 'string' && device.id
      );
      renderDeviceOptions();

      const savedDeviceId = readSavedDeviceId();
      const preferredDeviceId = savedDeviceId || (
        runtimeDeviceBridge === bridge ? runtimeDeviceId : ''
      );
      const savedDevice = preferredDeviceId
        ? devices.find((device) => device.id === preferredDeviceId)
        : null;
      if (savedDevice) {
        const alreadySelected =
          runtimeDeviceBridge === bridge && runtimeDeviceId === savedDevice.id;
        if (!alreadySelected) {
          await bindDevice(bridge, savedDevice, false);
        } else {
          deviceSelect.value = savedDevice.id;
          updateDeviceDetails(savedDevice);
        }
        const cachedQueue = bridge.getSpotifyQueue?.(savedDevice.id);
        if (cachedQueue) {
          handleSpotifyQueueUpdate(cachedQueue);
        } else if (alreadySelected) {
          await loadQueue({ quiet: true });
        }
        setStatus(`Restored ${savedDevice.name} for this session.`, 'success');
        return;
      }

      await clearRuntimeSelection(bridge);
      renderPlaybackState(null);
      resetQueue('Select a Spotify device to load its queue.');
      updateDeviceDetails(null);
      deviceSelect.value = '';

      if (savedDeviceId) {
        forgetDeviceId();
        setConnectionState('Choose a device', 'error');
        setStatus('Your saved device is unavailable. Choose an available device.', 'error');
      } else if (savedDeviceId === null) {
        setConnectionState('Choose a device', 'connected');
        setStatus('Choose a device. This browser could not save your preference.', 'warning');
      } else if (devices.length) {
        setConnectionState('Choose a device', 'connected');
        setStatus('Choose a Spotify device to attach it to this session.');
      } else {
        setConnectionState('No devices found', 'error');
        setStatus('Open Spotify on a device, then return here to refresh the list.', 'error');
      }
    } catch (error) {
      devices = [];
      renderDeviceOptions();
      updateDeviceDetails(null);
      resetQueue('Select a Spotify device to load its queue.');
      setConnectionState('Unable to load devices', 'error');
      setStatus(error.message || String(error), 'error');
      if (getBridge() === bridge) {
        try {
          await clearRuntimeSelection(bridge);
        } catch (clearError) {
          console.warn('[Spotify] Could not clear the device after loading failed:', clearError);
        }
      }
    } finally {
      busy = false;
      updateSelectDisabled();
    }
  }

  async function handlePlaybackSetting(action, payload, label) {
    const bridge = getBridge();
    if (!bridge || !deviceSelect.value) {
      setControlStatus('Connect and select a Spotify device first.', 'error');
      updateSelectDisabled();
      return;
    }

    controlBusy = true;
    updateSelectDisabled();
    setControlStatus(`${label} command sent…`);
    try {
      await sendAction(bridge, action, payload);
      setControlStatus(`${label} updated.`, 'success');
    } catch (error) {
      setControlStatus(error.message || String(error), 'error');
    } finally {
      controlBusy = false;
      updateSelectDisabled();
    }
  }

  function handleShuffleClick() {
    if (!playbackState) return;
    void handlePlaybackSetting(
      'spotify_set_shuffle',
      { enabled: !playbackState.shuffle_state },
      'Shuffle'
    );
  }

  function handleRepeatClick() {
    if (!playbackState) return;
    const modes = ['off', 'context', 'track'];
    const currentMode = playbackState.repeat_state || 'off';
    const nextMode = modes[(modes.indexOf(currentMode) + 1) % modes.length];
    void handlePlaybackSetting(
      'spotify_set_repeat',
      { mode: nextMode },
      `Repeat ${nextMode}`
    );
  }

  function handleSeek() {
    if (!playbackState) return;
    const positionMs = Number(progress.value);
    seeking = false;
    void handlePlaybackSetting(
      'spotify_seek',
      { position_ms: Math.round(positionMs) },
      'Seek'
    );
  }

  function handleVolumeChange() {
    void handlePlaybackSetting(
      'spotify_set_volume',
      { volume_percent: Number(volume.value) },
      'Volume'
    );
  }

  async function handleDeviceChange() {
    const bridge = getBridge();
    if (!bridge) {
      showDisconnected();
      return;
    }

    const selected = devices.find((device) => device.id === deviceSelect.value);
    busy = true;
    updateSelectDisabled();
    try {
      if (!selected) {
        await clearRuntimeSelection(bridge);
        renderPlaybackState(null);
        resetQueue('Select a Spotify device to load its queue.');
        const preferenceCleared = forgetDeviceId();
        updateDeviceDetails(null);
        setConnectionState('Choose a device', 'connected');
        setStatus(
          preferenceCleared
            ? 'Choose a Spotify device to attach it to this session.'
            : 'Selection cleared for this session, but the browser could not clear the saved preference.',
          preferenceCleared ? '' : 'warning'
        );
        return;
      }

      const preferenceSaved = await bindDevice(bridge, selected, true);
      setStatus(
        preferenceSaved
          ? `Selected ${selected.name} for this session.`
          : `Selected ${selected.name} for this session, but the browser could not save it.`,
        preferenceSaved ? 'success' : 'warning'
      );
    } catch (error) {
      try {
        await clearRuntimeSelection(bridge);
      } catch (clearError) {
        console.warn('[Spotify] Could not clear the previous device selection:', clearError);
      }
      forgetDeviceId();
      deviceSelect.value = '';
      updateDeviceDetails(null);
      setConnectionState('Device not selected', 'error');
      setStatus(error.message || String(error), 'error');
    } finally {
      busy = false;
      updateSelectDisabled();
    }
  }

  function updateConnectionStatus() {
    const bridge = getBridge();
    if (!bridge) {
      renderPlaybackState(null);
      showDisconnected();
      return;
    }
    bindSpotifyState(bridge);
    void loadDevices();
  }

  deviceSelect.addEventListener('change', handleDeviceChange);
  refreshButton.addEventListener('click', () => void loadDevices({ force: true }));
  searchForm.addEventListener('submit', handleSearchSubmit);
  searchInput.addEventListener('focus', () => {
    if (
      searchInput.value.trim() &&
      searchInput.value.trim() === lastSearchQuery &&
      (searchResults.childElementCount || searchMessage.textContent)
    ) {
      showSearchDropdown();
    }
  });
  searchInput.addEventListener('input', () => {
    const query = searchInput.value.trim();
    if (!query) {
      lastSearchQuery = '';
      renderSearchResults([]);
      setSearchMessage('');
      hideSearchDropdown();
    } else if (query !== lastSearchQuery) {
      hideSearchDropdown();
    }
  });
  queueRefreshButton.addEventListener('click', () => void loadQueue());
  shuffleButton.addEventListener('click', handleShuffleClick);
  repeatButton.addEventListener('click', handleRepeatClick);
  progress.addEventListener('input', () => {
    seeking = true;
    updateProgressDisplay();
  });
  progress.addEventListener('change', handleSeek);
  volume.addEventListener('input', () => {
    volumeValue.textContent = `${volume.value}%`;
    updateRangeFill(volume);
  });
  volume.addEventListener('change', handleVolumeChange);
  for (const [action, button] of Object.entries(playbackButtons)) {
    button.addEventListener('click', () => void handlePlaybackControl(action));
  }

  if (typeof window.pageControllers.__spotifyConnectionUnsubscribe === 'function') {
    window.pageControllers.__spotifyConnectionUnsubscribe();
  }
  window.pageControllers.__spotifyConnectionUnsubscribe =
    window.connection?.subscribeToConnectionState?.(updateConnectionStatus) || (() => {});

  if (window.pageControllers.__spotifyActivateHandler) {
    document.removeEventListener('page:activate', window.pageControllers.__spotifyActivateHandler);
  }
  if (window.pageControllers.__spotifySearchPointerHandler) {
    document.removeEventListener(
      'pointerdown',
      window.pageControllers.__spotifySearchPointerHandler
    );
  }
  if (window.pageControllers.__spotifySearchKeyHandler) {
    document.removeEventListener(
      'keydown',
      window.pageControllers.__spotifySearchKeyHandler
    );
  }
  const handleSearchPointerDown = (event) => {
    if (!searchContainer.contains(event.target)) hideSearchDropdown();
  };
  const handleSearchKeyDown = (event) => {
    if (event.key === 'Escape' && searchContainer.classList.contains('is-open')) {
      hideSearchDropdown();
      searchInput.blur();
    }
  };
  document.addEventListener('pointerdown', handleSearchPointerDown);
  document.addEventListener('keydown', handleSearchKeyDown);
  window.pageControllers.__spotifySearchPointerHandler = handleSearchPointerDown;
  window.pageControllers.__spotifySearchKeyHandler = handleSearchKeyDown;

  const handleActivate = (event) => {
    if (event.detail?.pageId === 'spotify') {
      void loadDevices();
    }
  };
  document.addEventListener('page:activate', handleActivate);
  window.pageControllers.__spotifyActivateHandler = handleActivate;
  window.pageControllers.__spotifyProgressInterval = window.setInterval(() => {
    updateProgressDisplay();
  }, 1000);

  updateConnectionStatus();
};

window.pageControllers.spotify();
