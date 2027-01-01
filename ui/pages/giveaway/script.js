window.pageControllers = window.pageControllers || {};

// Initialize connection if not already done (for direct page access)
async function initGiveawayPage() {
  // Check if window.state exists, if not, initialize connection
  if (!window.state || !window.connection) {
    try {
      // Dynamically import and initialize connection
      const connectionModule = await import('../js/connection/connection.js');
      const stateModule = await import('../js/connection/state.js');
      
      // Configure and start connection
      connectionModule.configureConnection(
                connectionModule.getDefaultConnectionUrl()
      );
      connectionModule.startConnection();
      
      // Expose globally
      window.connection = {
        getBridge: connectionModule.getBridge,
        isConnected: () => connectionModule.getBridge()?.connected ?? false
      };
      window.state = stateModule.state;
    } catch (error) {
      console.error('[Giveaway] Failed to initialize connection:', error);
    }
  }
  
  // Load the settings modal controller (kept in its own file so the modal
  // logic stays decoupled from the page wiring), then start the page.
  try {
    const settingsModule = await import('./settings.js');
    settingsModule.init();
    window.giveawaySettings = settingsModule;
  } catch (error) {
    console.error('[Giveaway] Failed to load settings module:', error);
  }

  let streamViewModule = null;
  try {
    streamViewModule = await import('./streamview.js');
  } catch (error) {
    console.error('[Giveaway] Failed to load StreamView bridge:', error);
  }

  // Start the controller
  window.pageControllers.giveaway(streamViewModule);
}


window.pageControllers.giveaway = function (streamViewModule) {
    // Register header actions with the dashboard header

    function updateSchedulerVisibility() {
        const schedulerEnabled =
            window.state?.giveaway?.config?.scheduler === true;

        document.querySelectorAll('.scheduler-feature').forEach((el) => {
            el.classList.toggle('hidden', !schedulerEnabled);
        });
    }

    // The header buttons must reflect the *current* view state. Pages are
    // cached by the dashboard, so the history view can still be visible when
    // the page re-activates after a tab switch — in that case we need to show
    // "Back" instead of "History".
    const buildHeaderActionsHtml = () => {
        const isHistoryVisible =
            !!historyView && !historyView.classList.contains('hidden');

        return `
        <button class="ghost-button${isHistoryVisible ? ' hidden' : ''}" type="button" id="giveaway-history-toggle">History</button>
        <button class="ghost-button${isHistoryVisible ? '' : ' hidden'}" type="button" id="giveaway-history-back">Back</button>
    `;
    };

    const bindGiveawayHeaderActions = () => {
      const historyToggle = document.getElementById('giveaway-history-toggle');
      const historyBack = document.getElementById('giveaway-history-back');

      historyToggle?.addEventListener('click', () => toggleHistory(true));
      historyBack?.addEventListener('click', () => toggleHistory(false));
    };

    // Listen for page activation event to update header only when page is shown.
    // The handler is kept on the controller so re-running this script (e.g. a
    // forced refresh) replaces the previous listener instead of doubling up.
    const handleGiveawayPageActivate = (ev) => {
      if (ev.detail?.pageId === 'giveaway') {
        document.dispatchEvent(new CustomEvent('page:header', {
            detail: {
                title: 'Giveaway controls',
                subtitle: 'A dedicated control center for managing entries, giveaway states, and winner selection.',
                actionsHtml: buildHeaderActionsHtml(),
                bindHeaderActions: bindGiveawayHeaderActions,
            }
        }));
      }
    };

    if (window.pageControllers.__giveawayActivateHandler) {
      document.removeEventListener('page:activate', window.pageControllers.__giveawayActivateHandler);
    }
    document.addEventListener('page:activate', handleGiveawayPageActivate);
    window.pageControllers.__giveawayActivateHandler = handleGiveawayPageActivate;

// How long to wait for a roll_winner response before giving up. Rolls can
    // take minutes because winner verification is asynchronous.
    const ROLL_TIMEOUT = 5 * 60 * 1000;

    // True while a roll request is awaiting its server-side response. Used to
    // keep the main action button disabled and labeled "Rolling…" regardless
    // of any state_update re-renders that would otherwise overwrite the label.
    let rollActionPending = false;
    const mainAction = document.getElementById('giveaway-main-action');
    const finishAction = document.getElementById('giveaway-finish-action');
    const schedulerAction = document.getElementById('giveaway-scheduler-action');
    const resetButton = document.getElementById('giveaway-reset');
  const mainView = document.getElementById('giveaway-view');
  const historyView = document.getElementById('giveaway-history-view');
    const historyBody = document.getElementById('giveaway-history-body');
    const historyCount = document.getElementById('giveaway-history-count');
    const historyBadgeText = document.getElementById('giveaway-history-badge-text');
    const historyDetailModal = document.getElementById('giveaway-history-detail-modal');
    const historyDetailClose = document.getElementById('giveaway-history-detail-close');
    const historyDetailRecover = document.getElementById('giveaway-detail-recover');
    const historyDetailStatus = document.getElementById('giveaway-history-detail-status');
    const historyDetailEntries = document.getElementById('giveaway-detail-entries');
    const historyDetailWinners = document.getElementById('giveaway-detail-winners');
  const entriesCount = document.getElementById('giveaway-entries-count');
  const uniqueCount = document.getElementById('giveaway-unique-count');
  const runtime = document.getElementById('giveaway-runtime');
  const status = document.getElementById('giveaway-status');
  const winnersCount = document.getElementById('giveaway-winners-count');
  const stateCopy = document.getElementById('giveaway-state-copy');
  const activityLog = document.getElementById('giveaway-activity-log');
  const entriesBody = document.getElementById('giveaway-entries-body');
    const winnersBody = document.getElementById('giveaway-winners-body');
    const rollModal = document.getElementById("giveaway-roll-modal");
    const rollMessage = document.getElementById("giveaway-roll-message");
    const rollCancel = document.getElementById("giveaway-roll-cancel");
    const rollConfirm = document.getElementById("giveaway-roll-confirm");
    const schedulerModal = document.getElementById("giveaway-scheduler-modal");
    const schedulerSummary = document.getElementById("giveaway-scheduler-summary");
    const schedulerCancel = document.getElementById("giveaway-scheduler-cancel");
    const schedulerConfirm = document.getElementById("giveaway-scheduler-confirm");
    const pityCurveToggle = document.getElementById("giveaway-curve-toggle");
    const pityCurveModal = document.getElementById("giveaway-pity-curve-modal");
    const pityCurveClose = document.getElementById("giveaway-pity-curve-close");
    const pityCurveSave = document.getElementById("giveaway-pity-curve-save");
    const pityCurveChart = document.getElementById("giveaway-pity-curve-chart");
    const pityCurveStatus = document.getElementById("giveaway-pity-curve-status");
    const pityEnabledInput = document.getElementById("pity-enabled");
    const pityHardPityInput = document.getElementById("pity-hard-pity");
    const pityCurveExponentInput = document.getElementById("pity-curve-exponent");
    const pityCurveScaleInput = document.getElementById("pity-curve-scale");
    const pityPostHardPityWeightInput = document.getElementById("pity-post-hard-pity-weight");
    const pityMaxWeightInput = document.getElementById("pity-max-weight");
    const pityPreviewTier = document.getElementById("pity-preview-tier");
    const pityPreviewTickets = document.getElementById("pity-preview-tickets");
    let pityCurveSaving = false;
    const giveawayTitle = document.getElementById('giveaway-title');
    const giveawayReward = document.getElementById('giveaway-reward');
    const schedulerState = document.getElementById('scheduler-state');
    const schedulerLoop = document.getElementById('scheduler-loop');
    const schedulerCompleted = document.getElementById('scheduler-completed');
    const schedulerRuntime = document.getElementById('scheduler-runtime');
    const schedulerMode = document.getElementById('scheduler-mode');

    let titleDirty = false;
    let rewardDirty = false;
    let titleSaveTimeout = null;

    let toastTimeout = null;

    let historyDetailFilename = null;
    let historyDetailRequest = 0;
    let historyDetailTrigger = null;

    const rewardWrap = giveawayReward.closest('.giveaway-select-wrap');
    const rewardTrigger = document.getElementById('giveaway-reward-trigger');
    const rewardLabel = document.getElementById('giveaway-reward-label');
    const rewardMenu = document.getElementById('giveaway-reward-menu');
    let activeRewardIndex = giveawayReward.selectedIndex;
    let rewardOptions = [];

    function syncRewardDropdown() {
        const selectedOption = giveawayReward.options[giveawayReward.selectedIndex];
        if (selectedOption && rewardLabel) {
            rewardLabel.textContent = selectedOption.textContent.trim();
        }

        rewardOptions.forEach((option, index) => {
            const selected = option.dataset.value === giveawayReward.value;
            option.setAttribute('aria-selected', String(selected));
            option.classList.toggle('is-selected', selected);
            if (selected) activeRewardIndex = index;
        });
    }

    function setActiveRewardOption(index, moveFocus) {
        if (!rewardOptions.length) return;

        activeRewardIndex = (index + rewardOptions.length) % rewardOptions.length;
        rewardOptions.forEach((option, optionIndex) => {
            option.classList.toggle('is-active', optionIndex === activeRewardIndex);
        });

        if (moveFocus) rewardOptions[activeRewardIndex].focus();
    }

    function closeRewardDropdown(returnFocus = false) {
        rewardMenu?.classList.add('hidden');
        rewardWrap?.classList.remove('is-open');
        rewardTrigger?.setAttribute('aria-expanded', 'false');
        rewardOptions.forEach((option) => option.classList.remove('is-active'));
        if (returnFocus) rewardTrigger?.focus();
    }

    function openRewardDropdown(focusActiveOption = false) {
        rewardMenu?.classList.remove('hidden');
        rewardWrap?.classList.add('is-open');
        rewardTrigger?.setAttribute('aria-expanded', 'true');
        syncRewardDropdown();
        setActiveRewardOption(activeRewardIndex, focusActiveOption);
    }

    function selectRewardOption(value) {
        if (!value) return;
        giveawayReward.value = value;
        giveawayReward.dispatchEvent(new Event('change', { bubbles: true }));
        syncRewardDropdown();
        closeRewardDropdown(true);
    }

    function initializeRewardDropdown() {
        if (!rewardWrap || !rewardTrigger || !rewardLabel || !rewardMenu) return;

        rewardMenu.replaceChildren();
        rewardOptions = Array.from(giveawayReward.options).map((nativeOption) => {
            const option = document.createElement('div');
            const name = document.createElement('span');
            const category = document.createElement('span');
            const value = nativeOption.value;

            option.className = 'giveaway-reward-option';
            option.setAttribute('role', 'option');
            option.setAttribute('tabindex', '-1');
            option.dataset.value = value;
            name.className = 'giveaway-reward-option__name';
            name.textContent = nativeOption.textContent.trim();
            category.className = 'giveaway-reward-option__category';
            category.textContent = value.startsWith('Steam')
                ? 'STEAM'
                : value.includes('Pass')
                    ? 'PASS'
                    : 'Tier';
            option.append(name, category);
            option.addEventListener('click', () => selectRewardOption(value));
            rewardMenu.appendChild(option);
            return option;
        });

        rewardWrap.classList.add('has-custom-dropdown');
        rewardTrigger.classList.remove('hidden');
        syncRewardDropdown();

        rewardTrigger.onclick = () => {
            if (rewardWrap.classList.contains('is-open')) {
                closeRewardDropdown();
            } else {
                openRewardDropdown();
            }
        };
        rewardTrigger.onkeydown = (event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                const direction = event.key === 'ArrowDown' ? 1 : -1;
                if (!rewardWrap.classList.contains('is-open')) {
                    openRewardDropdown(true);
                    if (direction < 0) setActiveRewardOption(rewardOptions.length - 1, true);
                } else {
                    setActiveRewardOption(activeRewardIndex + direction, true);
                }
            } else if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                if (rewardWrap.classList.contains('is-open')) {
                    selectRewardOption(rewardOptions[activeRewardIndex]?.dataset.value);
                } else {
                    openRewardDropdown(true);
                }
            } else if (event.key === 'Escape' && rewardWrap.classList.contains('is-open')) {
                event.preventDefault();
                closeRewardDropdown();
            }
        };
        rewardMenu.onkeydown = (event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                setActiveRewardOption(activeRewardIndex + (event.key === 'ArrowDown' ? 1 : -1), true);
            } else if (event.key === 'Home' || event.key === 'End') {
                event.preventDefault();
                setActiveRewardOption(event.key === 'Home' ? 0 : rewardOptions.length - 1, true);
            } else if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                selectRewardOption(rewardOptions[activeRewardIndex]?.dataset.value);
            } else if (event.key === 'Escape') {
                event.preventDefault();
                closeRewardDropdown(true);
            } else if (event.key === 'Tab') {
                closeRewardDropdown();
            }
        };
        rewardWrap.onfocusout = (event) => {
            if (!event.relatedTarget || !rewardWrap.contains(event.relatedTarget)) {
                closeRewardDropdown();
            }
        };

        giveawayReward.addEventListener('change', syncRewardDropdown);

        const previousOutsideHandler = window.pageControllers.__giveawayRewardOutsideHandler;
        if (previousOutsideHandler) {
            document.removeEventListener('pointerdown', previousOutsideHandler);
        }
        const outsideHandler = (event) => {
            if (!rewardWrap.contains(event.target)) closeRewardDropdown();
        };
        document.addEventListener('pointerdown', outsideHandler);
        window.pageControllers.__giveawayRewardOutsideHandler = outsideHandler;
    }

    initializeRewardDropdown();

    const pitySettingInputs = [
        { key: 'hard_pity', input: pityHardPityInput, label: 'Hard pity' },
        { key: 'giveaway_curve_exponent', input: pityCurveExponentInput, label: 'Curve exponent' },
        { key: 'giveaway_curve_scale', input: pityCurveScaleInput, label: 'Curve scale' },
        { key: 'post_hard_pity_weight', input: pityPostHardPityWeightInput, label: 'Post-hard-pity weight' },
        { key: 'giveaway_max_weight', input: pityMaxWeightInput, label: 'Max weight' },
    ];

    function readPityCurveDraft(config) {
        if (!config) return { error: 'Pity settings are not available.' };

        const values = {};
        for (const { key, input, label } of pitySettingInputs) {
            if (!input || input.value.trim() === '' || !input.validity.valid) {
                return { error: `${label} has an invalid value.` };
            }
            values[key] = Number(input.value);
        }
        if (!pityEnabledInput) {
            return { error: 'Pity weighting control is unavailable.' };
        }

        const tickets = Number(pityPreviewTickets?.value);
        if (
            !Object.values(values).every(Number.isFinite) ||
            !Number.isInteger(values.hard_pity) ||
            values.hard_pity < 1 ||
            values.giveaway_curve_exponent < 0 ||
            values.giveaway_curve_scale < 0 ||
            values.post_hard_pity_weight < 0 ||
            values.giveaway_max_weight <= 0 ||
            !Number.isInteger(tickets) ||
            tickets < 1 ||
            !Number.isFinite(tickets)
        ) {
            return { error: 'Use positive whole numbers for pity and tickets, and non-negative curve values.' };
        }

        const maxEntries = Number(config.giveaway_max_entries);
        if (Number.isFinite(maxEntries) && maxEntries >= 1 && tickets > maxEntries) {
            return { error: `Tickets cannot exceed the configured max entries (${Math.trunc(maxEntries)}).` };
        }

        const tier = Number(pityPreviewTier?.value);
        const tierConfigKeys = {
            1: 'giveaway_tier1_mult',
            2: 'giveaway_tier2_mult',
            3: 'giveaway_tier3_mult',
            4: 'giveaway_prime_mult',
        };
        const multiplierKey = tierConfigKeys[tier];
        const multiplier = tier === 0 ? 1 : Number(config[multiplierKey]);
        if (!Number.isFinite(multiplier) || multiplier < 0) {
            return { error: 'The selected subscriber multiplier is not available.' };
        }

        return {
            values,
            pityEnabled: pityEnabledInput.checked,
            tickets,
            multiplier,
            tierName: pityPreviewTier?.selectedOptions[0]?.textContent || 'None',
        };
    }

    function renderPityCurve() {
        if (!pityCurveChart || !pityCurveStatus) return;

        const config = window.state?.giveaway?.config;
        const draft = readPityCurveDraft(config);
        if (draft.error) {
            pityCurveChart.innerHTML = '';
            pityCurveStatus.textContent = draft.error;
            pityCurveSave?.setAttribute('disabled', '');
            return;
        }

        const { values, pityEnabled, tickets, multiplier, tierName } = draft;
        const hardPity = values.hard_pity;
        const chartMaxPity = hardPity * 2;
        const sampleCount = Math.min(chartMaxPity, 200);
        const points = [];

        for (let i = 0; i <= sampleCount; i += 1) {
            const pity = (i / sampleCount) * chartMaxPity;
            const progress = Math.min(pity / Math.max(1, hardPity), 1);
            const curveWeight = 1 + (progress ** values.giveaway_curve_exponent) * values.giveaway_curve_scale;
            const pityWeight = pityEnabled
                ? curveWeight + Math.max(0, pity - hardPity) * values.post_hard_pity_weight
                : 1;
            const weight = Math.min(
                pityWeight * multiplier * tickets,
                values.giveaway_max_weight
            );
            points.push({ pity, weight });
        }

        let minWeight = Math.min(...points.map((point) => point.weight));
        let maxWeight = Math.max(...points.map((point) => point.weight));
        if (maxWeight - minWeight < 1e-9) {
            const chartPadding = Math.max(0.01, Math.abs(maxWeight) * 0.05);
            minWeight = Math.max(0, minWeight - chartPadding);
            maxWeight += chartPadding;
        }

        const width = 720;
        const height = 420;
        const padding = { left: 78, right: 24, top: 24, bottom: 66 };
        const plotWidth = width - padding.left - padding.right;
        const plotHeight = height - padding.top - padding.bottom;
        const x = (pity) => padding.left + (pity / chartMaxPity) * plotWidth;
        const y = (weight) =>
            padding.top + ((maxWeight - weight) / (maxWeight - minWeight)) * plotHeight;
        const xDivisions = Math.min(5, chartMaxPity);
        const grid = [];

        for (let i = 0; i <= xDivisions; i += 1) {
            const chartX = padding.left + (i / xDivisions) * plotWidth;
            const pityLabel = Math.round((i / xDivisions) * chartMaxPity);
            grid.push(`
                <line class="curve-grid" x1="${chartX}" y1="${padding.top}" x2="${chartX}" y2="${height - padding.bottom}" />
                <text class="curve-label" x="${chartX}" y="${height - padding.bottom + 22}" text-anchor="middle">${pityLabel}</text>
            `);
        }

        for (let i = 0; i <= 4; i += 1) {
            const chartY = padding.top + (i / 4) * plotHeight;
            const weightLabel = maxWeight - (i / 4) * (maxWeight - minWeight);
            grid.push(`
                <line class="curve-grid" x1="${padding.left}" y1="${chartY}" x2="${width - padding.right}" y2="${chartY}" />
                <text class="curve-label" x="${padding.left - 10}" y="${chartY + 4}" text-anchor="end">${weightLabel.toFixed(2)}×</text>
            `);
        }

        const path = points
            .map((point, index) =>
                `${index === 0 ? 'M' : 'L'}${x(point.pity).toFixed(2)},${y(point.weight).toFixed(2)}`
            )
            .join(' ');

        pityCurveChart.innerHTML = `
            <g>${grid.join('')}</g>
            <line class="curve-axis" x1="${padding.left}" y1="${height - padding.bottom}" x2="${width - padding.right}" y2="${height - padding.bottom}" />
            <line class="curve-axis" x1="${padding.left}" y1="${padding.top}" x2="${padding.left}" y2="${height - padding.bottom}" />
            <path class="curve-line" d="${path}" />
            <text class="curve-axis-label" x="${padding.left + plotWidth / 2}" y="${height - 12}" text-anchor="middle">Pity count</text>
            <text class="curve-axis-label" x="18" y="${padding.top + plotHeight / 2}" text-anchor="middle" transform="rotate(-90 18 ${padding.top + plotHeight / 2})">Effective weight</text>
        `;
        pityCurveStatus.textContent =
            `Pity ${pityEnabled ? 'enabled' : 'disabled'}  |  Weight: ${points[0].weight.toFixed(2)}× → ${points[points.length - 1].weight.toFixed(2)}×  |  ${tierName} ${multiplier.toFixed(2)}×  |  ${tickets} ticket${tickets === 1 ? '' : 's'}  |  Cap ${values.giveaway_max_weight}`;
        if (pityCurveSave) pityCurveSave.disabled = pityCurveSaving;
    }

    function loadPityCurveDraft() {
        const config = window.state?.giveaway?.config;
        for (const { key, input } of pitySettingInputs) {
            if (input) input.value = config?.[key] ?? '';
        }
        if (pityEnabledInput) {
            pityEnabledInput.checked = config?.pity_enabled !== false;
        }

        const maxEntries = Number(config?.giveaway_max_entries);
        if (pityPreviewTickets) {
            if (Number.isFinite(maxEntries) && maxEntries >= 1) {
                pityPreviewTickets.max = String(Math.trunc(maxEntries));
            } else {
                pityPreviewTickets.removeAttribute('max');
            }
            pityPreviewTickets.value = '1';
        }
        if (pityPreviewTier) pityPreviewTier.value = '0';
        renderPityCurve();
    }

    function closePityCurve() {
        pityCurveModal?.classList.add('hidden');
        pityCurveToggle?.focus();
    }

    async function savePityCurveSettings() {
        if (pityCurveSaving) return;

        const config = window.state?.giveaway?.config;
        const draft = readPityCurveDraft(config);
        if (draft.error) {
            renderPityCurve();
            return;
        }

        const changed = {};
        for (const { key } of pitySettingInputs) {
            if (Number(config[key]) !== draft.values[key]) {
                changed[key] = draft.values[key];
            }
        }
        if (config.pity_enabled !== draft.pityEnabled) {
            changed.pity_enabled = draft.pityEnabled;
        }

        if (Object.keys(changed).length === 0) {
            showToast('No pity settings changed.', 'info');
            closePityCurve();
            return;
        }

        const saveChanges = window.giveawaySettings?.saveGiveawayChanges;
        if (typeof saveChanges !== 'function') {
            showToast('Giveaway settings are not ready to save.', 'error');
            return;
        }

        pityCurveSaving = true;
        pityCurveSave.disabled = true;
        if (pityEnabledInput) pityEnabledInput.disabled = true;
        pitySettingInputs.forEach(({ input }) => {
            if (input) input.disabled = true;
        });
        if (pityPreviewTier) pityPreviewTier.disabled = true;
        if (pityPreviewTickets) pityPreviewTickets.disabled = true;
        try {
            if (await saveChanges(changed)) closePityCurve();
        } catch (error) {
            console.error('[Giveaway] Failed to save pity settings:', error);
            showToast('Failed to save pity settings.', 'error');
        } finally {
            pityCurveSaving = false;
            if (pityEnabledInput) pityEnabledInput.disabled = false;
            pitySettingInputs.forEach(({ input }) => {
                if (input) input.disabled = false;
            });
            if (pityPreviewTier) pityPreviewTier.disabled = false;
            if (pityPreviewTickets) pityPreviewTickets.disabled = false;
            renderPityCurve();
        }
    }

    pitySettingInputs.forEach(({ input }) => {
        input?.addEventListener('input', renderPityCurve);
    });
    pityEnabledInput?.addEventListener('change', renderPityCurve);
    pityPreviewTier?.addEventListener('change', renderPityCurve);
    pityPreviewTickets?.addEventListener('input', renderPityCurve);

    if (pityCurveToggle && pityCurveModal) {
        pityCurveToggle.onclick = () => {
            loadPityCurveDraft();
            pityCurveModal.classList.remove('hidden');
            pityCurveClose?.focus();
        };
        if (pityCurveClose) {
            pityCurveClose.onclick = closePityCurve;
        }
        if (pityCurveSave) {
            pityCurveSave.onclick = savePityCurveSettings;
        }
        pityCurveModal.onclick = (event) => {
            if (event.target === pityCurveModal) closePityCurve();
        };
        pityCurveModal.onkeydown = (event) => {
            if (event.key === 'Escape') closePityCurve();
        };
    }

    function scheduleGiveawaySave() {
        clearTimeout(titleSaveTimeout);

        titleSaveTimeout = setTimeout(async () => {
            if (!titleDirty && !rewardDirty) return;

            if (!window.connection || !window.connection.isConnected()) {
                console.log("Not connected, giveaway data not saved.");
                return;
            }

            const bridge = window.connection.getBridge();

            const response = await bridge.sendWithResponse(
                "giveaway_save_data",
                {
                    data: {
                        title: giveawayTitle.value,
                        prize: giveawayReward.value
                    }
                }
            );

            if (response.ok) {
                console.log("Giveaway data saved.");
                titleDirty = false;
                rewardDirty = false;
            } else {
                console.error("Failed to save giveaway data:", response.error);
            }

        }, 1000);
    }

    giveawayTitle.addEventListener("input", () => {
        titleDirty = true;
        scheduleGiveawaySave();
    });

    giveawayReward.addEventListener("change", () => {
        rewardDirty = true;
        scheduleGiveawaySave();
    });

    async function showToast(message, tone = 'info', timeout = 2200, onConfirm = null) {
        let toast = document.getElementById('giveaway-toast');

        if (!toast) {

            toast = document.createElement('div');
            toast.id = 'giveaway-toast';

            document.body.appendChild(toast);

        } else if (toast.classList.contains("is-visible")) {

            toast.classList.remove("is-visible");

            await new Promise(resolve =>
                setTimeout(resolve, 150)
            );

        }

        toast.className =
            `giveaway-toast giveaway-toast--${tone}`;
        toast.classList.remove("is-visible");

        toast.innerHTML = `
            <div class="giveaway-toast__content">

                <div class="giveaway-toast__icon"></div>

                <div class="giveaway-toast__body">

                    <h4 class="giveaway-toast__title"></h4>

                    <p class="giveaway-toast__message"></p>

                    ${onConfirm
                            ? `
                    <div class="giveaway-toast__actions">
                        <button class="ghost-button giveaway-toast__cancel">
                            Cancel
                        </button>

                        <button class="giveaway-toast__confirm">
                            Confirm
                        </button>
                    </div>
                    `
                            : ""
                        }

                </div>

            </div>

            ${!onConfirm
                            ? `<div class="giveaway-toast__progress"></div>`
                            : ""
                        }
            `;


        const icon = toast.querySelector(".giveaway-toast__icon");
        const title = toast.querySelector(".giveaway-toast__title");
        const body = toast.querySelector(".giveaway-toast__message");

        const toneMap = {
            info: {
                icon: "ℹ",
                title: "Information"
            },

            success: {
                icon: "✓",
                title: "Success"
            },

            warning: {
                icon: "⚠",
                title: "Warning"
            },

            error: {
                icon: "✕",
                title: "Error"
            }
        };

        const current = toneMap[tone] || toneMap.info;

        icon.textContent = current.icon;
        title.textContent = current.title;
        body.textContent = message;

        requestAnimationFrame(() => {
            toast.classList.add("is-visible");
        });

        if (onConfirm) {

            const confirmBtn =
                toast.querySelector(".giveaway-toast__confirm");

            const cancelBtn =
                toast.querySelector(".giveaway-toast__cancel");

            cancelBtn.addEventListener("click", () => {
                toast.classList.remove("is-visible");
            });

            confirmBtn.addEventListener("click", async () => {

                toast.classList.remove("is-visible");

                await onConfirm();

            });

        }

        clearTimeout(toastTimeout);

        if (timeout > 0) {
            toastTimeout = setTimeout(() => {
                toast.classList.remove("is-visible");
            }, timeout);
        }
    }

  function formatSchedulerDuration(totalSeconds) {
    const elapsedSeconds = Math.max(0, Math.floor(totalSeconds));
    const hours = Math.floor(elapsedSeconds / 3600);
    const minutes = Math.floor((elapsedSeconds % 3600) / 60);
    const seconds = elapsedSeconds % 60;

    return hours > 0
      ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
      : `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  function formatSchedulerRuntime(schedulerRuntimeState) {
    const reportedRuntime = schedulerRuntimeState.runtime;
    if (typeof reportedRuntime === 'string' && reportedRuntime.trim()) {
      return reportedRuntime;
    }
    if (typeof reportedRuntime === 'number' && Number.isFinite(reportedRuntime) && reportedRuntime >= 0) {
      return formatSchedulerDuration(reportedRuntime);
    }

    const startedAt = Number(schedulerRuntimeState.runtime_started_at);
    if (!Number.isFinite(startedAt) || startedAt <= 0) return '00:00';

    const startSeconds = startedAt > 1e12 ? startedAt / 1000 : startedAt;
    return formatSchedulerDuration(Date.now() / 1000 - startSeconds);
  }

  // Update UI from server state
    function updateFromServerState() {
        if (!window.state) {
            return;
        }

        updateSchedulerVisibility();
        renderPityCurve();

        const runtimeState = window.state.runtime || {};
        const cacheState = window.state.cache || {};
        const gwState = runtimeState.gw_state || 'IDLE';
        const schedulerState = runtimeState.scheduler_state?.state || 'IDLE';

        const schedulerPanel = document.querySelector('.scheduler-stats');

        schedulerPanel?.classList.toggle(
            'is-running',
            schedulerState !== 'IDLE'
        );
    
        // Scheduler stats
        const schedulerRuntimeState = runtimeState.scheduler_state || {};
        const schedulerStateEl =document.getElementById('scheduler-state');
        const schedulerLoopEl = document.getElementById('scheduler-loop');
        const schedulerCompletedEl = document.getElementById('scheduler-completed');
        const schedulerRuntimeEl = document.getElementById('scheduler-runtime');
        const schedulerModeEl = document.getElementById('scheduler-mode');

        const schedulerStateLabels = {
            IDLE: "IDLE",
            WAITING_TO_START: "STARTING",
            RUNNING: "RUNNING",
            WAITING: "WAITING",
            HANDOFF: "HANDOFF",
        };

        schedulerStateEl.textContent =
            schedulerStateLabels[schedulerState] || schedulerState;

        schedulerLoopEl.textContent = `#${schedulerRuntimeState.current_loop ?? schedulerRuntimeState.loop ?? 0}`;
        schedulerCompletedEl.textContent = schedulerRuntimeState.completed_loops ?? schedulerRuntimeState.completed ?? 0;
        schedulerRuntimeEl.textContent = formatSchedulerRuntime(schedulerRuntimeState);
        const giveawayConfig = window.state.giveaway?.config || window.state.config?.giveaway || {};
        const autoRoll = giveawayConfig.scheduler_auto_roll;
        schedulerModeEl.textContent = schedulerRuntimeState.mode ||
            (typeof autoRoll === 'boolean' ? (autoRoll ? 'Auto roll' : 'Manual') : '—');

        // Scheduler button
        if (schedulerAction) {
            schedulerAction.textContent =
                schedulerState === 'IDLE'
                    ? 'Start Scheduler'
                    : 'Stop Scheduler';
        }

        const stepIdle = document.getElementById("step-idle");
        const stepStarted = document.getElementById("step-started");
        const stepRunning = document.getElementById("step-running");
        const stepRolling = document.getElementById("step-rolling");
      // Clear all beams
      [
          stepIdle,
          stepStarted,
          stepRunning,
          stepRolling
      ].forEach(el => el?.classList.remove("is-active"));

      // Status group
      if (gwState === "IDLE") {
          stepIdle?.classList.add("is-active");
      } else {
          stepStarted?.classList.add("is-active");
      }

      // State group
      if (gwState === "RUNNING") {
          stepRunning?.classList.add("is-active");
      } else if (gwState === "ROLLING") {
          stepRolling?.classList.add("is-active");
      }

      const recentWinners = cacheState.recent_winners || [];

      updateWinnersTable(recentWinners);

    // Update metrics from server state

      const entries = runtimeState.gw_entries_count || 0;
      const entriesList = runtimeState.gw_entries_list || [];
      const unique = entriesList.length;
      const runtimeVal = runtimeState.gw_runtime || '00:00';
      const winners = runtimeState.gw_winners_count || 0;
      const title = runtimeState.gw_title || "";
      const prize = runtimeState.gw_prize || "";
      const currentTitle = document.getElementById('giveaway-current-title');
      if (currentTitle) currentTitle.textContent = title || 'Untitled giveaway';

      if (!titleDirty) {
          giveawayTitle.value = title;
      }
      if (!rewardDirty && Array.from(giveawayReward.options).some((option) => option.value === prize)) {
          giveawayReward.value = prize;
      }
      syncRewardDropdown();

    // Update DOM
    entriesCount.textContent = entries;
    uniqueCount.textContent = unique;
    runtime.textContent = runtimeVal;
    winnersCount.textContent = winners;

    // Update status text
      const statusMap = {
          IDLE: "Ready",
          RUNNING: "Open",
          ROLLING: "Rolling"
      };

      status.textContent = statusMap[gwState] || "Ready";

    if (resetButton) {
      resetButton.title = 'Reset the current giveaway';
    }

    // Update phase-dependent UI
      const phaseMap = {
          IDLE: {
              buttonLabel: "Start Giveaway",
              copy: "No giveaway is active right now."
          },

          RUNNING: {
              buttonLabel: "Lock Giveaway",
              copy: "Entries are currently open and the live pool is active."
          },

          ROLLING: {
              buttonLabel: "Roll Winners",
              copy: "Winner Selection."
          },
      };

      const phaseState = phaseMap[gwState] ?? phaseMap.IDLE;
      // Leave the main action label alone while a roll request is pending so a
      // live state_update re-render doesn't overwrite our "Rolling…" busy label.
      if (!rollActionPending) {
          mainAction.textContent = phaseState.buttonLabel;
      }

        // Scheduler button
      if (schedulerAction) {
            schedulerAction.textContent =
                schedulerState === 'IDLE'
                    ? 'Start Scheduler'
                    : 'Stop Scheduler';
        }

      if (gwState === "ROLLING") {
          finishAction.classList.remove("hidden");
      } else {
          finishAction.classList.add("hidden");
      }

      stateCopy.textContent = phaseState.copy;

      // Update activity log from server
      const activity = runtimeState.gw_activity || [];
      if (activityLog) {
          activityLog.innerHTML = activity
              .slice(0, 11)
              .map(msg => `<li>${msg}</li>`)
              .join('');
      }

      // Update entries table from server
      if (entriesBody) {
          entriesBody.innerHTML = entriesList.map(entry => `
        <tr>
            <td>${entry.username}</td>
            <td>${entry.weight}</td>
            <td>${entry.odds}</td>
        </tr>
    `).join('');
      }
  }

  // Subscribe to state changes
  window.state.subscribe(() => {
    updateFromServerState();
  });

  // Initial render
  updateFromServerState();

  window.pageControllers.__giveawayStreamViewDispose?.();
  if (typeof streamViewModule?.init === 'function') {
    window.pageControllers.__giveawayStreamViewDispose = streamViewModule.init({
      state: window.state,
      button: document.getElementById('giveaway-open-streamview'),
      onError: (message) => showToast(message, 'error'),
      onAction: executeGiveawayStreamAction,
    });
  }

  // The server only includes "giveaway_history" in a state push when its data
  // actually changed, so its presence marks "fresh history data arrived".
  // We listen on the bridge (which sees each raw pushed snapshot) instead of
  // state.subscribe, whose callbacks fire after merging and cannot tell
  // whether a specific push carried the key.
  const handleGiveawayHistoryPush = (snapshot) => {
    if (
      !snapshot ||
      typeof snapshot !== 'object' ||
      !Object.prototype.hasOwnProperty.call(snapshot, 'giveaway_history')
    ) {
      return;
    }

    // Refresh only while the view is open; opening it renders anyway.
    if (historyView && !historyView.classList.contains('hidden')) {
      renderHistoryList();
    }
  };

  // Drop any handler registered by a previous run of this script (forced
  // refresh) so listeners don't stack up, then register ours.
  const previousHistoryHandler =
    window.pageControllers.__giveawayHistoryBridgeHandler;
  if (previousHistoryHandler) {
    window.connection?.getBridge?.()?.removeStateUpdate?.(
      previousHistoryHandler
    );
  }
  window.connection?.getBridge?.()?.onStateUpdate?.(handleGiveawayHistoryPush);
  window.pageControllers.__giveawayHistoryBridgeHandler =
    handleGiveawayHistoryPush;

  // Small HTML escape helpers so archive data cannot break the history tables.
    const escapeHtml = (value) =>
      String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const escapeAttr = (value) =>
      String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    function getHistoryRecords() {
      return (
        window.state?.giveaway_history ||
        window.state?.raw?.giveaway_history ||
        []
      );
    }

    function formatHistoryCount(value) {
      const count = Number(value);
      return Number.isFinite(count) ? count.toLocaleString() : '0';
    }

    function formatHistoryTimestamp(value) {
      const timestamp = String(value || '');
      const parts = timestamp.match(/^(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})$/);
      const date = parts
        ? new Date(
            Number(parts[1]),
            Number(parts[2]) - 1,
            Number(parts[3]),
            Number(parts[4]),
            Number(parts[5]),
            Number(parts[6])
          )
        : new Date(timestamp);

      if (!Number.isFinite(date.getTime())) return timestamp || '—';
      return new Intl.DateTimeFormat(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(date);
    }

    function renderHistoryList() {
      if (!historyBody) return;

      const records = getHistoryRecords();
      const sorted = [...records].sort((a, b) =>
        String(b.id || b.timestamp || '').localeCompare(
          String(a.id || a.timestamp || '')
        )
      );

      if (historyCount) {
        historyCount.textContent = formatHistoryCount(sorted.length);
      }
      if (historyBadgeText) {
        historyBadgeText.textContent = `${formatHistoryCount(sorted.length)} archived`;
      }

      if (!sorted.length) {
        historyBody.innerHTML =
          '<tr><td colspan="6" class="giveaway-empty-cell">No saved giveaways yet.</td></tr>';
        return;
      }

      historyBody.innerHTML = sorted
        .map((record) => {
          const winnerNames = Array.isArray(record.winners)
            ? record.winners
                .map((winner) =>
                  winner && typeof winner === 'object'
                    ? winner.username || winner.name || ''
                    : String(winner || '')
                )
                .filter(Boolean)
            : [];
          const visibleWinners = winnerNames.slice(0, 2);
          const remainingWinnerCount = winnerNames.length - visibleWinners.length;
          const winnerSummary = visibleWinners.length
            ? `<span class="giveaway-history-winners-summary" title="${escapeAttr(winnerNames.join(', '))}">${escapeHtml(visibleWinners.join(', '))}${remainingWinnerCount > 0 ? `<small>+${formatHistoryCount(remainingWinnerCount)} more</small>` : ''}</span>`
            : 'No winner';
          const filename = String(record.filename || '');
          const entryCount = Number(record.entry_count);
          const entrantsCount = Array.isArray(record.entrants)
            ? record.entrants.length
            : null;
          const ticketLabel = Number.isFinite(entryCount)
            ? formatHistoryCount(entryCount)
            : '—';
          const title = record.title || 'Untitled giveaway';

          return `
            <tr>
              <td><span class="giveaway-history-title"><strong>${escapeHtml(title)}</strong><small>Archived</small></span></td>
              <td>${escapeHtml(formatHistoryTimestamp(record.timestamp))}</td>
              <td>${ticketLabel}${entrantsCount === null ? '' : `<small class="giveaway-history-subcount">${formatHistoryCount(entrantsCount)} unique</small>`}</td>
              <td>${winnerSummary}</td>
              <td>${escapeHtml(record.prize || '—')}</td>
              <td><button class="giveaway-text-button giveaway-history-details-button" type="button" data-giveaway-details="${escapeAttr(filename)}" ${filename ? '' : 'disabled'}>Details</button></td>
            </tr>
          `;
        })
        .join('');
    }

    function setHistoryDetailStatus(message) {
      if (historyDetailStatus) historyDetailStatus.textContent = message;
    }

    function normalizeArchiveId(value) {
      return value === null || value === undefined ? '' : String(value);
    }

    function getArchiveEntryIds(entry) {
      if (!entry || typeof entry !== 'object') return [];
      return ['mb_id', 'user_id', 'twitch_id', 'id']
        .map((key) => normalizeArchiveId(entry[key]))
        .filter(Boolean);
    }

    function renderGiveawayHistoryDetail(record, detail) {
      const entries = detail.entries;
      const winners = detail.winners;
      const entrantGroups = new Map();
      const nameById = new Map();

      entries.forEach((entry, index) => {
        const isObject = entry && typeof entry === 'object';
        const username = isObject
          ? String(entry.username || entry.name || '')
          : String(entry || '');
        const identifiers = getArchiveEntryIds(entry);
        const primaryId = identifiers[0];
        const key = primaryId
          ? `id:${primaryId}`
          : username
            ? `name:${username.toLowerCase()}`
            : `row:${index}`;
        let group = entrantGroups.get(key);
        if (!group) {
          group = { username: username || 'Unknown entrant', tickets: 0, ids: new Set() };
          entrantGroups.set(key, group);
        } else if (group.username === 'Unknown entrant' && username) {
          group.username = username;
        }
        group.tickets += 1;
        identifiers.forEach((id) => {
          group.ids.add(id);
          if (username && !nameById.has(id)) nameById.set(id, username);
        });
      });

      const winnerIds = new Set();
      const winnerNames = winners.map((winner) => {
        if (winner && typeof winner === 'object') {
          const ids = getArchiveEntryIds(winner);
          ids.forEach((id) => winnerIds.add(id));
          const name = winner.username || winner.name;
          if (name) return String(name);
          return ids.map((id) => nameById.get(id)).find(Boolean) || 'Unknown winner';
        }
        const id = normalizeArchiveId(winner);
        if (id) winnerIds.add(id);
        return nameById.get(id) || id || 'Unknown winner';
      });

      const title = record.title || detail.title || 'Untitled giveaway';
      const timestamp = detail.timestamp || record.timestamp || '—';
      const prize = detail.prize || record.prize || '—';
      document.getElementById('giveaway-history-detail-title').textContent = title;
      document.getElementById('giveaway-history-detail-subtitle').textContent =
        `${timestamp} · ${prize}`;
      document.getElementById('giveaway-detail-ticket-count').textContent =
        formatHistoryCount(Number.isFinite(Number(detail.entry_count)) ? detail.entry_count : entries.length);
      document.getElementById('giveaway-detail-entrant-count').textContent =
        formatHistoryCount(entrantGroups.size);
      document.getElementById('giveaway-detail-winner-count').textContent =
        formatHistoryCount(winners.length);

      if (historyDetailWinners) {
        historyDetailWinners.innerHTML = winnerNames.length
          ? winnerNames
              .map((name) => `<li class="giveaway-history-winner">${escapeHtml(name)}</li>`)
              .join('')
          : '<li class="giveaway-history-empty-row">No winners recorded.</li>';
      }

      if (historyDetailEntries) {
        const rows = [...entrantGroups.values()];
        historyDetailEntries.innerHTML = rows.length
          ? rows
              .map((entrant) => {
                const isWinner = [...entrant.ids].some((id) => winnerIds.has(id));
                return `
                  <tr>
                    <td>${escapeHtml(entrant.username)}</td>
                    <td>${formatHistoryCount(entrant.tickets)}</td>
                    <td><span class="giveaway-history-result${isWinner ? ' is-winner' : ''}">${isWinner ? 'Winner' : 'Entered'}</span></td>
                  </tr>
                `;
              })
              .join('')
          : '<tr><td colspan="3" class="giveaway-empty-cell">No entrants recorded.</td></tr>';
      }

      setHistoryDetailStatus('');
    }

    function closeGiveawayHistoryDetail(restoreFocus = true) {
      historyDetailFilename = null;
      historyDetailRequest += 1;
      historyDetailModal?.classList.add('hidden');
      if (restoreFocus && historyDetailTrigger?.isConnected) historyDetailTrigger.focus();
      historyDetailTrigger = null;
    }

    async function openGiveawayHistoryDetail(filename, trigger) {
      if (!filename || !historyDetailModal) return;

      const record = getHistoryRecords().find((item) => item.filename === filename);
      if (!record) return;

      historyDetailFilename = filename;
      historyDetailTrigger = trigger;
      const requestId = ++historyDetailRequest;
      document.getElementById('giveaway-history-detail-title').textContent =
        record.title || 'Untitled giveaway';
      document.getElementById('giveaway-history-detail-subtitle').textContent =
        'Loading archived giveaway…';
      setHistoryDetailStatus('Loading archived giveaway details…');
      document.getElementById('giveaway-detail-ticket-count').textContent = '—';
      document.getElementById('giveaway-detail-entrant-count').textContent = '—';
      document.getElementById('giveaway-detail-winner-count').textContent = '—';
      if (historyDetailWinners) {
        historyDetailWinners.innerHTML =
          '<li class="giveaway-history-empty-row">Loading winners…</li>';
      }
      if (historyDetailEntries) {
        historyDetailEntries.innerHTML =
          '<tr><td colspan="3" class="giveaway-empty-cell">Loading entries…</td></tr>';
      }
      if (historyDetailRecover) historyDetailRecover.disabled = true;
      historyDetailModal.classList.remove('hidden');
      historyDetailClose?.focus();

      try {
        const connection = window.connection;
        const bridge = connection?.getBridge?.();
        if (!bridge || !connection.isConnected()) {
          throw new Error('Not connected to the bot server.');
        }

        const response = await bridge.sendWithResponse(
          'get_giveaway_history_detail',
          { filename }
        );
        if (!response?.ok) {
          throw new Error(response?.error || 'The archive request was rejected.');
        }

        let detail = response.result;
        if (detail && typeof detail === 'object' && Object.prototype.hasOwnProperty.call(detail, 'ok')) {
          if (!detail.ok) {
            throw new Error(detail.error || 'The archive could not be loaded.');
          }
          detail = detail.result;
        }
        if (!detail || !Array.isArray(detail.entries) || !Array.isArray(detail.winners)) {
          throw new Error('The archived giveaway has an invalid format.');
        }
        if (requestId !== historyDetailRequest || historyDetailFilename !== filename) return;

        renderGiveawayHistoryDetail(record, detail);
        if (historyDetailRecover) historyDetailRecover.disabled = false;
      } catch (error) {
        if (requestId !== historyDetailRequest || historyDetailFilename !== filename) return;
        console.error('[Giveaway] Archive detail load failed:', error);
        setHistoryDetailStatus(`Could not load giveaway details: ${error.message}`);
      }
    }

    async function recoverGiveawayHistory() {
      if (!historyDetailFilename || !historyDetailRecover) return;

      historyDetailRecover.disabled = true;
      setHistoryDetailStatus('Recovering archived giveaway…');
      try {
        const connection = window.connection;
        const bridge = connection?.getBridge?.();
        if (!bridge || !connection.isConnected()) {
          throw new Error('Not connected to the bot server.');
        }

        const response = await bridge.sendWithResponse('recover_from_history', {
          history_filename: historyDetailFilename,
        });
        if (!response?.ok || response.result === false) {
          throw new Error(response?.error || 'The giveaway could not be recovered.');
        }

        closeGiveawayHistoryDetail(false);
        showToast('Giveaway recovered.', 'info');
        toggleHistory(false);
        document.getElementById('giveaway-history-toggle')?.focus();
      } catch (error) {
        console.error('[Giveaway] Archive recovery failed:', error);
        setHistoryDetailStatus(`Could not recover giveaway: ${error.message}`);
        historyDetailRecover.disabled = false;
      }
    }

  function toggleHistory(showHistory) {
    const historyToggle = document.getElementById('giveaway-history-toggle');
    const historyBack = document.getElementById('giveaway-history-back');

    mainView.classList.toggle('hidden', showHistory);
    historyView.classList.toggle('hidden', !showHistory);
    historyToggle?.classList.toggle('hidden', showHistory);
    historyBack?.classList.toggle('hidden', !showHistory);

    if (showHistory) {
      renderHistoryList();
    }
  }

    historyBody?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-giveaway-details]');
      if (button) {
        openGiveawayHistoryDetail(button.dataset.giveawayDetails, button);
      }
    });
    historyDetailClose?.addEventListener('click', () => closeGiveawayHistoryDetail());
    historyDetailModal?.addEventListener('click', (event) => {
      if (event.target === historyDetailModal) closeGiveawayHistoryDetail();
    });
    historyDetailModal?.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeGiveawayHistoryDetail();
    });
    document.querySelectorAll('[data-giveaway-history-close]').forEach((button) => {
      button.addEventListener('click', () => closeGiveawayHistoryDetail());
    });
    historyDetailRecover?.addEventListener('click', recoverGiveawayHistory);

  // Reset button - sends command to server
    resetButton.addEventListener('click', () => {
        const gwState = window.state.runtime?.gw_state || 'IDLE';
        const winners = window.state.runtime?.gw_winners_count || 0;

        if (gwState === 'IDLE') {
            showToast('Nothing to reset while the giveaway is idle.', 'warning', 3000);
            return;
        }

        if (winners > 0) {
            showToast('Reset is unavailable because a winner has already been selected.', 'warning', 3000);
            return;
        }

        showToast(
            'Are you sure you want to reset? This action is irreversible.',
            'warning',
            3000,
            resetGiveaway
        );
    });

    function updateWinnersTable(winners) {

        if (!winnersBody) return;

        winnersBody.innerHTML = [...winners]
            .reverse()
            .slice(0, 7)
            .map(winner => {

                let claimLabel = "Pending 🟡";

                if (winner.claim === "pending") {
                    claimLabel = "Pending 🟡";
                } else if (winner.claim === "claimed") {
                    claimLabel = "Claimed 🔵";
                } else if (winner.claim === "liquidated") {
                    claimLabel = "Liquidated 🟣";
                } else if (winner.claim === "sent") {
                    claimLabel = "Sent ⚪";
                } else if (winner.claim === "delivered") {
                    claimLabel = "Delivered 🟢";
                } else if (winner.claim === "voided") {
                    claimLabel = "Voided 🔴";
                }

                return `
                <tr>
                    <td>${winner.username}</td>
                    <td>${claimLabel}</td>
                </tr>
            `;
            })
            .join('');
    }

    async function sendGiveawayCommand(
        command,
        successMessage,
        timeout = 10000,
        successTone = "info",
        payload = {}
    ) {
        if (!window.connection || !window.connection.isConnected()) {
            showToast("Not connected to server.", "warning");
            return { ok: false, error: 'Not connected to server.' };
        }

        const bridge = window.connection.getBridge();
        const response = await bridge.sendWithResponse(command, payload || {}, timeout);

        if (response.ok) {
            if (successMessage) {
                showToast(successMessage, successTone);
            }
            return { ...response, ok: true };
        } else {
            showToast(`Failed: ${response.error}`, "warning");
            return { ...response, ok: false, error: response.error || 'Command failed.' };
        }
    }

    // Rolls can take minutes to resolve (async verification), so disable the
    // button and put it in a busy state until the server responds.
    async function runRollWinner(successMessage, pendingMessage = "Rolling winner...") {
        if (rollActionPending) {
            return { ok: false, error: 'A winner roll is already in progress.' };
        }
        rollActionPending = true;
        mainAction.disabled = true;
        mainAction.textContent = "Rolling…";
        showToast(pendingMessage, "info", 0);
        try {
            const entriesBeforeRoll = [...(window.state?.runtime?.gw_entries_list || [])];
            const response = await sendGiveawayCommand(
                "roll_winner",
                null,
                ROLL_TIMEOUT,
                "success"
            );
            if (!response.ok) return response;

            const winnerMbId = response.result;
            if (winnerMbId == null) {
                const error = "No winner details were returned. The roll may have failed or been skipped.";
                showToast(error, "warning");
                return { ok: false, error };
            }

            const entries = window.state?.runtime?.gw_entries_list || [];
            const winner = [...entries, ...entriesBeforeRoll].find(
                (entry) => String(entry.mb_id) === String(winnerMbId)
            );
            const winnerName = winner?.username || winner?.twitch_username || '';
            if (!winnerName) {
                const message = 'A winner was selected, but their username could not be matched to the entry list.';
                showToast(message, "warning");
                return { ok: true, winnerName: '', message };
            }

            const message = `${successMessage} ${winnerName}`;
            showToast(message, "success");
            return { ok: true, winnerName, message };
        } catch (error) {
            console.error("[Giveaway] Winner roll failed:", error);
            const errorMessage = error instanceof Error ? error.message : String(error);
            showToast(`Roll failed: ${errorMessage}`, "error");
            return { ok: false, error: errorMessage };
        } finally {
            rollActionPending = false;
            mainAction.disabled = false;
            // Re-render now so the label reflects the actual server state
            // instead of remaining on the overridden "Rolling…" text.
            updateFromServerState();
        }
    }

    async function prepareRollForStreamView(pendingMessage) {
        if (rollActionPending) {
            return { ok: false, error: 'A winner roll is already in progress.' };
        }
        rollActionPending = true;
        mainAction.disabled = true;
        mainAction.textContent = "Rolling…";
        showToast(pendingMessage, "info", 0);
        try {
            const response = await sendGiveawayCommand(
                "prepare_giveaway_roll",
                null,
                ROLL_TIMEOUT
            );
            if (!response.ok) return response;

            const candidate = response.result;
            if (!candidate || candidate.success !== true || typeof candidate.roll_id !== 'string') {
                const error = candidate?.code
                    ? `Could not prepare the winner reveal (${candidate.code}).`
                    : 'The server did not return a pending winner roll.';
                showToast(error, "warning");
                return { ok: false, code: candidate?.code, error };
            }

            const winnerName =
                typeof candidate.winner_username === 'string' && candidate.winner_username.trim()
                    ? candidate.winner_username.trim()
                    : candidate.winner_mb_id != null
                        ? String(candidate.winner_mb_id)
                        : '';
            if (!winnerName) {
                const error = 'The server returned a pending roll without a winner identity.';
                showToast(error, "error");
                return { ok: false, code: 'INVALID_CANDIDATE', error };
            }

            showToast('Winner selected. StreamView is revealing the result…', "info", 0);
            return {
                ok: true,
                winnerName,
                rollId: candidate.roll_id,
                expiresInSeconds: candidate.expires_in_seconds,
            };
        } catch (error) {
            console.error("[Giveaway] StreamView winner preparation failed:", error);
            const errorMessage = error instanceof Error ? error.message : String(error);
            showToast(`Roll failed: ${errorMessage}`, "error");
            return { ok: false, error: errorMessage };
        } finally {
            rollActionPending = false;
            mainAction.disabled = false;
            updateFromServerState();
        }
    }

    async function resetGiveaway() {
        const gwState = window.state.runtime?.gw_state || 'IDLE';
        const winners = window.state.runtime?.gw_winners_count || 0;
        if (gwState === 'IDLE') {
            const error = 'Nothing to reset while the giveaway is idle.';
            showToast(error, 'warning', 3000);
            return { ok: false, error };
        }
        if (winners > 0) {
            const error = 'Reset is unavailable because a winner has already been selected.';
            showToast(error, 'warning', 3000);
            return { ok: false, error };
        }

        const response = await sendGiveawayCommand('reset_giveaway', null);
        if (!response.ok) return response;
        const message = 'Giveaway reset successfully.';
        showToast(message, 'info');
        return { ok: true, message };
    }

    async function rollNextWinner() {
        if ((window.state.runtime?.gw_state || 'IDLE') !== 'ROLLING') {
            return { ok: false, error: 'The giveaway is not currently rolling.' };
        }
        const winnerNumber = (window.state.runtime?.gw_winners_count || 0) + 1;
        return prepareRollForStreamView(
            `Rolling winner #${winnerNumber}...`
        );
    }

    async function executeGiveawayStreamAction(action, payload) {
        const commands = {
            start: ['start_giveaway', 'Giveaway started.'],
            lock: ['lock_giveaway', 'Entries locked.'],
            finish: ['stop_giveaway', 'Giveaway finished.'],
        };

        if (action === 'roll') return rollNextWinner();
        if (action === 'confirm-roll') {
            if (typeof payload?.rollId !== 'string' || !payload.rollId) {
                return { ok: false, code: 'INVALID_ROLL_ID', error: 'The roll ID is missing.' };
            }
            const response = await sendGiveawayCommand(
                'confirm_giveaway_roll',
                null,
                ROLL_TIMEOUT,
                'info',
                { roll_id: payload.rollId }
            );
            if (!response.ok) return response;

            const result = response.result;
            if (!result || result.success !== true) {
                const code = result?.code || 'CONFIRM_FAILED';
                if (code === 'VERIFICATION_PENDING') {
                    return {
                        ok: false,
                        code,
                        error: result.message || 'Winner verification is still pending. Retry confirmation shortly.',
                    };
                }
                return {
                    ok: false,
                    code,
                    committed: result?.committed === true,
                    error: result?.message || `Winner confirmation failed (${code}).`,
                };
            }
            const message = `Winner finalized: ${result.winner_username || 'selected viewer'}.`;
            showToast(message, 'success');
            return { ok: true, message };
        }
        if (action === 'reset') return resetGiveaway();
        if (action === 'pity-toggle') {
            if (typeof payload?.enabled !== 'boolean') {
                return { ok: false, error: 'The pity weighting value is invalid.' };
            }
            const saveChanges = window.giveawaySettings?.saveGiveawayChanges;
            if (typeof saveChanges !== 'function') {
                return { ok: false, error: 'Giveaway settings are not ready to save.' };
            }
            const currentEnabled =
                window.state?.giveaway?.config?.pity_enabled !== false;
            if (currentEnabled === payload.enabled) {
                return {
                    ok: true,
                    message: `Pity weighting is already ${payload.enabled ? 'on' : 'off'}.`,
                };
            }
            const saved = await saveChanges({ pity_enabled: payload.enabled });
            return saved
                ? {
                    ok: true,
                    message: `Pity weighting ${payload.enabled ? 'enabled' : 'disabled'}.`,
                }
                : { ok: false, error: 'Failed to save pity weighting.' };
        }
        if (action === 'pity-curve') {
            if (!pityCurveToggle || !pityCurveModal) {
                return { ok: false, error: 'The pity curve controls are unavailable.' };
            }
            pityCurveToggle.click();
            return { ok: true, message: 'Pity curve opened in the Giveaway controls.' };
        }

        const command = commands[action];
        if (!command) return { ok: false, error: 'Unknown Giveaway action.' };
        const expectedState = { start: 'IDLE', lock: 'RUNNING', finish: 'ROLLING' }[action];
        if ((window.state.runtime?.gw_state || 'IDLE') !== expectedState) {
            return { ok: false, error: `Cannot ${action} while the giveaway is ${window.state.runtime?.gw_state || 'IDLE'}.` };
        }
        const response = await sendGiveawayCommand(command[0], command[1]);
        return response.ok ? { ok: true, message: command[1] } : response;
    }

    if (schedulerAction) {
        schedulerAction.addEventListener('click', async () => {
            const schedulerState =
                window.state.runtime?.scheduler_state?.state || 'IDLE';

            if (schedulerState === 'IDLE') {
                showSchedulerModal(async () => {
                    await sendGiveawayCommand(
                        'start_scheduler',
                        'Scheduler started.'
                    );
                });

                return;
            }

            await sendGiveawayCommand(
                'stop_scheduler',
                'Scheduler stopped.'
            );
        });
    }

    function showSchedulerModal(onConfirm) {
        if (!schedulerModal || !schedulerSummary) {
            console.warn("Scheduler modal missing");
            onConfirm();
            return;
        }

        const config = window.state?.giveaway?.config || {};

        const schedulerFields = [
            {
                key: "scheduler_runtime",
                label: "Runtime",
            },
            {
                key: "scheduler_min_entries",
                label: "Min Entries",
            },
            {
                key: "scheduler_loop_count",
                label: "Loop Count",
            },
            {
                key: "scheduler_loop_cooldown",
                label: "Loop Cooldown",
            },
            {
                key: "winner_per_loop",
                label: "Winners Per Loop",
            },
            {
                key: "scheduler_auto_roll",
                label: "Auto Roll",
            },
            {
                key: "scheduler_extension_seconds",
                label: "Extension Seconds",
            },
            {
                key: "scheduler_lock_after_min_seconds",
                label: "Lock After",
            },
        ];

        schedulerSummary.innerHTML = schedulerFields
            .map(({ key, label }) => {
                const value = config[key];

                let displayValue = value;

                if (typeof value === "boolean") {
                    displayValue = value ? "Enabled" : "Disabled";
                }

                if (value === undefined || value === null) {
                    displayValue = "—";
                }

                return `
                <div class="scheduler-summary-row">
                    <span>${label}</span>
                    <strong>${displayValue}</strong>
                </div>
            `;
            })
            .join("");

        schedulerModal.classList.remove("hidden");

        schedulerCancel.onclick = () => {
            schedulerModal.classList.add("hidden");
        };

        schedulerConfirm.onclick = async () => {
            schedulerModal.classList.add("hidden");
            await onConfirm();
        };
    }

    function showRollModal(onConfirm) {

        if (!rollModal) {
            console.warn("Roll modal missing");
            onConfirm();
            return;
        }

        const winnerNumber = (window.state.runtime?.gw_winners_count || 0) + 1;

        rollMessage.textContent =
            `Are you sure you want to roll winner #${winnerNumber}?`;

        rollModal.classList.remove("hidden");

        rollCancel.onclick = () => {
            rollModal.classList.add("hidden");
        };

        rollConfirm.onclick = async () => {
            rollModal.classList.add("hidden");
            await onConfirm();
        };
    }

    finishAction.addEventListener("click", async () => {
        await executeGiveawayStreamAction('finish');
    });


    mainAction.addEventListener("click", async () => {
        const gwState = window.state.runtime?.gw_state || "IDLE";
        const winners = window.state.runtime?.gw_winners_count || 0;

        if (gwState === "ROLLING") {
            const roll = () =>
                runRollWinner("Winner selected.", `Rolling winner #${winners + 1}...`);

            if (winners === 0) {
                await roll();
                return;
            }

            showToast(
                `Roll winner #${winners + 1}?`,
                "warning",
                0,
                roll
            );

            return;
        }

        switch (gwState) {
            case "IDLE":
                await executeGiveawayStreamAction('start');
                break;

            case "RUNNING":
                await executeGiveawayStreamAction('lock');
                break;

            case "ROLLING":
                showRollModal(async () => {
                    await runRollWinner("Winner selected.", "Rolling winner...");
                });
                break;
        }
    });

};

// Initialize the page
initGiveawayPage();