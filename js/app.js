/**
 * Comic Market 109 · Tokyo Big Sight 3D Venue & Navigation App Controller
 */
import {
  GEO_ORIGIN,
  FLOOR_Y,
  C109_DAYS,
  C109_OFFICIAL_GUIDE,
  HALLS,
  HALL_BY_ID,
  LANDMARKS,
  ALL_BOOTHS,
  CIRCLE_BLOCKS,
  CORPORATE_BOOTHS,
  ACCESS_GATES,
  ACCESS_GATE_BY_ID,
  NAV_NODES,
  TRAFFIC_PHASES,
  buildGateStateMap,
  latLonToScene,
  sceneToLatLon,
  getSpacePositionInBlock,
  inferSpaceAtPointInBlock,
} from './venue-data.js';
import { findRoute, detectHallAtPosition } from './pathfinder.js';
import { BigSightScene3D } from './scene3d.js';
import { IndoorPDREngine, computeCompassAndPitchFromEvent } from './pdr.js';
import {
  KNOWN_CIRCLES,
  CIRCLE_CATALOG_META,
  getKnownCirclesForDay,
  getKnownCirclesForBlock,
  getKnownCirclesAtSpace,
  searchKnownCircles,
} from './circle-catalog.js';
import {
  CORP_FREEBIES,
  CORP_FREEBIES_META,
  getCorpFreebieByCode,
  getCorpFreebiesByHall,
  searchCorpFreebies,
} from './corp-freebies.js';
import { getMailOrder } from './mail-order.js';
import { getDayPlan, buildDayPlanRouteLegs } from './day-plans.js';
import { TrackerStore, isDailyCorp } from './tracker-store.js';

const STORAGE_KEY = 'c109_bigsight_checklist_v1';
const CHECKLIST_DELETED_KEY = 'c109_bigsight_checklist_deleted_v1';
const TRAFFIC_STORAGE_KEY = 'c109_bigsight_traffic_v1';
const UI_STORAGE_KEY = 'c109_bigsight_ui_v1';

// No GPS callback for this long while the page is visible → restart the watch
const GPS_SILENCE_MS = 45000;
// After a signal loss, only a fix at least this precise may replace a position the user set by hand
const GPS_TAKEOVER_ACCURACY_M = 25;

const EVENT_DATE_TO_DAY = { '2026-12-29': 1, '2026-12-30': 2, '2026-12-31': 3 };

/** Current date & minute-of-day at the venue (always Japan time, whatever timezone the phone uses). */
function getVenueClock(nowMs = Date.now()) {
  const jst = new Date(nowMs + 9 * 60 * 60 * 1000);
  const dateKey = jst.toISOString().slice(0, 10);
  return {
    dateKey,
    day: EVENT_DATE_TO_DAY[dateKey] || null,
    minutes: jst.getUTCHours() * 60 + jst.getUTCMinutes(),
    timeText: jst.toISOString().slice(11, 16),
  };
}

/**
 * Traffic phase in force right now, read from each phase's own timeRange ("12:30–15:30").
 * Falls back to 'peak' outside opening hours, or when the viewed day is not today (= planning ahead).
 */
function getTrafficPhaseForClock(clock, viewedDay) {
  if (clock.day !== null && clock.day === viewedDay) {
    for (const phase of Object.values(TRAFFIC_PHASES)) {
      const m = /(\d{1,2}):(\d{2})\D+(\d{1,2}):(\d{2})/.exec(phase.timeRange || '');
      if (!m) continue;
      const from = Number(m[1]) * 60 + Number(m[2]);
      const to = Number(m[3]) * 60 + Number(m[4]);
      if (clock.minutes >= from && clock.minutes < to) return phase.id;
    }
  }
  return 'peak';
}

class C109App {
  constructor() {
    const clock = getVenueClock();
    this.venueDateKey = clock.dateKey;
    const savedUi = this._loadUiState(clock);
    this.currentDay = savedUi.day;
    this.userPos = savedUi.pos || {
      x: 0,
      z: -72,
      floor: '2F',
      label: '入口广场 (2F室外)',
      nodeId: 'entrance_plaza',
      source: 'preset', // 'gps' | 'preset' | 'manual'
      accuracy: 8,
    };
    this.activeTarget = null;
    this.activeRoute = null;
    this.gpsWatchId = null;
    this.simTimer = null;
    this.fpvState = {
      active: false,
      freeRoam: false,
      playing: false,
      pdrDriven: false,
      sensorPitchEnabled: true,
      dist: 0,
      totalDist: 0,
      cumDists: [],
      speedIdx: 1, // 0: 1x (8 m/s), 1: 2x (16 m/s), 2: 4x (30 m/s)
      rafId: null,
      lastTs: 0,
      autoWalkTimer: null,
      wakeLock: null,
      toastTimer: null,
    };
    this.pdrAutoStepTimer = null;
    this.locatorState = {
      cat: 'kana_katakana',
      picked: null,
      spaceNum: 1,
      ab: 'a',
    };
    this.pdr = new IndoorPDREngine({
      onStep: (ev) => this._handlePDRStep(ev),
      onHeading: (ev) => this._handlePDRHeading(ev),
    });
    this.checklist = this._loadChecklist();
    const savedTraffic = this._loadTrafficState();
    this.trafficPhase = savedTraffic.phase;
    this.gateOverrides = savedTraffic.overrides;
    this.trafficManual = savedTraffic.manual; // true = user picked a phase / gate by hand today, so never auto-switch
    this.showAllGates = false;
    this.gateStates = buildGateStateMap(this.trafficPhase, this.gateOverrides);
    this.circleCatalogZone = 'ALL';
    this.freebieHall = 'ALL';
    this.freebieTier = 'ALL';
    this.freebieStatusFilter = 'ALL';
    this.freebieHighlight = false;
    this.lastCheckedCorpPos = null;
    this.tracker = new TrackerStore();
    this._snapshotChecklist();
    this.tracker.bindFavourites({
      exportFull: () => ({ checklist: this.checklist, checklistDeleted: this.checklistDeleted }),
      exportCompact: () => this._exportChecklistCompact(),
      merge: (raw) => this._mergeChecklist(raw),
    });
    this._bootImportNotice = this._checkIncomingSyncHash();
    this.planOverlayVisible = false;
    this.planPhaseFilter = 'ALL';
    this.planFocusStopId = null;
    this.hasCustomDestination = false;
    this.routeManuallyCleared = false;
    this.copilotCollapsed = false;
    this.lastPlanRouteStats = { totalDist: 0, normalMin: 0, crowdMin: 0 };

    this._cacheDom();
    this._initScene();
    this._populateStartPresets();
    this._renderOfficialGuide();
    this._bindUI();
    this._bindSyncModal();
    this._initOfflineSupport();
    if (savedUi.dark) this._setDarkMode(true);
    if (savedUi.pos) {
      this.el.navStartInput.value = this.userPos.label;
      this.el.navStartSelect.value = '__CURRENT__';
      this._syncUserFloorUI(this.userPos.floor);
    }
    this._applyDayUI(this.currentDay);
    this._renderCorpFreebies();
    this._renderCircleCatalog();
    this._renderChecklist();
    this._refreshTrafficUI();
    this._updateSyncButtonBadges();
    this.scene3d.updateAccessGates(this.gateStates, this.showAllGates);

    this.tracker.subscribe((reason) => this._onTrackerUpdated(reason));
    this.tracker.initAsync();
    if (this._bootImportNotice) {
      this._flashGpsStatus('idle', this._bootImportNotice);
      this._showMapToast(this._bootImportNotice, 6000);
    }

    // Initialize user marker at Entrance Plaza 2F so user immediately sees where they enter Big Sight
    this.scene3d.setUserPosition({
      x: this.userPos.x,
      z: this.userPos.z,
      floor: this.userPos.floor,
      label: this.userPos.label,
      accuracy: 8,
      visible: true,
    });

    // Default clean route view: show ONLY the single route from Current Location -> bottom Co-Pilot destination
    this._syncDefaultCopilotRoute({ focusView: false });
    this._watchPanelSizes();
    if (this._isPhoneLayout()) this._showOverview(false);
    this._startVenueClock();
  }

  /** Tell the stylesheet how tall the panels really are, so that nothing is placed underneath them */
  _watchPanelSizes() {
    const root = document.documentElement;
    const watch = (selector, name) => {
      const el = document.querySelector(selector);
      const apply = () => {
        if (el.offsetHeight > 0) root.style.setProperty(name, `${el.offsetHeight}px`);
      };
      apply();
      if (typeof ResizeObserver === 'function') new ResizeObserver(apply).observe(el);
    };
    watch('.top-bar', '--top-bar-h');
    watch('#route-copilot-bar', '--copilot-h');
    watch('.fpv-dock', '--fpv-dock-h');
    watch('.fpv-turn-card', '--fpv-turn-h');

    const vv = window.visualViewport;
    if (vv) {
      const apply = () => this.scene3d.setPageZoomed(vv.scale > 1.01);
      vv.addEventListener('resize', apply);
      apply();
    }
  }

  // ==================== VENUE CLOCK (JST) & UI STATE PERSISTENCE ====================

  _loadUiState(clock) {
    const out = { day: clock.day || 1, dark: false, pos: null };
    try {
      const saved = JSON.parse(localStorage.getItem(UI_STORAGE_KEY) || 'null');
      if (!saved || typeof saved !== 'object') return out;
      out.dark = saved.dark === true;
      // Selected day & position only make sense within the same calendar day at the venue
      if (saved.dateKey !== clock.dateKey) return out;
      if (C109_DAYS[saved.day]) out.day = Number(saved.day);
      const p = saved.pos;
      if (p && Number.isFinite(p.x) && Number.isFinite(p.z) && FLOOR_Y[p.floor] !== undefined) {
        const wasLive = p.source === 'gps' || p.source === 'pdr';
        const hall = p.hallId ? HALL_BY_ID[p.hallId] : null;
        out.pos = {
          x: p.x,
          z: p.z,
          floor: p.floor,
          label: wasLive
            ? `上次定位 · ${hall ? `${hall.name} ` : ''}(${p.floor})`
            : String(p.label || `上次位置 (${p.floor})`),
          nodeId: NAV_NODES[p.nodeId] ? p.nodeId : null,
          hallId: hall ? hall.id : null,
          source: 'manual',
          accuracy: 8,
        };
      }
    } catch { /* ignore */ }
    return out;
  }

  _saveUiState() {
    const u = this.userPos;
    try {
      localStorage.setItem(
        UI_STORAGE_KEY,
        JSON.stringify({
          dateKey: this.venueDateKey,
          day: this.currentDay,
          dark: document.body.classList.contains('dark'),
          pos: {
            x: u.x,
            z: u.z,
            floor: u.floor,
            label: u.label,
            nodeId: u.nodeId || null,
            hallId: u.hallId || null,
            source: u.source,
          },
        })
      );
    } catch { /* ignore */ }
  }

  _startVenueClock() {
    setInterval(() => this._onVenueClockTick(), 30000);
    // GPS / step-counter positions change too often to save each time: store the latest one when the page is left
    window.addEventListener('pagehide', () => this._saveUiState());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this._saveUiState();
        return;
      }
      this._onVenueClockTick();
      if (this.gpsWatchId !== null) this._beginGpsWatch();
    });
  }

  _onVenueClockTick() {
    // Never swap routes under a running first-person guidance / walk preview: retried on the next tick
    if (this.fpvState.active || this.simTimer) return;
    const clock = getVenueClock();
    if (clock.dateKey !== this.venueDateKey) {
      // Page stayed open overnight: move on to today, and drop yesterday's hand-set gates
      this.venueDateKey = clock.dateKey;
      this.trafficManual = false;
      if (clock.day && clock.day !== this.currentDay) {
        this._applyDayUI(clock.day);
        this._showMapToast(`📅 已自动切换到今天：${C109_DAYS[clock.day].label}`, 3200);
      }
    }
    // When the new phase blocks the current target, keep the "cannot reach" message on screen instead
    if (this._syncAutoTrafficPhase() && !this._lastBlockedKey) {
      this._showMapToast(`🕒 已按当前时间切换管制：${TRAFFIC_PHASES[this.trafficPhase].name}`, 3200);
    }
  }

  _autoTrafficPhase() {
    return getTrafficPhaseForClock(getVenueClock(), this.currentDay);
  }

  /** Follow the clock unless the user chose a phase / gate by hand. Returns true when the phase changed. */
  _syncAutoTrafficPhase() {
    const auto = this._autoTrafficPhase();
    const inSync = auto === this.trafficPhase && Object.keys(this.gateOverrides).length === 0;
    if (inSync) {
      if (this.trafficManual) {
        this.trafficManual = false;
        this._saveTrafficState();
      }
      return false;
    }
    if (this.trafficManual) return false;
    const phaseChanged = auto !== this.trafficPhase;
    this._setTrafficPhase(auto);
    return phaseChanged;
  }

  _setDarkMode(dark) {
    document.body.classList.toggle('dark', dark);
    this.scene3d.setDarkMode(dark);
    document.getElementById('btn-theme').textContent = dark ? '☀️' : '🌙';
  }

  _cacheDom() {
    this.el = {
      canvas: document.getElementById('canvas-container'),
      tooltip: document.getElementById('hover-tooltip'),
      pickBanner: document.getElementById('pick-banner'),
      pickFloorLbl: document.getElementById('pick-floor-label'),
      sidebar: document.getElementById('sidebar'),
      dayMetaLine: document.getElementById('day-meta-line'),
      hallListDayTag: document.getElementById('hall-list-day-tag'),
      hallCards: document.getElementById('hall-cards'),
      corpFreebiesDrawer: document.getElementById('corp-freebies-drawer'),
      freebieDrawerSummary: document.getElementById('freebie-drawer-summary'),
      freebieDrawerNote: document.getElementById('freebie-drawer-note'),
      fbStatDone: document.getElementById('fb-stat-done'),
      fbStatSkip: document.getElementById('fb-stat-skip'),
      fbStatTodo: document.getElementById('fb-stat-todo'),
      btnOpenSyncModal: document.getElementById('btn-open-sync-modal'),
      btnFreebieHighlight: document.getElementById('btn-freebie-highlight'),
      btnFreebieNearest: document.getElementById('btn-freebie-nearest'),
      freebieStatusPills: document.getElementById('freebie-status-pills'),
      freebieHallPills: document.getElementById('freebie-hall-pills'),
      freebieTierPills: document.getElementById('freebie-tier-pills'),
      freebieFilterInput: document.getElementById('freebie-filter-input'),
      freebieList: document.getElementById('freebie-list'),
      circleCatalogDrawer: document.getElementById('circle-catalog-drawer'),
      circleCatalogSummary: document.getElementById('circle-catalog-summary'),
      circleCatalogNote: document.getElementById('circle-catalog-note'),
      circleCatalogPills: document.getElementById('circle-catalog-pills'),
      circleCatalogFilter: document.getElementById('circle-catalog-filter'),
      circleCatalogList: document.getElementById('circle-catalog-list'),
      dayPlanQuickCard: document.getElementById('day-plan-quick-card'),
      dpqTitle: document.getElementById('dpq-title'),
      dpqSub: document.getElementById('dpq-sub'),
      dpqProgress: document.getElementById('dpq-progress'),
      btnDpqToggle3d: document.getElementById('btn-dpq-toggle-3d'),
      btnDpqNext: document.getElementById('btn-dpq-next'),
      btnDpqOpenList: document.getElementById('btn-dpq-open-list'),
      dayPlanPanel: document.getElementById('day-plan-panel'),
      dpTitle: document.getElementById('dp-title'),
      dpMeta: document.getElementById('dp-meta'),
      dpProgressPill: document.getElementById('dp-progress-pill'),
      dpTotalDist: document.getElementById('dp-total-dist'),
      dpWalkTime: document.getElementById('dp-walk-time'),
      btnDpToggle3d: document.getElementById('btn-dp-toggle-3d'),
      btnDpNavNext: document.getElementById('btn-dp-nav-next'),
      btnDpImportChk: document.getElementById('btn-dp-import-chk'),
      btnDpOpenSync: document.getElementById('btn-dp-open-sync'),
      dpPhasePills: document.getElementById('dp-phase-pills'),
      dpReminderSummary: document.getElementById('dp-reminder-summary'),
      dpReminderList: document.getElementById('dp-reminder-list'),
      dpStopsContainer: document.getElementById('dp-stops-container'),
      dpUnscheduledBox: document.getElementById('dp-unscheduled-box'),
      dpUnscheduledSummary: document.getElementById('dp-unscheduled-summary'),
      dpUnscheduledList: document.getElementById('dp-unscheduled-list'),
      routeCopilotBar: document.getElementById('route-copilot-bar'),
      cpCollapsedPill: document.getElementById('cp-collapsed-pill'),
      cpExpandedCard: document.getElementById('cp-expanded-card'),
      cpMiniBadge: document.getElementById('cp-mini-badge'),
      cpMiniText: document.getElementById('cp-mini-text'),
      cpMiniProg: document.getElementById('cp-mini-prog'),
      cpPhaseChips: document.getElementById('cp-phase-chips'),
      cpProgPill: document.getElementById('cp-prog-pill'),
      btnCpCollapse: document.getElementById('btn-cp-collapse'),
      btnCpPrev: document.getElementById('btn-cp-prev'),
      btnCpNext: document.getElementById('btn-cp-next'),
      cpStopMain: document.getElementById('cp-stop-main'),
      cpStopBadge: document.getElementById('cp-stop-badge'),
      cpStopCode: document.getElementById('cp-stop-code'),
      cpStopTitle: document.getElementById('cp-stop-title'),
      cpStopTime: document.getElementById('cp-stop-time'),
      cpStopSub: document.getElementById('cp-stop-sub'),
      cpStopMail: document.getElementById('cp-stop-mail'),
      cpStopRoute: document.getElementById('cp-stop-route'),
      cpMiniRoute: document.getElementById('cp-mini-route'),
      cpCustomNav: document.getElementById('cp-custom-nav'),
      cpCustomTitle: document.getElementById('cp-custom-title'),
      cpCustomRoute: document.getElementById('cp-custom-route'),
      btnCpCustomFpv: document.getElementById('btn-cp-custom-fpv'),
      btnCpCustomEnd: document.getElementById('btn-cp-custom-end'),
      btnCpNav: document.getElementById('btn-cp-nav'),
      btnCpSkipNext: document.getElementById('btn-cp-skip-next'),
      btnCpDoneNext: document.getElementById('btn-cp-done-next'),
      btnCpList: document.getElementById('btn-cp-list'),
      syncModal: document.getElementById('sync-modal'),
      btnCloseSyncModal: document.getElementById('btn-close-sync-modal'),
      syncLocalStatus: document.getElementById('sync-local-status'),
      syncSummaryLine: document.getElementById('sync-summary-line'),
      btnCopySyncUrl: document.getElementById('btn-copy-sync-url'),
      btnExportSyncJson: document.getElementById('btn-export-sync-json'),
      inputImportSyncJson: document.getElementById('input-import-sync-json'),
      syncImportText: document.getElementById('sync-import-text'),
      btnImportSyncText: document.getElementById('btn-import-sync-text'),
      syncGistToken: document.getElementById('sync-gist-token'),
      syncGistId: document.getElementById('sync-gist-id'),
      syncGistAuto: document.getElementById('sync-gist-auto'),
      btnSyncGistNow: document.getElementById('btn-sync-gist-now'),
      btnSyncGistClear: document.getElementById('btn-sync-gist-clear'),
      syncCloudMsg: document.getElementById('sync-cloud-msg'),
      offlineStatusDot: document.getElementById('offline-status-dot'),
      offlineStatusText: document.getElementById('offline-status-text'),
      syncOfflineStatus: document.getElementById('sync-offline-status'),
      btnInstallPwa: document.getElementById('btn-install-pwa'),
      btnSyncInstallPwa: document.getElementById('btn-sync-install-pwa'),
      btnRefreshOffline: document.getElementById('btn-refresh-offline'),
      btnSyncRefreshOffline: document.getElementById('btn-sync-refresh-offline'),
      linkDownloadOffline: document.getElementById('link-download-offline'),
      linkSyncDownloadOffline: document.getElementById('link-sync-download-offline'),
      officialGuideBody: document.getElementById('official-guide-body'),
      searchInput: document.getElementById('search-input'),
      btnClearSearch: document.getElementById('btn-clear-search'),
      searchResults: document.getElementById('search-results'),
      compassDial: document.getElementById('compass-dial'),
      gpsBadge: document.getElementById('gps-badge'),
      gpsStatusText: document.getElementById('gps-status-text'),
      btnGps: document.getElementById('btn-gps'),
      btnPickMap: document.getElementById('btn-pick-map'),
      userFloorPills: document.getElementById('user-floor-pills'),
      navStartInput: document.getElementById('nav-start-input'),
      startSuggest: document.getElementById('start-suggest'),
      navStartSelect: document.getElementById('nav-start-select'),
      navEndInput: document.getElementById('nav-end-input'),
      endSuggest: document.getElementById('end-suggest'),
      routePanel: document.getElementById('route-panel'),
      routeBlockedBox: document.getElementById('route-blocked-box'),
      trafficBadge: document.getElementById('traffic-badge'),
      trafficDesc: document.getElementById('traffic-desc'),
      trafficPhasePills: document.getElementById('traffic-phase-pills'),
      btnToggleGates: document.getElementById('btn-toggle-gates'),
      btnResetGates: document.getElementById('btn-reset-gates'),
      gateListPanel: document.getElementById('gate-list-panel'),
      chkShowAllGates: document.getElementById('chk-show-all-gates'),
      gateListItems: document.getElementById('gate-list-items'),
      rtDist: document.getElementById('rt-dist'),
      rtNormal: document.getElementById('rt-normal'),
      rtCrowd: document.getElementById('rt-crowd'),
      rtWarning: document.getElementById('rt-warning'),
      rtSteps: document.getElementById('route-steps'),
      btnSimWalk: document.getElementById('btn-sim-walk'),
      btnFollowCam: document.getElementById('btn-follow-cam'),
      inspector: document.getElementById('inspector'),
      inspBadge: document.getElementById('insp-badge'),
      inspTitle: document.getElementById('insp-title'),
      inspSub: document.getElementById('insp-sub'),
      inspBody: document.getElementById('insp-body'),
      inspSpacePicker: document.getElementById('insp-space-picker'),
      inspGateControls: document.getElementById('insp-gate-controls'),
      inspActions: document.getElementById('insp-actions'),
      inspSpaceNum: document.getElementById('insp-space-num'),
      inspSpaceAb: document.getElementById('insp-space-ab'),
      checklistCount: document.getElementById('checklist-count'),
      checklistItems: document.getElementById('checklist-items'),
      chkCode: document.getElementById('chk-code'),
      chkNote: document.getElementById('chk-note'),
      fpvHud: document.getElementById('fpv-hud'),
      fpvTurnIcon: document.getElementById('fpv-turn-icon'),
      fpvFloorPill: document.getElementById('fpv-floor-pill'),
      fpvSegDist: document.getElementById('fpv-seg-dist'),
      fpvRemMeta: document.getElementById('fpv-rem-meta'),
      fpvTurnText: document.getElementById('fpv-turn-text'),
      fpvTurnSub: document.getElementById('fpv-turn-sub'),
      fpvMinimap: document.getElementById('fpv-minimap'),
      fpvMinimapFloor: document.getElementById('fpv-minimap-floor'),
      fpvScrubber: document.getElementById('fpv-scrubber'),
      fpvProgressLbl: document.getElementById('fpv-progress-label'),
      btnFpvPlay: document.getElementById('btn-fpv-play'),
      btnFpvSpeed: document.getElementById('btn-fpv-speed'),
      btnFpvPdrMode: document.getElementById('btn-fpv-pdr-mode'),
      fpvRouteRow: document.getElementById('fpv-route-row'),
      fpvSensorRow: document.getElementById('fpv-sensor-row'),
      fpvLiveFloors: document.getElementById('fpv-live-floors'),
      fpvNearbySheet: document.getElementById('fpv-nearby-sheet'),
      fpvNearbyBody: document.getElementById('fpv-nearby-body'),
      fpvToast: document.getElementById('fpv-toast'),
      fpvDockHint: document.getElementById('fpv-dock-hint'),
      btnFpvStep: document.getElementById('btn-fpv-step'),
      btnFpvWalkHold: document.getElementById('btn-fpv-walk-hold'),
      btnFpvPitchToggle: document.getElementById('btn-fpv-pitch-toggle'),
      btnFpvCalHeading: document.getElementById('btn-fpv-cal-heading'),
      btnFpvNearby: document.getElementById('btn-fpv-nearby'),
      btnFpvBookmark: document.getElementById('btn-fpv-bookmark'),
      // Indoor PDR DOM
      pdrBadge: document.getElementById('pdr-badge'),
      pdrDesc: document.getElementById('pdr-desc'),
      btnPdrToggle: document.getElementById('btn-pdr-toggle'),
      pdrTelemetry: document.getElementById('pdr-telemetry'),
      pdrSteps: document.getElementById('pdr-steps'),
      pdrDist: document.getElementById('pdr-dist'),
      pdrHeading: document.getElementById('pdr-heading'),
      pdrErr: document.getElementById('pdr-err'),
      pdrDriftWarn: document.getElementById('pdr-drift-warn'),
      pdrSnapRoute: document.getElementById('pdr-snap-route'),
      pdrLinkFpv: document.getElementById('pdr-link-fpv'),
      pdrHeadingSlider: document.getElementById('pdr-heading-slider'),
      pdrHeadingDegVal: document.getElementById('pdr-heading-deg-val'),
      btnPdrStepAuto: document.getElementById('btn-pdr-step-auto'),
      // Quick Locator Modal & Map Toast DOM
      mapToast: document.getElementById('map-toast'),
      locatorModal: document.getElementById('locator-modal'),
      locDirectInput: document.getElementById('loc-direct-input'),
      locDirectSuggest: document.getElementById('loc-direct-suggest'),
      locTabs: document.getElementById('loc-tabs'),
      locGrid: document.getElementById('loc-grid'),
      locConfirmBar: document.getElementById('loc-confirm-bar'),
      locPickedBadge: document.getElementById('loc-picked-badge'),
      locPickedTitle: document.getElementById('loc-picked-title'),
      locPickedSub: document.getElementById('loc-picked-sub'),
      locSpaceControls: document.getElementById('loc-space-controls'),
      locWheelNum: document.getElementById('loc-wheel-num'),
      locWheelAb: document.getElementById('loc-wheel-ab'),
    };
    this._mapToastTimer = null;
    this._wheelNumRaf = null;
    this._wheelAbRaf = null;
    this._wheelSyncing = false;
    this._passiveCompassActive = false;
    this._passiveHeadingDeg = null;
    this._passiveSin = Math.sin((56.5 * Math.PI) / 180);
    this._passiveCos = Math.cos((56.5 * Math.PI) / 180);
    this._startPassiveCompass(false);
  }

  _initScene() {
    this.scene3d = new BigSightScene3D(this.el.canvas, {
      onHover: (info) => this._handleHover(info),
      onSelectHall: (hall) => this.inspectHall(hall),
      onSelectBooth: (booth) => this.inspectBooth(booth),
      onSelectCircle: (circle) => this.inspectCircle(circle),
      onSelectPlanStop: (stop) => this.inspectPlanStop(stop),
      onSelectLandmark: (lm) => this.inspectLandmark(lm),
      onSelectGate: (gate) => this.inspectGate(gate),
      onPickLocation: (pt) => this._handleManualMapPick(pt),
      onCameraUpdate: (azimuth) => {
        // Compute screen rotation of True North vector (northX, northZ) relative to camera azimuth
        const northAngle = Math.atan2(GEO_ORIGIN.northX, -GEO_ORIGIN.northZ);
        const deg = ((azimuth - northAngle) * 180) / Math.PI;
        this.el.compassDial.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      },
    });
  }

  _populateStartPresets() {
    const sel = this.el.navStartSelect;
    sel.innerHTML = '';
    const optCurrent = document.createElement('option');
    optCurrent.value = '__CURRENT__';
    optCurrent.textContent = '—— 或从快捷地标/设施/展馆入口选择 ——';
    sel.appendChild(optCurrent);

    const landmarkGroups = [
      { label: '车站与主要汇合地标', cats: ['station', 'hub', 'sphere'] },
      { label: 'Cosplay 区 / 更衣室 / 寄存处', cats: ['cosplay', 'facility'] },
      { label: '救护室 / 服务台 / 快递 / 餐饮', cats: ['medical', 'service', 'parcel', 'dining'] },
    ];
    for (const grp of landmarkGroups) {
      const og = document.createElement('optgroup');
      og.label = grp.label;
      for (const lm of LANDMARKS.filter((l) => grp.cats.includes(l.category))) {
        const o = document.createElement('option');
        o.value = `lm:${lm.id}`;
        o.textContent = `${lm.name} (${lm.floor})`;
        if (lm.id === 'lm_plaza') o.selected = true;
        og.appendChild(o);
      }
      sel.appendChild(og);
    }

    const groupHalls = document.createElement('optgroup');
    groupHalls.label = '各展馆入口';
    for (const h of HALLS.filter((x) => x.status === 'active')) {
      const o = document.createElement('option');
      o.value = `hall:${h.id}`;
      o.textContent = `${h.name} · ${h.floor}`;
      groupHalls.appendChild(o);
    }
    sel.appendChild(groupHalls);
  }

  _escHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  _onTrackerUpdated(reason) {
    if (!this.scene3d) return;
    this._updateSyncButtonBadges();
    if (this.el.syncModal && !this.el.syncModal.classList.contains('hidden')) {
      this._renderSyncModalStatus();
    }
    if (reason === 'cloud_status' || reason === 'gist_cfg') return;

    this._renderCorpFreebies();
    if (this.freebieHighlight) this._syncFreebie3DHighlight();
    this._syncDayPlan3D();
    this._renderDayPlan();
    if (!this.hasCustomDestination && !this.routeManuallyCleared) {
      const nextCp = this._getCopilotStop();
      if (nextCp?.navTarget && (!this.activeTarget || this.activeTarget.label !== nextCp.navTarget.label)) {
        this._syncDefaultCopilotRoute({ focusView: false, keepInspector: true });
      }
    }

    if (
      reason !== 'init' &&
      this.inspectedItem &&
      this.el.inspector &&
      !this.el.inspector.classList.contains('hidden')
    ) {
      if (this.inspectedItem.kind === 'plan_stop') {
        this.inspectPlanStop(this.inspectedItem.data);
      } else if (this.inspectedItem.kind === 'booth' && this.inspectedItem.data?.boothType === 'corporate') {
        this.inspectBooth(this.inspectedItem.data);
      }
    }
  }

  _syncFreebie3DHighlight() {
    if (!this.scene3d) return;
    const mode = !this.freebieHighlight
      ? 'off'
      : this.freebieTier === 'ALL'
        ? 'all'
        : this.freebieTier;
    const statusMap = this.tracker.getCorpStatusMapForDay(
      CORP_FREEBIES.map((f) => f.code),
      this.currentDay
    );
    this.scene3d.setFreebieHighlightMode(mode, statusMap, this.freebieStatusFilter);
    if (this.el.btnFreebieHighlight) {
      this.el.btnFreebieHighlight.classList.toggle('active', this.freebieHighlight);
      const stTxt =
        this.freebieStatusFilter === 'skip'
          ? '仅暂跳'
          : this.freebieStatusFilter === 'done'
            ? '已领'
            : '未领(橙/黄)';
      this.el.btnFreebieHighlight.textContent = this.freebieHighlight
        ? `✨ 雷达已开：${stTxt}`
        : '✨ 3D未领雷达';
    }
  }

  _navigateToNearestUnvisitedCorp() {
    const allPending = CORP_FREEBIES.filter(
      (f) => this.tracker.getCorpStatus(f.code, this.currentDay) !== 'done'
    );
    if (allPending.length === 0) {
      this._showMapToast(`🎉 全部 ${CORP_FREEBIES.length} 家免费企业摊均已标记为「已领」！`, 4000);
      return;
    }

    let pool = allPending;
    let fellBackHall = false;
    if (this.freebieHall !== 'ALL') {
      const inHall = pool.filter((f) => f.hallId === this.freebieHall);
      if (inHall.length > 0) pool = inHall;
      else fellBackHall = true;
    }
    if (this.freebieTier !== 'ALL') {
      const inTier = pool.filter((f) => f.tier === this.freebieTier);
      if (inTier.length > 0) pool = inTier;
    }
    // Prefer fresh 'todo' over 'skip' unless only skipped booths remain (or user explicitly filtered 'skip')
    if (this.freebieStatusFilter === 'skip') {
      const skips = pool.filter((f) => this.tracker.getCorpStatus(f.code, this.currentDay) === 'skip');
      if (skips.length > 0) pool = skips;
    } else {
      const todos = pool.filter((f) => this.tracker.getCorpStatus(f.code, this.currentDay) === 'todo');
      if (todos.length > 0) pool = todos;
    }

    const origin =
      this.userPos && this.userPos.floor === '4F'
        ? this.userPos
        : this.lastCheckedCorpPos || { x: -160, z: -30, hallId: 'west4' };

    const wingOf = (hid) => (String(hid || '').startsWith('south') ? 'south' : 'west');
    let best = null;
    let bestScore = Infinity;
    let bestRawDist = 0;

    for (const f of pool) {
      const raw = Math.hypot((f.x || 0) - (origin.x || 0), (f.z || 0) - (origin.z || 0));
      let penalty = 0;
      if (origin.hallId && f.hallId !== origin.hallId) {
        penalty = wingOf(origin.hallId) === wingOf(f.hallId) ? 45 : 180;
      }
      const score = raw + penalty;
      if (score < bestScore) {
        bestScore = score;
        best = f;
        bestRawDist = raw;
      }
    }
    if (!best) return;

    this.freebieHighlight = true;
    this._setFloorView('4F');
    this._syncFreebie3DHighlight();
    const shortHall = best.hallName.replace(/\s*\(.*\)/g, '');
    this._switchTab('nav');
    this.el.navEndInput.value = `${shortHall} No.${best.code}`;
    this.navigateToTarget({
      x: best.x,
      z: best.z,
      floor: '4F',
      hallId: best.hallId,
      label: `${shortHall} No.${best.code} ${best.name}`,
      subtitle: `4F 最近未领免费无料 · ${best.summary}`,
    });
    this.el.sidebar.classList.remove('open');
    this._showMapToast(
      `🧭 ${fellBackHall ? '本馆已全领，跨馆最近未领' : '最近未领'}：${shortHall} No.${best.code} ${best.name}（直线约 ${Math.round(bestRawDist)}m）`,
      5000
    );
  }

  _renderCorpFreebies() {
    const listEl = this.el.freebieList;
    if (!listEl) return;

    const allCodes = CORP_FREEBIES.map((f) => f.code);
    const counts = this.tracker.getCorpCounts(allCodes, this.currentDay);
    const remainCnt = counts.todo + counts.skip;

    if (this.el.freebieDrawerSummary) {
      this.el.freebieDrawerSummary.textContent = `已领 ${counts.done}/${counts.total} · 剩 ${remainCnt}`;
    }
    if (this.el.fbStatDone) this.el.fbStatDone.textContent = `✅ 已领 ${counts.done}/${counts.total}`;
    if (this.el.fbStatSkip) this.el.fbStatSkip.textContent = `⏳ 暂跳 ${counts.skip}`;
    if (this.el.fbStatTodo) this.el.fbStatTodo.textContent = `⬜ 剩 ${counts.todo}`;

    if (this.el.freebieStatusPills) {
      const statusLabels = {
        ALL: `全部 (${counts.total})`,
        pending: `⬜+⏳ 未领完 (${remainCnt})`,
        skip: `⏳ 仅暂跳 (${counts.skip})`,
        done: `✅ 已领 (${counts.done})`,
      };
      this.el.freebieStatusPills.querySelectorAll('button').forEach((btn) => {
        const s = btn.dataset.status || 'ALL';
        btn.textContent = statusLabels[s] || s;
        btn.classList.toggle('active', s === this.freebieStatusFilter);
      });
    }

    if (this.el.freebieHallPills) {
      const hallLabels = { ALL: '全4F', west3: '西3', west4: '西4', south3: '南3', south4: '南4' };
      this.el.freebieHallPills.querySelectorAll('button').forEach((btn) => {
        const hId = btn.dataset.hall || 'ALL';
        const hallItems = hId === 'ALL' ? CORP_FREEBIES : CORP_FREEBIES.filter((f) => f.hallId === hId);
        const hCounts = this.tracker.getCorpCounts(
          hallItems.map((f) => f.code),
          this.currentDay
        );
        const hRem = hCounts.todo + hCounts.skip;
        btn.textContent =
          hCounts.done > 0
            ? `${hallLabels[hId] || hId} (剩${hRem}/${hCounts.total})`
            : `${hallLabels[hId] || hId} (${hCounts.total})`;
      });
    }
    if (this.el.freebieDrawerNote) {
      this.el.freebieDrawerNote.innerHTML = `全 ${CORP_FREEBIES.length} 社均按日独立打卡（支持 Day 2 二刷重领，自动提示他日领过；<code>1451</code>/<code>1324</code> 为日替奖品 · 截至 ${CORP_FREEBIES_META.updatedAt}，<a href="${this._escHtml(CORP_FREEBIES_META.sourceUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--primary);font-weight:700">来源原站 ↗</a>）`;
    }

    const q = (this.el.freebieFilterInput?.value || '').trim();
    let rows = q ? searchCorpFreebies(q) : [...CORP_FREEBIES];
    if (this.freebieHall !== 'ALL') {
      rows = rows.filter((f) => f.hallId === this.freebieHall);
    }
    if (this.freebieTier !== 'ALL') {
      rows = rows.filter((f) => f.tier === this.freebieTier);
    }
    if (this.freebieStatusFilter === 'pending') {
      rows = rows.filter((f) => this.tracker.getCorpStatus(f.code, this.currentDay) !== 'done');
    } else if (this.freebieStatusFilter === 'skip') {
      rows = rows.filter((f) => this.tracker.getCorpStatus(f.code, this.currentDay) === 'skip');
    } else if (this.freebieStatusFilter === 'done') {
      rows = rows.filter((f) => this.tracker.getCorpStatus(f.code, this.currentDay) === 'done');
    }

    listEl.innerHTML = '';
    if (rows.length === 0) {
      listEl.innerHTML = `<div style="text-align:center;color:var(--text-muted);font-size:11.5px;padding:12px 0">当前筛选下暂无免费无料展位</div>`;
      return;
    }

    for (const fb of rows) {
      const shortHall = fb.hallName.replace(/\s*\(.*\)/g, '');
      const st = this.tracker.getCorpStatus(fb.code, this.currentDay);
      const daily = isDailyCorp(fb.code);
      const prevDays = this.tracker.getCorpOtherDaysDone(fb.code, this.currentDay);
      const row = document.createElement('div');
      row.className = `freebie-row ${st === 'done' ? 'st-done' : st === 'skip' ? 'st-skip' : ''}`;
      const firstCond = fb.items[0]?.condition || '';
      const condSummary = fb.preAction || (firstCond.length > 36 ? `${firstCond.slice(0, 35)}…` : firstCond);
      const itemCode = `${shortHall} No.${fb.code} ${fb.name}`;
      const isSaved = this._isInChecklist(itemCode);
      row.innerHTML = `
        <div class="fb-state-col">
          <button class="fb-st-btn ${st === 'done' ? 'active-done' : ''}" data-act="done" title="${st === 'done' ? '已领（点击取消）' : '点击标记已领'}">${st === 'done' ? '✓' : '⬜'}</button>
          <button class="fb-st-btn ${st === 'skip' ? 'active-skip' : ''}" data-act="skip" title="${st === 'skip' ? '暂跳中（点击取消）' : '排太长，先标暂跳'}">⏳</button>
        </div>
        <span class="freebie-code-pill ${fb.tier}">${this._escHtml(shortHall)}<br/>${this._escHtml(fb.code)}</span>
        <div class="freebie-row-main">
          <div class="freebie-row-head">
            <strong>${this._escHtml(fb.name)}</strong>
            <span class="freebie-tier-tag" style="background:${fb.tierColor}">${this._escHtml(fb.tierLabel)}</span>
            ${daily ? `<span class="fb-daily-tag" title="每日奖品/角色不同">📅日替</span>` : ''}
            ${prevDays.length ? `<span class="fb-daily-tag" style="background:#eef2ff;color:#4338ca;border-color:#c7d2fe" title="其他日程已标记领过，今日仍可独立打卡二刷">✓${prevDays.map((d) => `${d}日目`).join('/')}领过</span>` : ''}
          </div>
          <div class="freebie-row-items">🎁 ${this._escHtml(fb.summary)}</div>
          <div class="freebie-row-cond">${this._escHtml(condSummary)}</div>
        </div>
        <button class="circle-star-btn ${isSaved ? 'saved' : ''}" data-chk-code="${this._escHtml(itemCode)}" title="${isSaved ? '已在巡礼清单（点击取消收藏）' : '加入巡礼清单'}">${isSaved ? '★' : '☆'}</button>
      `;
      row.addEventListener('click', (e) => {
        if (e.target.closest('.circle-star-btn') || e.target.closest('.fb-st-btn')) return;
        this._ensureFloorVisible('4F');
        this.inspectBooth(fb.corpObj);
        this.scene3d.focusPoint(fb.x, fb.z, '4F', 48);
        this.el.sidebar.classList.remove('open');
      });
      row.querySelector('[data-act="done"]').addEventListener('click', (e) => {
        e.stopPropagation();
        const nextSt = st === 'done' ? 'todo' : 'done';
        if (nextSt === 'done') {
          this.lastCheckedCorpPos = { x: fb.x, z: fb.z, floor: '4F', hallId: fb.hallId, label: itemCode };
        }
        this.tracker.setCorpStatus(fb.code, nextSt, this.currentDay);
      });
      row.querySelector('[data-act="skip"]').addEventListener('click', (e) => {
        e.stopPropagation();
        const nextSt = st === 'skip' ? 'todo' : 'skip';
        this.tracker.setCorpStatus(fb.code, nextSt, this.currentDay);
      });
      row.querySelector('.circle-star-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        const note = `🎁 免费无料：${fb.summary}${fb.preAction ? `（${fb.preAction}）` : ''}`;
        this._toggleChecklistItem(itemCode, note);
      });
      listEl.appendChild(row);
    }
  }

  _renderCircleCatalog() {
    const listEl = this.el.circleCatalogList;
    if (!listEl) return;

    if (this.el.circleCatalogSummary) {
      const d1Cnt = KNOWN_CIRCLES.filter((c) => c.day === 1).length;
      const d2Cnt = KNOWN_CIRCLES.filter((c) => c.day === 2).length;
      const d3Cnt = KNOWN_CIRCLES.filter((c) => c.day === 3).length;
      this.el.circleCatalogSummary.textContent = `1日目 ${d1Cnt}社 · 2日目 ${d2Cnt}社 · 3日目 ${d3Cnt}社`;
    }
    if (this.el.circleCatalogNote) {
      this.el.circleCatalogNote.textContent = `${CIRCLE_CATALOG_META.note}（更新于 ${CIRCLE_CATALOG_META.updatedAt}；点击任意社团自动切至对应日程并在 3D 地图精准定位）`;
    }

    const q = (this.el.circleCatalogFilter?.value || '').trim();
    let rows = q ? searchKnownCircles(q, this.currentDay) : [...KNOWN_CIRCLES];

    if (this.circleCatalogZone === 'DAY1') {
      rows = rows.filter((c) => c.day === 1);
    } else if (this.circleCatalogZone === 'DAY2') {
      rows = rows.filter((c) => c.day === 2);
    } else if (this.circleCatalogZone === 'DAY3') {
      rows = rows.filter((c) => c.day === 3);
    } else if (this.circleCatalogZone === 'WALL') {
      rows = rows.filter((c) => c.isWall);
    } else if (this.circleCatalogZone === 'BG') {
      rows = rows.filter((c) => c.block >= 'B' && c.block <= 'G');
    } else if (this.circleCatalogZone === 'HM') {
      rows = rows.filter((c) => c.block >= 'H' && c.block <= 'M');
    } else if (this.circleCatalogZone === 'PW') {
      rows = rows.filter((c) => c.block >= 'P' && c.block <= 'W');
    }

    listEl.innerHTML = '';
    if (rows.length === 0) {
      listEl.innerHTML = `<div style="text-align:center;color:var(--text-muted);font-size:11.5px;padding:12px 0">当前筛选下暂无已收录社团</div>`;
      return;
    }

    for (const c of rows) {
      const row = document.createElement('div');
      row.className = 'circle-row';
      const titleText = c.circleName && c.author
        ? `${c.circleName} · ${c.author}`
        : c.displayName;
      const isSaved = this._isInChecklist(c.fullCode);
      row.innerHTML = `
        <div class="circle-row-left">
          <span class="circle-space-pill ${c.isWall ? 'wall' : ''}">${this._escHtml(c.spaceCode)}</span>
          ${this._mailMarkHtml(c)}
        </div>
        <div class="circle-row-main">
          <strong>${this._escHtml(titleText)}</strong>
          <small>${this._escHtml(c.desc || `${c.day}日目 ${c.fullCode}`)}</small>
        </div>
        <button class="circle-star-btn ${isSaved ? 'saved' : ''}" data-chk-code="${this._escHtml(c.fullCode)}" title="${isSaved ? '已在巡礼清单（点击取消收藏）' : '加入巡礼清单'}">${isSaved ? '★' : '☆'}</button>
      `;
      row.addEventListener('click', (e) => {
        if (e.target.closest('.circle-star-btn')) return;
        this.inspectCircle(c);
        this.scene3d.focusPoint(c.x, c.z, c.floor, 44);
        this.el.sidebar.classList.remove('open');
      });
      row.querySelector('.circle-star-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        const note = `${c.displayName}${c.desc ? ` · ${c.desc}` : ''}`;
        this._toggleChecklistItem(c.fullCode, note);
      });
      listEl.appendChild(row);
    }
  }

  _renderOfficialGuide() {
    const container = this.el.officialGuideBody;
    if (!container) return;
    container.innerHTML = C109_OFFICIAL_GUIDE.map((sec) => `
      <div class="guide-card">
        <h4>${sec.icon} ${sec.title}</h4>
        <ul>${sec.items.map((it) => `<li>${it}</li>`).join('')}</ul>
      </div>
    `).join('');
  }

  _bindUI() {
    // Mobile sidebar toggle
    document.getElementById('btn-toggle-sidebar').addEventListener('click', () => {
      this.el.sidebar.classList.toggle('open');
    });

    // Day Switcher
    document.querySelectorAll('.day-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const day = Number(btn.dataset.day);
        this._applyDayUI(day);
      });
    });

    // Corporate Freebies (No-Purchase Giveaways) Drawer Filters, Nearest Unvisited & 3D Radar Toggle
    if (this.el.btnFreebieHighlight) {
      this.el.btnFreebieHighlight.addEventListener('click', () => {
        this.freebieHighlight = !this.freebieHighlight;
        if (this.freebieHighlight) {
          this._setFloorView('4F');
        }
        this._syncFreebie3DHighlight();
      });
    }
    if (this.el.btnFreebieNearest) {
      this.el.btnFreebieNearest.addEventListener('click', () => {
        this._navigateToNearestUnvisitedCorp();
      });
    }
    if (this.el.freebieStatusPills) {
      this.el.freebieStatusPills.querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.freebieStatusFilter = btn.dataset.status || 'ALL';
          this.el.freebieStatusPills.querySelectorAll('button').forEach((b) => {
            b.classList.toggle('active', b === btn);
          });
          this._renderCorpFreebies();
          if (this.freebieHighlight) this._syncFreebie3DHighlight();
        });
      });
    }
    if (this.el.freebieHallPills) {
      this.el.freebieHallPills.querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.freebieHall = btn.dataset.hall || 'ALL';
          this.el.freebieHallPills.querySelectorAll('button').forEach((b) => {
            b.classList.toggle('active', b === btn);
          });
          this._renderCorpFreebies();
          if (this.freebieHall !== 'ALL') {
            this._ensureFloorVisible('4F');
            this.scene3d.focusHall(this.freebieHall);
          }
        });
      });
    }
    if (this.el.freebieTierPills) {
      this.el.freebieTierPills.querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.freebieTier = btn.dataset.tier || 'ALL';
          this.el.freebieTierPills.querySelectorAll('button').forEach((b) => {
            b.classList.toggle('active', b === btn);
          });
          this._renderCorpFreebies();
          if (this.freebieHighlight) this._syncFreebie3DHighlight();
        });
      });
    }
    if (this.el.freebieFilterInput) {
      this.el.freebieFilterInput.addEventListener('input', () => this._renderCorpFreebies());
    }

    // Imported Circle Catalog Drawer Filters
    if (this.el.circleCatalogPills) {
      this.el.circleCatalogPills.querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.circleCatalogZone = btn.dataset.zone || 'ALL';
          this.el.circleCatalogPills.querySelectorAll('button').forEach((b) => {
            b.classList.toggle('active', b === btn);
          });
          this._renderCircleCatalog();
        });
      });
    }
    if (this.el.circleCatalogFilter) {
      this.el.circleCatalogFilter.addEventListener('input', () => this._renderCircleCatalog());
    }

    // Top View Controls & Right HUD Quick Camera Controls
    document.getElementById('btn-overview').addEventListener('click', () => this._resetDefaultView());
    document.getElementById('btn-reset-view-fab').addEventListener('click', () => this._resetDefaultView());
    document.getElementById('btn-focus-me').addEventListener('click', () => this._focusCurrentLocation());

    const btnExplode = document.getElementById('btn-explode');
    btnExplode.addEventListener('click', () => {
      const next = !this.scene3d.exploded;
      this.scene3d.setExploded(next);
      btnExplode.classList.toggle('active', next);
    });

    const btnXray = document.getElementById('btn-xray');
    btnXray.addEventListener('click', () => {
      const next = !this.scene3d.xrayMode;
      this.scene3d.setXRay(next);
      btnXray.classList.toggle('active', next);
    });

    document.getElementById('btn-theme').addEventListener('click', () => {
      this._setDarkMode(!document.body.classList.contains('dark'));
      this._saveUiState();
    });

    // Compass reset click
    document.querySelector('.compass-widget').addEventListener('click', () => {
      if (this.fpvState.active) document.getElementById('btn-fpv-recenter').click();
      else this._resetDefaultView();
    });

    // Floor Filter Stack (Right HUD)
    document.querySelectorAll('.fl-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.fl-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.scene3d.setFloorFilter(btn.dataset.floor);
      });
    });

    // Sidebar Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => this._switchTab(btn.dataset.tab));
    });

    // Wing Quick Jumps
    document.querySelectorAll('.wing-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.scene3d.focusWing(btn.dataset.wing);
        this.el.sidebar.classList.remove('open');
      });
    });

    // Search Input
    this.el.searchInput.addEventListener('input', () => this._handleSearchInput());
    this.el.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const parsed = this.resolveQueryToTarget(this.el.searchInput.value);
        if (parsed) {
          this._selectResolvedTarget(parsed, true);
          this.el.searchResults.classList.add('hidden');
        } else {
          const warning = this._boothInputWarning(this.el.searchInput.value);
          if (warning) this._showMapToast(`⚠️ ${warning}`, 5000);
        }
      }
    });
    this.el.btnClearSearch.addEventListener('click', () => {
      this.el.searchInput.value = '';
      this.el.btnClearSearch.classList.add('hidden');
      this.el.searchResults.classList.add('hidden');
    });

    // Positioning Controls
    this.el.btnGps.addEventListener('click', () => this._toggleGPS());
    this.el.btnPickMap.addEventListener('click', () => this._startPickLocationMode());
    document.getElementById('btn-cancel-pick').addEventListener('click', () => this._stopPickLocationMode());
    document.querySelectorAll('.pick-fl-btn').forEach((btn) => {
      btn.addEventListener('click', () => this._setUserFloor(btn.dataset.pfloor));
    });

    // Indoor Floor Override for User Position
    this.el.userFloorPills.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._setUserFloor(btn.dataset.ufloor);
      });
    });

    // Precise Start Input + Autocomplete (1-tap jump straight onto the 3D map!)
    const jumpToStartTarget = (target) => {
      this._setUserPoint(target.x, target.z, target.floor, target.label, target.nodeId || null, 'manual', target.hallId || null);
      this.el.startSuggest.classList.add('hidden');
      this.el.sidebar.classList.remove('open');
      if (this.activeTarget) {
        this.navigateToTarget(this.activeTarget, true, { preserveCustomFlag: true });
      } else if (!this.hasCustomDestination && !this.routeManuallyCleared) {
        this._syncDefaultCopilotRoute({ focusView: true });
      } else {
        this._syncFloorViewForUserPos(this.userPos.floor);
        this.scene3d.focusPoint(target.x, target.z, this.userPos.floor, 58);
      }
      this._showMapToast(`📍 当前位置已直达：${target.label} (${this.userPos.floor})`);
    };
    const applyStartInput = () => {
      const target = this.resolveQueryToTarget(this.el.navStartInput.value);
      if (target) {
        jumpToStartTarget(target);
      } else {
        this._flashGpsStatus(
          'warn',
          this._boothInputWarning(this.el.navStartInput.value) ||
            '未识别该起点，请输入如「東1 ア-05a」「1111」「红大玉」或经纬度「35.6312,139.7971」'
        );
      }
    };
    document.getElementById('btn-set-start').addEventListener('click', applyStartInput);
    this.el.navStartInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') applyStartInput();
    });
    this.el.navStartInput.addEventListener('input', () => {
      this._renderNavSuggestions(this.el.navStartInput.value, this.el.startSuggest, (res) => {
        jumpToStartTarget(res);
      });
    });

    // Swap Start <-> End
    document.getElementById('btn-swap-route').addEventListener('click', () => {
      if (!this.activeTarget) {
        const endResolved = this.resolveQueryToTarget(this.el.navEndInput.value);
        if (!endResolved) return;
        this.activeTarget = endResolved;
      }
      const prevStart = { ...this.userPos };
      const prevEnd = { ...this.activeTarget };
      this._setUserPoint(prevEnd.x, prevEnd.z, prevEnd.floor, prevEnd.label, prevEnd.nodeId || null, 'manual', prevEnd.hallId || null);
      this.el.navEndInput.value = prevStart.label;
      this.navigateToTarget(prevStart);
    });

    // Start preset quick-select change
    this.el.navStartSelect.addEventListener('change', () => {
      const val = this.el.navStartSelect.value;
      if (val === '__CURRENT__') return;
      let picked = null;
      if (val.startsWith('lm:')) {
        const lm = LANDMARKS.find((x) => x.id === val.slice(3));
        if (lm) {
          this._setUserPoint(lm.x, lm.z, lm.floor, lm.name, lm.nodeId, 'preset');
          picked = lm;
        }
      } else if (val.startsWith('hall:')) {
        const h = HALL_BY_ID[val.slice(5)];
        if (h) {
          this._setUserPoint(h.x, h.z, h.floor, `${h.name}入口`, h.entryNode, 'preset', h.id);
          picked = { x: h.x, z: h.z, floor: h.floor, name: `${h.name}入口` };
        }
      }
      if (picked) {
        this.el.sidebar.classList.remove('open');
        if (this.activeTarget) {
          this.navigateToTarget(this.activeTarget, true, { preserveCustomFlag: true });
        } else if (!this.hasCustomDestination && !this.routeManuallyCleared) {
          this._syncDefaultCopilotRoute({ focusView: true });
        } else {
          this._syncFloorViewForUserPos(this.userPos.floor);
          this.scene3d.focusPoint(picked.x, picked.z, this.userPos.floor, 58);
        }
        this._showMapToast(`📍 当前位置已直达：${picked.name} (${this.userPos.floor})`);
      }
    });

    // Destination Navigation Trigger + Autocomplete
    document.getElementById('btn-go-route').addEventListener('click', () => {
      // If user edited Start input directly without clicking "定位", sync Start & its floor first!
      const rawStart = (this.el.navStartInput.value || '').trim();
      if (rawStart && rawStart !== (this.userPos.label || '').trim()) {
        const startResolved = this.resolveQueryToTarget(rawStart);
        if (startResolved) {
          this._setUserPoint(
            startResolved.x,
            startResolved.z,
            startResolved.floor,
            startResolved.label,
            startResolved.nodeId || null,
            'manual',
            startResolved.hallId || null
          );
          this.el.startSuggest.classList.add('hidden');
        } else if (this._boothInputWarning(rawStart)) {
          // Never route from the previous position when the typed start does not exist
          this._flashGpsStatus('warn', `起点有误：${this._boothInputWarning(rawStart)}`);
          this.el.startSuggest.classList.remove('hidden'); // on phones the status line is scrolled away: keep the hint under the input
          return;
        }
      }
      const target = this.resolveQueryToTarget(this.el.navEndInput.value);
      this.el.endSuggest.classList.add('hidden');
      if (target) {
        this.navigateToTarget(target);
      } else {
        const warning = this._boothInputWarning(this.el.navEndInput.value);
        this._flashGpsStatus('warn', warning || '未识别该目标，请输入如「東1 ア-05a」「1111」「Yostar」「南4」等');
        if (warning) this.el.endSuggest.classList.remove('hidden');
      }
    });
    this.el.navEndInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') document.getElementById('btn-go-route').click();
    });
    this.el.navEndInput.addEventListener('input', () => {
      this._renderNavSuggestions(this.el.navEndInput.value, this.el.endSuggest, (res) => {
        this.el.navEndInput.value = res.label;
        this.el.endSuggest.classList.add('hidden');
        this.navigateToTarget(res);
      });
    });
    document.querySelectorAll('.chip-dest').forEach((c) => {
      c.addEventListener('click', () => {
        this.el.navEndInput.value = c.dataset.dest;
        const target = this.resolveQueryToTarget(c.dataset.dest);
        if (target) this.navigateToTarget(target);
      });
    });

    // Route Simulation, First-Person AR Guidance & Live Sensor Explorer
    document.getElementById('btn-live-fpv-fab').addEventListener('click', () => this.startLiveFPV());
    document.getElementById('btn-live-fpv-card').addEventListener('click', () => this.startLiveFPV());
    document.getElementById('btn-fpv-start').addEventListener('click', () => this.startFPVGuidance(false));
    document.getElementById('btn-fpv-exit-top').addEventListener('click', () => this.stopFPVGuidance());
    this.el.btnFpvPlay.addEventListener('click', () => this._toggleFPVPlay());
    document.getElementById('btn-fpv-prev').addEventListener('click', () => this._jumpFPVSegment(-1));
    document.getElementById('btn-fpv-next').addEventListener('click', () => this._jumpFPVSegment(1));
    this.el.btnFpvSpeed.addEventListener('click', () => this._cycleFPVSpeed());
    document.getElementById('btn-fpv-recenter').addEventListener('click', () => {
      this.scene3d.resetFPVLook();
      this._showFPVToast('🎯 视角已回正');
    });
    document.getElementById('btn-fpv-recalib').addEventListener('click', () => this.openQuickLocator());
    this.el.btnFpvPdrMode.addEventListener('click', () => this._toggleFPVPDRMode());
    this.el.btnFpvStep.addEventListener('click', () => this._stepInLiveFPV(1));
    this.el.btnFpvWalkHold.addEventListener('click', () => this._toggleLiveFPVAutoWalk());
    this.el.fpvLiveFloors.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => this._switchFloorInLiveFPV(btn.dataset.lfloor));
    });
    this.el.btnFpvPitchToggle.addEventListener('click', () => {
      this.fpvState.sensorPitchEnabled = !this.fpvState.sensorPitchEnabled;
      this.el.btnFpvPitchToggle.classList.toggle('active-pdr', this.fpvState.sensorPitchEnabled);
      this._showFPVToast(
        this.fpvState.sensorPitchEnabled
          ? '📱 已开启手机俯仰联动（抬头/低头看牌）'
          : '📱 已锁定水平视角（仅左右转向）'
      );
    });
    this.el.btnFpvCalHeading.addEventListener('click', () => this._calibrateHeadingInLiveFPV());
    this.el.btnFpvNearby.addEventListener('click', () => this._toggleFPVNearbySheet());
    document.getElementById('btn-fpv-nearby-close').addEventListener('click', () => {
      this.el.fpvNearbySheet.classList.add('hidden');
      this.el.btnFpvNearby.classList.remove('active-pdr');
    });
    this.el.btnFpvBookmark.addEventListener('click', () => this._bookmarkCurrentSpotInFPV());
    this.el.fpvScrubber.addEventListener('input', () => {
      if (!this.fpvState.active || this.fpvState.freeRoam) return;
      this.fpvState.pdrDriven = false;
      this.el.btnFpvPdrMode.classList.remove('active-pdr');
      this.el.fpvSensorRow.classList.add('hidden');
      this._stopLiveFPVAutoWalk();
      const frac = Number(this.el.fpvScrubber.value) / 1000;
      this.fpvState.dist = frac * this.fpvState.totalDist;
      this._applyFPVAtDistance(this.fpvState.dist, true);
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!this.el.locatorModal.classList.contains('hidden')) {
          this.closeQuickLocator();
        } else if (this.fpvState.active && !this.el.fpvNearbySheet.classList.contains('hidden')) {
          this.el.fpvNearbySheet.classList.add('hidden');
          this.el.btnFpvNearby.classList.remove('active-pdr');
        } else if (this.fpvState.active) {
          this.stopFPVGuidance();
        }
      } else if (e.key === ' ' && this.fpvState.active && document.activeElement.tagName !== 'INPUT') {
        e.preventDefault();
        if (this.fpvState.freeRoam || this.fpvState.pdrDriven) {
          this._stepInLiveFPV(1);
        } else {
          this._toggleFPVPlay();
        }
      } else if ((e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') && this.fpvState.active && (this.fpvState.freeRoam || this.fpvState.pdrDriven) && document.activeElement.tagName !== 'INPUT') {
        e.preventDefault();
        this._stepInLiveFPV(1);
      }
    });

    // Quick Locator Modal ("🎯 我在哪？单手速选定位盘 + 一键直达 + 滚轮选桌号")
    document.getElementById('btn-where-am-i-top').addEventListener('click', () => this.openQuickLocator());
    document.getElementById('btn-quick-locate').addEventListener('click', () => this.openQuickLocator());
    document.getElementById('btn-pdr-calib').addEventListener('click', () => this.openQuickLocator());
    document.getElementById('btn-close-locator').addEventListener('click', () => this.closeQuickLocator());
    this.el.locatorModal.addEventListener('click', (e) => {
      if (e.target === this.el.locatorModal) this.closeQuickLocator();
    });
    const applyLocDirect = (targetOverride = null) => {
      const target = targetOverride || this.resolveQueryToTarget(this.el.locDirectInput.value);
      if (!target) {
        const warning = this._boothInputWarning(this.el.locDirectInput.value);
        this._showMapToast(warning ? `⚠️ ${warning}` : '⚠️ 未识别位置，可输入如「1461」「东7 Q-08ab」「红大玉」「eplus」', warning ? 5000 : 2200);
        return;
      }
      this.el.locDirectSuggest.classList.add('hidden');
      this.closeQuickLocator();
      this.el.sidebar.classList.remove('open');
      this._setUserPoint(target.x, target.z, target.floor, target.label, target.nodeId || null, 'manual', target.hallId || null);
      if (this.activeTarget) {
        const wasFpv = this.fpvState.active;
        const wasPdrDriven = this.fpvState.pdrDriven;
        this.navigateToTarget(this.activeTarget, !wasFpv, { preserveCustomFlag: true });
        if (wasFpv && this.activeRoute) {
          this.startFPVGuidance(wasPdrDriven);
          this._showFPVToast(`✅ 位置已直达：${target.label}`);
        }
      } else if (this.fpvState.active) {
        const pitch = this.fpvState.sensorPitchEnabled && this.pdr.hasPitchSensor ? this.pdr.getPitchRad() : -0.06;
        this.scene3d.updateFPVPose({
          x: target.x,
          z: target.z,
          floor: this.userPos.floor,
          heading: this.pdr.getSceneHeadingRad(),
          pitch,
          instant: true,
        });
        this._syncFPVFloorPills(this.userPos.floor);
        this._refreshLiveFPVBanner();
        this._drawFPVMiniMap({ x: target.x, z: target.z, floor: this.userPos.floor });
        this._showFPVToast(`✅ 实景位置已直达：${target.label}`);
      } else if (!this.hasCustomDestination && !this.routeManuallyCleared) {
        this._syncDefaultCopilotRoute({ focusView: true });
      } else {
        this._syncFloorViewForUserPos(this.userPos.floor);
        this.scene3d.focusPoint(target.x, target.z, this.userPos.floor, 58);
      }
      this._showMapToast(`📍 当前位置已直达：${target.label} (${this.userPos.floor})`);
    };
    document.getElementById('btn-loc-direct-go').addEventListener('click', () => applyLocDirect());
    this.el.locDirectInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') applyLocDirect();
    });
    this.el.locDirectInput.addEventListener('input', () => {
      this._renderNavSuggestions(this.el.locDirectInput.value, this.el.locDirectSuggest, (res) => {
        applyLocDirect(res);
      });
    });

    this.el.locTabs.querySelectorAll('.loc-tab').forEach((btn) => {
      btn.addEventListener('click', () => this._selectLocatorCategory(btn.dataset.cat));
    });

    // Scroll-snap Drum Wheel Listeners (Table Number + a/b/ab Side)
    this.el.locWheelNum.addEventListener('scroll', () => {
      if (this._wheelSyncing) return;
      if (this._wheelNumRaf) cancelAnimationFrame(this._wheelNumRaf);
      this._wheelNumRaf = requestAnimationFrame(() => this._onNumWheelScroll());
    }, { passive: true });
    this.el.locWheelAb.addEventListener('scroll', () => {
      if (this._wheelSyncing) return;
      if (this._wheelAbRaf) cancelAnimationFrame(this._wheelAbRaf);
      this._wheelAbRaf = requestAnimationFrame(() => this._onAbWheelScroll());
    }, { passive: true });

    document.getElementById('btn-loc-confirm').addEventListener('click', () => this._confirmQuickLocator());

    // Indoor PDR (Step Counter + Compass) Controls
    this.el.btnPdrToggle.addEventListener('click', () => this._togglePDR());
    document.getElementById('pdr-stride-pills').querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('pdr-stride-pills').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
        this.pdr.setStrideLength(Number(btn.dataset.stride));
      });
    });
    this.el.pdrSnapRoute.addEventListener('change', () => {
      this.pdr.snapToRoute = this.el.pdrSnapRoute.checked;
    });
    this.el.pdrHeadingSlider.addEventListener('input', () => {
      const deg = Number(this.el.pdrHeadingSlider.value);
      this.pdr.setManualHeadingDeg(deg);
    });
    document.getElementById('btn-pdr-align-route').addEventListener('click', () => this._alignPDRHeadingToRoute());
    document.getElementById('btn-pdr-step1').addEventListener('click', () => this._triggerManualPDRSteps(1));
    document.getElementById('btn-pdr-step5').addEventListener('click', () => this._triggerManualPDRSteps(5));
    this.el.btnPdrStepAuto.addEventListener('click', () => this._togglePDRAutoStep());

    this.el.btnSimWalk.addEventListener('click', () => this._toggleWalkSimulation());
    this.el.btnFollowCam.addEventListener('click', () => {
      const next = !this.scene3d.userState.followCamera;
      this.scene3d.setFollowCamera(next);
      this.el.btnFollowCam.classList.toggle('active', next);
    });
    document.getElementById('btn-clear-route').addEventListener('click', () => this._clearRoute());

    // Inspector Actions
    document.getElementById('btn-close-inspector').addEventListener('click', () => {
      this.el.inspector.classList.add('hidden');
      this.scene3d.highlightBooth(null);
    });
    document.getElementById('btn-pin-space').addEventListener('click', () => {
      if (!this.inspectedItem || this.inspectedItem.kind !== 'booth') return;
      let block = this.inspectedItem.data;
      const num = parseInt(this.el.inspSpaceNum.value, 10);
      const ab = this.el.inspSpaceAb.value;
      // If user enters a wall space number belonging to another wall segment of the same block/hall, switch cleanly!
      if (Number.isFinite(num) && (num < block.minSpace || num > block.maxSpace)) {
        const sibling = CIRCLE_BLOCKS.find(
          (b) => b.hallId === block.hallId && b.code === block.code && num >= b.minSpace && num <= b.maxSpace
        );
        if (sibling) {
          block = sibling;
          this.inspectedItem.data = sibling;
          this.scene3d.highlightBooth(sibling.id);
        }
      }
      if (!(num >= block.minSpace && num <= block.maxSpace)) {
        const hallShort = HALL_BY_ID[block.hallId].name.replace(/馆.*/, '');
        const warning = this._boothInputWarning(`${hallShort} ${block.code}-${num}`);
        this._showMapToast(`⚠️ ${warning || `没有这个桌号（${block.code}区编号：${block.minSpace}–${block.maxSpace}）`}`, 5000);
        return;
      }
      const pos = getSpacePositionInBlock(block, num, ab);
      const hall = HALL_BY_ID[block.hallId];
      const codeStr = `${hall.name} ${block.code}-${String(num).padStart(2, '0')}${ab}`;
      const matchedCircles = getKnownCirclesAtSpace(block.hallId, block.code, num, ab, this.currentDay);
      const circleHint = matchedCircles.length > 0 ? matchedCircles.map((c) => c.displayName).join(' / ') : '';
      this.inspectedItem.exactTarget = {
        x: pos.x,
        z: pos.z,
        floor: block.floor,
        hallId: block.hallId,
        label: codeStr,
      };
      if (circleHint) {
        this.inspectedItem.saveNote = circleHint;
      }
      this.scene3d.showTargetPin({
        x: pos.x,
        z: pos.z,
        floor: block.floor,
        title: circleHint ? `${codeStr} · ${circleHint}` : codeStr,
        subtitle: `${hall.jpName} · 1F 社团桌位`,
      });
      this.scene3d.focusPoint(pos.x, pos.z, block.floor, 42);
      this._syncInspectorSaveBtn();
    });

    document.getElementById('btn-insp-nav').addEventListener('click', () => {
      if (!this.inspectedItem) return;
      const target = this.inspectedItem.exactTarget || this.inspectedItem.navTarget;
      this._switchTab('nav');
      this.el.navEndInput.value = target.label;
      if (this._isPhoneLayout()) {
        // The card covers most of a phone screen: make room for the route it was asked to show
        this.el.inspector.classList.add('hidden');
        this.el.sidebar.classList.remove('open');
      }
      this.navigateToTarget(target);
    });

    document.getElementById('btn-insp-setstart').addEventListener('click', () => {
      if (!this.inspectedItem) return;
      const t = this.inspectedItem.exactTarget || this.inspectedItem.navTarget;
      this._setUserPoint(t.x, t.z, t.floor, t.label, t.nodeId, 'manual', t.hallId);
      this.el.inspector.classList.add('hidden');
      this.el.sidebar.classList.remove('open');
      if (this.activeTarget) {
        this.navigateToTarget(this.activeTarget, true, { preserveCustomFlag: true });
      } else if (!this.hasCustomDestination && !this.routeManuallyCleared) {
        this._syncDefaultCopilotRoute({ focusView: true });
      } else {
        this._syncFloorViewForUserPos(this.userPos.floor);
        this.scene3d.focusPoint(t.x, t.z, this.userPos.floor, 58);
      }
      this._showMapToast(`📍 当前位置已设为：${t.label} (${this.userPos.floor})`);
    });

    document.getElementById('btn-insp-save').addEventListener('click', () => {
      if (!this.inspectedItem) return;
      const t = this.inspectedItem.exactTarget || this.inspectedItem.navTarget;
      if (!t) return;
      this._toggleChecklistItem(t.label, this.inspectedItem.saveNote || '');
    });

    // Comiket Traffic / Access Gate Restrictions Controls
    this.el.trafficPhasePills.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => this._setTrafficPhase(btn.dataset.phase));
    });
    this.el.btnToggleGates.addEventListener('click', () => {
      const opening = this.el.gateListPanel.classList.toggle('hidden') === false;
      this.el.btnToggleGates.classList.toggle('active', opening);
      if (opening) this._renderGateList();
    });
    this.el.btnResetGates.addEventListener('click', () => {
      this.gateOverrides = {};
      this._applyGateStatesAndReroute();
    });
    this.el.chkShowAllGates.addEventListener('change', () => {
      this.showAllGates = this.el.chkShowAllGates.checked;
      this.scene3d.updateAccessGates(this.gateStates, this.showAllGates);
    });

    // Day Plan Quick Card & Panel Actions
    const togglePlan3D = () => {
      this.planOverlayVisible = !this.planOverlayVisible;
      this._syncDayPlan3D();
      this._renderDayPlan();
    };
    if (this.el.btnDpqToggle3d) this.el.btnDpqToggle3d.addEventListener('click', togglePlan3D);
    if (this.el.btnDpToggle3d) this.el.btnDpToggle3d.addEventListener('click', togglePlan3D);
    if (this.el.btnDpqNext) this.el.btnDpqNext.addEventListener('click', () => this.navigateToNextPlanStop());
    if (this.el.btnDpNavNext) this.el.btnDpNavNext.addEventListener('click', () => this.navigateToNextPlanStop());
    if (this.el.btnDpqOpenList) {
      this.el.btnDpqOpenList.addEventListener('click', () => {
        this._switchTab('list');
      });
    }
    if (this.el.btnDpImportChk) {
      this.el.btnDpImportChk.addEventListener('click', () => this._importDayPlanToChecklist());
    }

    // One-Thumb Floating Route Co-Pilot Bar bindings
    if (this.el.cpCollapsedPill) {
      this.el.cpCollapsedPill.addEventListener('click', () => {
        this.copilotCollapsed = false;
        this._renderCopilotBar();
      });
    }
    if (this.el.btnCpCollapse) {
      this.el.btnCpCollapse.addEventListener('click', () => {
        this.copilotCollapsed = true;
        this._renderCopilotBar();
      });
    }
    if (this.el.btnCpPrev) {
      this.el.btnCpPrev.addEventListener('click', () => this._stepCopilotStop(-1));
    }
    if (this.el.btnCpNext) {
      this.el.btnCpNext.addEventListener('click', () => this._stepCopilotStop(1));
    }
    if (this.el.cpStopMain) {
      let swipeStartX = 0;
      let swipeStartY = 0;
      let swiped = false;
      this.el.cpStopMain.addEventListener('touchstart', (e) => {
        if (!e.touches || e.touches.length !== 1) return;
        swipeStartX = e.touches[0].clientX;
        swipeStartY = e.touches[0].clientY;
        swiped = false;
      }, { passive: true });
      this.el.cpStopMain.addEventListener('touchend', (e) => {
        if (!e.changedTouches || e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - swipeStartX;
        const dy = e.changedTouches[0].clientY - swipeStartY;
        if (Math.abs(dx) >= 36 && Math.abs(dx) > Math.abs(dy) * 1.35) {
          swiped = true;
          this._stepCopilotStop(dx < 0 ? 1 : -1);
        }
      }, { passive: true });
      this.el.cpStopMain.addEventListener('click', () => {
        if (swiped) {
          swiped = false;
          return;
        }
        const stop = this._getCopilotStop();
        if (stop && typeof stop.x === 'number') {
          this._ensureFloorVisible(stop.floor || '1F');
          this.scene3d.focusPoint(stop.x, stop.z, stop.floor || '1F', stop.floor === '4F' ? 68 : 48);
        }
        // The bar has room for two cut-off lines only: a tap opens the full card (it also sets the pin)
        this.inspectPlanStop(stop);
      });
    }
    if (this.el.btnCpNav) {
      this.el.btnCpNav.addEventListener('click', () => {
        const stop = this._getCopilotStop();
        if (!stop || !stop.navTarget) return;
        const alreadyRoutingThis =
          !this.hasCustomDestination &&
          this.activeRoute &&
          this.activeTarget &&
          this.activeTarget.label === stop.navTarget.label;
        if (alreadyRoutingThis) {
          this.startFPVGuidance(false);
        } else {
          this.hasCustomDestination = false;
          this.routeManuallyCleared = false;
          this._syncDefaultCopilotRoute({ focusView: true });
          this._renderCopilotBar();
        }
      });
    }
    this.el.btnCpCustomFpv.addEventListener('click', () => this.startFPVGuidance(false));
    this.el.btnCpCustomEnd.addEventListener('click', () => this._clearRoute());
    if (this.el.btnCpSkipNext) {
      this.el.btnCpSkipNext.addEventListener('click', () => {
        const stop = this._getCopilotStop();
        if (!stop || !stop.corpCode || stop.kind === 'event') return;
        const plan = getDayPlan(this.currentDay);
        const pool =
          this.planPhaseFilter === 'ALL'
            ? plan?.stops || []
            : (plan?.stops || []).filter((s) => s.phaseId === this.planPhaseFilter);
        const curIdx = pool.findIndex((s) => s.id === stop.id);
        const undo = this._makeStopUndo(stop);
        this.tracker.setPlanStopSkipped(stop, this.currentDay);
        const nextStop =
          pool
            .slice(curIdx + 1)
            .find((s) => !s.optional && this.tracker.getPlanStopStatus(s, this.currentDay) === 'todo') ||
          pool.find((s) => !s.optional && this.tracker.getPlanStopStatus(s, this.currentDay) === 'todo') ||
          pool[(curIdx + 1) % Math.max(1, pool.length)];
        this.planFocusStopId = nextStop ? nextStop.id : null;
        this.routeManuallyCleared = false;
        this._renderCopilotBar();
        if (!this.hasCustomDestination) {
          this._syncDefaultCopilotRoute({ focusView: true });
        } else if (nextStop && typeof nextStop.x === 'number') {
          this._ensureFloorVisible(nextStop.floor || '1F');
          this.scene3d.focusPoint(nextStop.x, nextStop.z, nextStop.floor || '1F', nextStop.floor === '4F' ? 68 : 48);
        }
        this._showMapToast(`⏳ 已暂跳「${stop.code} ${stop.shortTitle}」，可在台账「仅暂跳」里补领`, 8000, undo);
      });
    }
    if (this.el.btnCpDoneNext) {
      this.el.btnCpDoneNext.addEventListener('click', () => {
        const stop = this._getCopilotStop();
        if (stop) this._setStopAsStartAndNavNext(stop);
      });
    }
    if (this.el.btnCpList) {
      this.el.btnCpList.addEventListener('click', () => {
        this._switchTab('list');
        this.el.sidebar.classList.add('open');
      });
    }

    // Keep Co-Pilot bar cleanly hidden whenever mobile sidebar, Inspector Card, or FPV HUD is visible!
    const copilotVisObserver = new MutationObserver(() => this._syncCopilotVisibility());
    if (this.el.sidebar) copilotVisObserver.observe(this.el.sidebar, { attributes: true, attributeFilter: ['class'] });
    if (this.el.inspector) copilotVisObserver.observe(this.el.inspector, { attributes: true, attributeFilter: ['class'] });
    if (this.el.fpvHud) copilotVisObserver.observe(this.el.fpvHud, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', () => this._syncCopilotVisibility());

    // Checklist Actions
    document.getElementById('btn-add-chk').addEventListener('click', () => {
      const code = this.el.chkCode.value.trim();
      const note = this.el.chkNote.value.trim();
      if (!code) return;
      const warning = this._boothInputWarning(code);
      if (warning) {
        alert(`${warning}\n请改正后再添加。`);
        return;
      }
      this._addChecklistItem(code, note);
      this.el.chkCode.value = '';
      this.el.chkNote.value = '';
    });

    document.getElementById('btn-nav-next-chk').addEventListener('click', () => {
      const next = this.checklist.find((item) => !item.done);
      if (!next) {
        alert('清单中所有摊位均已完成，或清单为空！');
        return;
      }
      const target = next.pos || this.resolveQueryToTarget(next.code);
      if (target) {
        this._switchTab('nav');
        this.el.navEndInput.value = next.code;
        this.navigateToTarget(target);
      } else {
        alert(this._boothInputWarning(next.code) || `无法解析摊位「${next.code}」，请检查格式（例如：東1 ア-05a 或 1111）`);
      }
    });
  }

  _switchTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
    document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabName}`));
  }

  // ==================== DAY SWITCHING & HALL CARDS ====================

  _applyDayUI(day) {
    const dayChanged = this.currentDay !== day;
    this.currentDay = day;
    if (dayChanged) {
      this.planPhaseFilter = 'ALL';
      this.planFocusStopId = null;
    }
    const info = C109_DAYS[day];
    document.querySelectorAll('.day-btn').forEach((b) => b.classList.toggle('active', Number(b.dataset.day) === day));
    this.el.dayMetaLine.textContent = `2026.${info.date} · ${info.label} · ${info.hours}`;
    this.el.hallListDayTag.textContent = `${info.label} (${info.date})`;
    this.scene3d.applyDay(day);
    this._renderHallCards();
    this._renderCorpFreebies();
    if (this.freebieHighlight) this._syncFreebie3DHighlight();
    this._syncDayPlan3D();
    this._renderDayPlan();
    if (dayChanged) {
      this.routeManuallyCleared = false;
      if (!this.hasCustomDestination) {
        const mapInView = this._isPhoneLayout() && this.el.inspector.classList.contains('hidden');
        this._syncDefaultCopilotRoute({ focusView: mapInView, keepInspector: true });
      }
      this._syncAutoTrafficPhase();
      this._saveUiState();
    }

    // Keep open inspector card live-synced with selected day!
    if (this.inspectedItem && !this.el.inspector.classList.contains('hidden')) {
      if (this.inspectedItem.kind === 'hall') {
        this.inspectHall(this.inspectedItem.data);
      } else if (this.inspectedItem.kind === 'booth') {
        const num = this.inspectedItem.data.boothType === 'circle' ? parseInt(this.el.inspSpaceNum.value, 10) : null;
        const ab = this.el.inspSpaceAb.value;
        this.inspectBooth(this.inspectedItem.data, num, ab);
      } else if (this.inspectedItem.kind === 'circle' && this.inspectedItem.data.day !== day) {
        this.el.inspector.classList.add('hidden');
      }
    }
  }

  _renderHallCards() {
    const container = this.el.hallCards;
    container.innerHTML = '';

    // Group active halls first, then renovation-closed summary
    const activeHalls = HALLS.filter((h) => h.status === 'active');
    for (const h of activeHalls) {
      const card = document.createElement('div');
      card.className = 'hall-card';
      card.style.borderLeftColor = h.color;
      const gList = (h.genres[this.currentDay] || []).join(' / ');
      card.innerHTML = `
        <div class="hall-card-head">
          <strong>${h.name} <small style="font-weight:500;color:var(--text-muted)">${h.blockRange}</small></strong>
          <span>${h.floor}</span>
        </div>
        <div class="hall-card-genres">${gList}</div>
      `;
      card.addEventListener('click', () => {
        // Auto-select appropriate floor filter when clicking 4F vs 1F hall
        this._ensureFloorVisible(h.floor);
        this.inspectHall(h);
        this.scene3d.focusHall(h.id);
        this.el.sidebar.classList.remove('open');
      });
      container.appendChild(card);
    }

    // Closed East 4-6 Notice Card
    const closedCard = document.createElement('div');
    closedCard.className = 'hall-card closed';
    closedCard.innerHTML = `
      <div class="hall-card-head">
        <strong>🚧 东4・东5・东6馆【改修工事闭馆】</strong>
        <span>禁止通行</span>
      </div>
      <div class="hall-card-genres">2026年大规模改修工程期间停止使用，东西移动请走东画廊或东1–3侧通道。</div>
    `;
    closedCard.addEventListener('click', () => {
      this.scene3d.focusHall('east5');
      this.inspectHall(HALL_BY_ID.east5);
    });
    container.appendChild(closedCard);
  }

  _ensureFloorVisible(floor) {
    if (this.scene3d.floorFilter !== 'ALL' && this.scene3d.floorFilter !== floor) {
      this._setFloorView('ALL');
    }
  }

  _setFloorView(floor) {
    document.querySelectorAll('.fl-btn').forEach((b) => b.classList.toggle('active', b.dataset.floor === floor));
    this.scene3d.setFloorFilter(floor);
  }

  // ==================== SMART C109 BOOTH / CODE PARSER & SEARCH ====================

  /**
   * Parse Comiket Circle block / space queries WITH OR WITHOUT hall number!
   * Supports all authentic Comiket notations:
   *  - Without hall number: "東ア", "东ア-05a", "东B", "东b12a", "西あ", "西め-22ab", "南a", "南a40a", "南k-05b"
   *  - Bare block/space:    "ア-45b", "ユ", "B-12a", "め22a", "d-16b"
   *  - With hall/day/weekday prefix: "1日目 東ア-05a", "火曜 东B12", "東2 ア-45a", "西1 め-22ab", "南2 d-16b"
   *  - With wall wording, as the day plans write it: "东7壁 A-14b", "东1西壁 ア-19", "西壁 め-66ab" (the number alone decides the wall)
   * Automatically maps wing + letter/kana to the exact hall(s) (and fixes accidental case/kana shifts when wing is given!).
   */
  _parseCircleQuery(raw) {
    const hit = this._parseCircleCode(raw);
    return hit && hit.kind !== 'invalid' ? hit : null;
  }

  _parseCircleCode(raw) {
    const norm = (raw || '')
      .normalize('NFKC')
      .replace(/[ー－—―‐−]/g, '-')
      .trim();
    if (!norm) return null;

    const re = /^(?:(?:[1-3]\s*日目|[火水木金土日]曜?日?|day\s*[1-3])\s*)?(?:(東|东|西|南)(?!\s*壁)\s*([1-8])?\s*(?:ホール|馆|館|地区)?\s*)?(?:(?:[東东西南北前后後]|中庭)?\s*壁\s*)?([ア-ユあ-ゆA-Za-z])(?:\s*-?\s*(\d{1,2})\s*(ab|a|b)?)?$/iu;
    const m = norm.match(re);
    if (!m) return null;

    const wingRaw = m[1] || '';
    const hallNum = m[2] || '';
    let blockChar = m[3];
    const hasSpaceNum = typeof m[4] === 'string' && m[4].length > 0;
    const spaceNum = hasSpaceNum ? parseInt(m[4], 10) : null;
    const ab = (m[5] || '').toLowerCase();

    // Normalize wing character -> canonical wing family ('east' | 'west' | 'south')
    let wingFamily = null;
    if (wingRaw === '東' || wingRaw === '东') wingFamily = 'east';
    else if (wingRaw === '西') wingFamily = 'west';
    else if (wingRaw === '南') wingFamily = 'south';

    // Smart script/case normalization when the user explicitly gave a wing (e.g. "东b12" -> East7 "B", "南A05" -> South "a", "东あ05" -> East "ア", "西メ22" -> West "め")
    if (wingFamily === 'east') {
      if (/^[a-z]$/.test(blockChar)) blockChar = blockChar.toUpperCase();
      else if (/^[あ-ゆ]$/.test(blockChar)) blockChar = String.fromCharCode(blockChar.charCodeAt(0) + 0x60);
    } else if (wingFamily === 'west') {
      if (/^[ア-メ]$/.test(blockChar)) blockChar = String.fromCharCode(blockChar.charCodeAt(0) - 0x60);
    } else if (wingFamily === 'south') {
      if (/^[A-Z]$/.test(blockChar)) blockChar = blockChar.toLowerCase();
    }

    // Match candidate blocks by exact normalized code (ordered by minSpace so wall segments list 01-32 before 33-54!)
    let candidates = CIRCLE_BLOCKS.filter((b) => b.code === blockChar).sort((a, b) => a.minSpace - b.minSpace);
    if (candidates.length === 0) return null;

    // Filter by explicit wing family if provided (prevents "西B" or "南ア" from silently matching the wrong wing)
    if (wingFamily) {
      const wingFiltered = candidates.filter((b) => {
        const w = HALL_BY_ID[b.hallId]?.wing || '';
        return wingFamily === 'east' ? (w === 'east' || w === 'east_new') : w === wingFamily;
      });
      if (wingFiltered.length === 0) return null;
      candidates = wingFiltered;
    }

    // Filter by explicit hall number if provided (e.g., "東2 ア" -> east2)
    const anyHall = candidates;
    let wrongHall = null; // the hall that was typed, when this block is not in it
    if (hallNum && wingFamily) {
      const expectedId = `${wingFamily}${hallNum}`;
      const exactHall = candidates.filter((b) => b.hallId === expectedId);
      if (exactHall.length > 0) candidates = exactHall;
      else wrongHall = { id: expectedId, name: `${wingRaw === '東' ? '东' : wingRaw}${hallNum}馆` };
    }
    const wrongHallHit = (code, alt) => {
      const hall = HALL_BY_ID[wrongHall.id];
      const homes = [...new Set(anyHall.map((b) => HALL_BY_ID[b.hallId].name))].join('、');
      const why = !hall
        ? '没有这个馆'
        : hall.status !== 'active'
          ? '改修闭馆中，没有摊位'
          : anyHall[0].floor !== hall.floor
            ? '不是社团区'
            : '';
      return {
        kind: 'invalid',
        title: `${wrongHall.name}没有 ${code}`,
        detail: `${why ? `${wrongHall.name}${why}；` : ''}${blockChar}区在${homes}`,
        alt,
      };
    };

    if (hasSpaceNum) {
      const hasSpace = (b) => spaceNum >= b.minSpace && spaceNum <= b.maxSpace;
      const spaceTarget = (b) => {
        const hall = HALL_BY_ID[b.hallId];
        const pos = getSpacePositionInBlock(b, spaceNum, ab);
        return {
          kind: 'space',
          booth: b,
          candidates,
          spaceNum,
          ab,
          x: pos.x,
          z: pos.z,
          floor: b.floor,
          hallId: b.hallId,
          label: `${hall.name} ${b.code}-${String(spaceNum).padStart(2, '0')}${ab}`,
          subtitle: `${hall.jpName} · ${b.kind === 'wall' ? '壁摊位' : '岛摊位'} (${b.minSpace}–${b.maxSpace})`,
        };
      };
      // Pick the exact hall segment containing this space number (e.g. ア01-39=east1, 40-56=east2, 57-95=east3; a01-32=south2, 33-54=south1!)
      const chosen = candidates.find(hasSpace);
      if (chosen && wrongHall) {
        return wrongHallHit(`${blockChar}-${String(spaceNum).padStart(2, '0')}${ab}`, spaceTarget(chosen));
      }
      if (chosen) return spaceTarget(chosen);

      // No such space: say which numbers exist instead of sending the user to the nearest booth
      const code = `${blockChar}-${String(spaceNum).padStart(2, '0')}${ab}`;
      const pad = (n) => String(n).padStart(2, '0');
      const ranges = new Map();
      for (const b of candidates) {
        const list = ranges.get(b.hallId) || [];
        const last = list[list.length - 1];
        if (last && b.minSpace <= last[1] + 1) last[1] = Math.max(last[1], b.maxSpace);
        else list.push([b.minSpace, b.maxSpace]);
        ranges.set(b.hallId, list);
      }
      const rangeText = [...ranges]
        .map(([id, list]) => `${HALL_BY_ID[id].name} ${list.map(([from, to]) => `${pad(from)}–${pad(to)}`).join('、')}`)
        .join('，');
      const elsewhere = anyHall.find(hasSpace);
      const hallText = hallNum && ranges.size === 1 ? `${HALL_BY_ID[candidates[0].hallId].name} ` : '';
      return {
        kind: 'invalid',
        title: `没有 ${hallText}${code} 这个摊位`,
        detail: `${blockChar}区编号：${rangeText}${elsewhere ? `；${code} 在${HALL_BY_ID[elsewhere.hallId].name}` : ''}`,
        alt: elsewhere ? spaceTarget(elsewhere) : null,
      };
    }

    // Block-only query (e.g. "東ア", "东B", "西め", "南a", "南k"): return ALL matching segments + primary block!
    const primary = candidates[0];
    const pHall = HALL_BY_ID[primary.hallId];
    const blockHit = {
      kind: 'booth',
      booth: primary,
      candidates,
      x: primary.x,
      z: primary.z,
      floor: primary.floor,
      hallId: primary.hallId,
      label: `${pHall.name} ${primary.code}区`,
      subtitle: `${pHall.jpName} · 编号 ${primary.minSpace}–${primary.maxSpace}`,
    };
    return wrongHall ? wrongHallHit(`${blockChar}区`, blockHit) : blockHit;
  }

  /**
   * Booth numbers that are well-formed but do not exist ("ア-99", "东2 ア-10", "东4 ア-05", "1399", "103").
   * Returns { title, detail, alt } or null when the input is fine or is not a booth number at all.
   * `unfinished: true` marks three digits that begin real four-digit numbers: not worth a warning while still typing.
   */
  _checkBoothInput(raw) {
    const circle = this._parseCircleCode(raw);
    if (circle) return circle.kind === 'invalid' ? circle : null;
    const m = (raw || '')
      .normalize('NFKC')
      .trim()
      .match(/^(?:[東东西南]\s*[1-8]\s*(?:[馆館]|ホール)?\s*(?:\(企业摊\)\s*)?)?(?:no\.?\s*|#)?([1-9]\d{2,3})$/i);
    if (!m || CORPORATE_BOOTHS.some((c) => c.code === m[1])) return null;
    if (m[1].length === 3) {
      // A name may simply contain the number ("@Emil386")
      const whole = new RegExp(`(?<!\\d)${m[1]}(?!\\d)`);
      if (KNOWN_CIRCLES.some((c) => whole.test(`${c.circleName || ''} ${c.author || ''}`))) return null;
      const codes = CORPORATE_BOOTHS.map((c) => c.code).sort();
      const longer = codes.filter((c) => c.length === 4 && c.startsWith(m[1]));
      const short = codes.filter((c) => c.length === 3);
      return {
        kind: 'invalid',
        title: `没有企业摊 ${m[1]}`,
        detail: longer.length ? `是不是少打了一位：${longer.join('、')}` : `三位数的企业摊只有 ${short.join('、')}`,
        alt: null,
        unfinished: longer.length > 0,
      };
    }
    const near = CORPORATE_BOOTHS.map((c) => c.code)
      .filter((c) => c.length === 4 && Math.abs(c - m[1]) <= 100)
      .sort((x, y) => Math.abs(x - m[1]) - Math.abs(y - m[1]))
      .slice(0, 4)
      .sort();
    return {
      kind: 'invalid',
      title: `没有企业摊 ${m[1]}`,
      detail: near.length ? `相近的编号：${near.join('、')}` : '请核对摊位号',
      alt: null,
    };
  }

  _boothInputWarning(raw) {
    const bad = this._checkBoothInput(raw);
    return bad ? `${bad.title}（${bad.detail}）` : '';
  }

  /**
   * A query that names a hall and nothing else: "东3", "東3ホール", "西4馆", "1日目 南4", or a label this app
   * writes into the input itself, such as "西4馆 (企业摊) (4F)".
   */
  _matchHallByName(raw) {
    const norm = (raw || '').normalize('NFKC').replace(/\s*\([124]F\)$/i, '').trim();
    if (!norm) return null;
    const byName = HALLS.find((h) => h.name.normalize('NFKC') === norm || h.jpName.normalize('NFKC') === norm);
    if (byName) return byName;
    const m = norm.match(
      /^(?:(?:[1-3]\s*日目|[火水木]曜日?|day\s*[1-3])\s*)?(東|东|西|南)\s*([1-8])\s*(?:号?\s*[馆館]|ホール|hall)?$/iu
    );
    if (!m) return null;
    const wing = m[1] === '西' ? 'west' : m[1] === '南' ? 'south' : 'east';
    return HALL_BY_ID[`${wing}${m[2]}`] || null;
  }

  /**
   * Parse arbitrary user queries including Comiket space codes:
   *  - Without hall number: "東ア-05a", "东B-12a", "西め-22ab", "南d-16b", "東ア", "西あ", "南a"
   *  - Corporate numbers/names: "1111", "Yostar", "2221", "ANIPLEX", "绝区零", "明日方舟"
   *  - Halls & Landmarks: "东3", "西4", "屋上", "红大玉", "国际展示场站", "救护室"
   */
  resolveQueryToTarget(raw) {
    const q = (raw || '').trim();
    if (!q) return null;
    const qLower = q.toLowerCase();

    // 0. Exact GPS lat,lon coordinate parser (e.g. "35.6312, 139.7971" or Google Maps "@35.6312,139.7971")
    const gpsMatch = q.match(/(-?\d{1,2}\.\d{3,})[,\s]+(-?\d{2,3}\.\d{3,})/);
    if (gpsMatch) {
      const lat = parseFloat(gpsMatch[1]);
      const lon = parseFloat(gpsMatch[2]);
      if (lat > 35.5 && lat < 35.8 && lon > 139.6 && lon < 139.95) {
        const pt = latLonToScene(lat, lon);
        const fl = this._inferFloorAtPosition(pt.x, pt.z, this.userPos?.floor || '2F');
        const hall = detectHallAtPosition(pt.x, pt.z, fl);
        return {
          kind: 'coords',
          x: pt.x,
          z: pt.z,
          floor: fl,
          hallId: hall?.id || null,
          label: hall ? `${hall.name} (${lat.toFixed(5)}, ${lon.toFixed(5)})` : `GPS坐标 (${lat.toFixed(5)}, ${lon.toFixed(5)})`,
          subtitle: `${fl} · 精准经纬度定位`,
        };
      }
    }

    // 0b. A booth number that does not exist must not fall through to a text match somewhere else
    if (this._checkBoothInput(q)) return null;

    // 1. Exact corporate booth number (e.g., "1111", "2621", "112")
    const numMatch = q.match(/\b(\d{3,4})\b/);
    if (numMatch) {
      const corp = CORPORATE_BOOTHS.find((c) => c.code === numMatch[1]);
      if (corp) {
        const hall = HALL_BY_ID[corp.hallId];
        return {
          kind: 'booth',
          booth: { ...corp, boothType: 'corporate' },
          x: corp.x,
          z: corp.z,
          floor: corp.floor,
          hallId: corp.hallId,
          label: `${hall.name} No.${corp.code} ${corp.name}`,
          subtitle: corp.ip,
        };
      }
    }

    // 2 & 3. Comiket Circle Space / Block Code parser (works WITH OR WITHOUT hall number!)
    const circleHit = this._parseCircleQuery(q);
    if (circleHit) {
      if (circleHit.kind === 'space') {
        const matched =
          getKnownCirclesAtSpace(circleHit.hallId, circleHit.booth.code, circleHit.spaceNum, circleHit.ab, this.currentDay)[0] ||
          getKnownCirclesAtSpace(circleHit.hallId, circleHit.booth.code, circleHit.spaceNum, circleHit.ab, null)[0];
        if (matched) {
          return {
            kind: 'circle',
            circle: matched,
            booth: circleHit.booth,
            x: matched.x,
            z: matched.z,
            floor: matched.floor,
            hallId: matched.hallId,
            label: matched.fullCode,
            subtitle: `${matched.day}日目 · ${matched.displayName}${matched.desc ? ` · ${matched.desc}` : ''}`,
          };
        }
      }
      return circleHit;
    }

    // 3a. A hall named on its own: must win over booths that merely mention that hall in their notes
    const namedHall = this._matchHallByName(q);
    if (namedHall) return this._hallTarget(namedHall);

    // 3b. Imported Verified Doujin Circle name / author / tag / desc match
    const knownCircleHits = searchKnownCircles(q, this.currentDay);
    if (knownCircleHits.length > 0) {
      const c = knownCircleHits[0];
      return {
        kind: 'circle',
        circle: c,
        booth: c.blockObj,
        x: c.x,
        z: c.z,
        floor: c.floor,
        hallId: c.hallId,
        label: c.fullCode,
        subtitle: `${c.day}日目 · ${c.displayName}${c.desc ? ` · ${c.desc}` : ''}`,
      };
    }

    // 4. Corporate name / IP / desc / area / freebie item substring search
    const corpHit = CORPORATE_BOOTHS.find((c) => {
      const fb = getCorpFreebieByCode(c.code);
      return (
        c.name.toLowerCase().includes(qLower) ||
        c.ip.toLowerCase().includes(qLower) ||
        (c.desc && c.desc.toLowerCase().includes(qLower)) ||
        (c.area && c.area.toLowerCase().includes(qLower)) ||
        (fb && fb._searchBlob.includes(qLower))
      );
    });
    if (corpHit) {
      const hall = HALL_BY_ID[corpHit.hallId];
      const fb = getCorpFreebieByCode(corpHit.code);
      return {
        kind: 'booth',
        booth: { ...corpHit, boothType: 'corporate' },
        x: corpHit.x,
        z: corpHit.z,
        floor: corpHit.floor,
        hallId: corpHit.hallId,
        label: `${hall.name} No.${corpHit.code} ${corpHit.name}`,
        subtitle: fb ? `🎁 ${fb.summary}` : corpHit.ip,
      };
    }

    // 5. Landmark match
    const lmHit = LANDMARKS.find(
      (l) => l.name.toLowerCase().includes(qLower) || l.jpName.toLowerCase().includes(qLower) || l.desc.toLowerCase().includes(qLower)
    );
    if (lmHit) {
      return {
        kind: 'landmark',
        landmark: lmHit,
        x: lmHit.x,
        z: lmHit.z,
        floor: lmHit.floor,
        nodeId: lmHit.nodeId,
        label: lmHit.name,
        subtitle: lmHit.jpName,
      };
    }

    // 6. Hall name or genre match (current day preferred, fallback to any day's genres or hall notes!)
    const hallHit =
      HALLS.find(
        (h) =>
          h.name.toLowerCase().includes(qLower) ||
          h.jpName.toLowerCase().includes(qLower) ||
          (h.genres[this.currentDay] || []).some((g) => g.toLowerCase().includes(qLower))
      ) ||
      HALLS.find(
        (h) =>
          [1, 2, 3].some((d) => (h.genres[d] || []).some((g) => g.toLowerCase().includes(qLower))) ||
          (h.notes && h.notes.toLowerCase().includes(qLower))
      );
    return hallHit ? this._hallTarget(hallHit) : null;
  }

  _hallTarget(hall) {
    return {
      kind: 'hall',
      hall,
      x: hall.x,
      z: hall.z,
      floor: hall.floor,
      hallId: hall.id,
      nodeId: hall.entryNode,
      label: hall.name,
      subtitle: `${hall.floor} · ${hall.blockRange}`,
    };
  }

  _handleSearchInput() {
    const q = this.el.searchInput.value.trim();
    this.el.btnClearSearch.classList.toggle('hidden', !q);
    if (!q) {
      this.el.searchResults.classList.add('hidden');
      return;
    }

    const qLower = q.toLowerCase();
    const results = [];

    // Check direct circle space / block code parse first (works WITHOUT typing hall number, e.g. "東ア", "东B-12a", "西め", "南a")!
    const addedCircleIds = new Set();
    const addedKnownCircleIds = new Set();
    const checked = this._checkBoothInput(q);
    const badBooth = checked?.unfinished ? null : checked;
    if (badBooth) {
      results.push({ title: `⚠️ ${badBooth.title}`, sub: badBooth.detail, tag: '编号有误', color: '#c2410c', onClick: null });
      if (badBooth.alt) {
        const alt = badBooth.alt;
        results.push({
          title: `🎯 是不是要找：${alt.label}`,
          sub: alt.subtitle,
          tag: alt.floor,
          color: '#2563eb',
          onClick: () => this._selectResolvedTarget(alt, true),
        });
      }
    }
    const circleParsed = this._parseCircleQuery(q);
    if (circleParsed && circleParsed.kind === 'space') {
      addedCircleIds.add(circleParsed.booth.id);
      const exactKnown = getKnownCirclesAtSpace(circleParsed.hallId, circleParsed.booth.code, circleParsed.spaceNum, circleParsed.ab, null);
      for (const kc of exactKnown) {
        addedKnownCircleIds.add(kc.id);
        results.push({
          title: `⭐ ${kc.fullCode} · ${this._escHtml(kc.displayName)}`,
          sub: `${kc.day}日目 · ${this._escHtml(kc.desc || kc.author || '已收录同人社团')}`,
          tag: `${kc.day}日目`,
          color: kc.isWall ? '#e11d48' : '#059669',
          onClick: () => {
            this.inspectCircle(kc);
            this.scene3d.focusPoint(kc.x, kc.z, kc.floor, 44);
          },
        });
      }
      results.push({
        title: `🎯 精准定位：${circleParsed.label}`,
        sub: circleParsed.subtitle,
        tag: circleParsed.floor,
        color: '#e11d48',
        onClick: () => this._selectResolvedTarget(circleParsed, true),
      });
    } else if (circleParsed && circleParsed.candidates) {
      for (const b of circleParsed.candidates) {
        addedCircleIds.add(b.id);
        const h = HALL_BY_ID[b.hallId];
        const kcCount = getKnownCirclesForBlock(b.hallId, b.code, null).length;
        results.push({
          title: `${h.name} · ${b.code}区 (${b.minSpace}–${b.maxSpace})`,
          sub: `${h.jpName} · ${b.kind === 'wall' ? '壁摊位' : '岛摊位'}${kcCount ? ` · 已收录 ${kcCount} 社` : '（自动识别所属展馆）'}`,
          tag: '社团',
          color: h.color,
          onClick: () => {
            this._ensureFloorVisible('1F');
            this.inspectBooth(b);
            this.scene3d.focusPoint(b.x, b.z, '1F', 52);
          },
        });
      }
    }

    // Imported Verified Doujin Circle matches (circle name, author, @handle, work/tag, space code)
    for (const kc of searchKnownCircles(q, this.currentDay)) {
      if (addedKnownCircleIds.has(kc.id)) continue;
      addedKnownCircleIds.add(kc.id);
      const titleLine = kc.circleName && kc.author ? `${kc.circleName} (${kc.author})` : kc.displayName;
      results.push({
        title: `${kc.fullCode} · ${this._escHtml(titleLine)}`,
        sub: `${kc.day}日目 · ${this._escHtml(kc.desc || (kc.tags || []).join(' / '))}`,
        tag: kc.isWall ? `${kc.day}日壁` : `${kc.day}日社`,
        color: kc.isWall ? '#e11d48' : '#059669',
        onClick: () => {
          this.inspectCircle(kc);
          this.scene3d.focusPoint(kc.x, kc.z, kc.floor, 44);
        },
      });
    }

    // Corporate matches (search code, official JP name, bilingual IP, official pamphlet desc, Girls Area, and freebie items!)
    for (const c of CORPORATE_BOOTHS) {
      const fb = getCorpFreebieByCode(c.code);
      if (
        c.code.includes(q) ||
        c.name.toLowerCase().includes(qLower) ||
        c.ip.toLowerCase().includes(qLower) ||
        (c.desc && c.desc.toLowerCase().includes(qLower)) ||
        (c.area && (c.area.toLowerCase().includes(qLower) || qLower.includes('女性'))) ||
        (fb && fb._searchBlob.includes(qLower))
      ) {
        const h = HALL_BY_ID[c.hallId];
        results.push({
          title: `${fb ? '🎁 ' : ''}No.${c.code} ${c.name}`,
          sub: `${h.name}${c.area ? ` · ${c.area}` : ''} (4F)${fb ? ` · 免费：${fb.summary}` : ` · ${c.ip}`}`,
          tag: fb ? `无料·${fb.tierLabel}` : c.area ? 'Girls' : '企业',
          color: fb ? fb.tierColor : c.area ? '#db2777' : '#d97706',
          onClick: () => {
            this._ensureFloorVisible('4F');
            this.inspectBooth({ ...c, boothType: 'corporate' });
            this.scene3d.focusPoint(c.x, c.z, '4F', 52);
          },
        });
      }
    }

    // Hall & Day Genre matches (search current day + all 3 days + hall notes!)
    let hallNameHits = 0;
    for (const h of HALLS) {
      const curGenres = (h.genres[this.currentDay] || []).join(' / ');
      const curHit =
        h.name.toLowerCase().includes(qLower) ||
        h.jpName.toLowerCase().includes(qLower) ||
        curGenres.toLowerCase().includes(qLower) ||
        h.blockRange.toLowerCase().includes(qLower) ||
        (h.notes && h.notes.toLowerCase().includes(qLower));
      const matchedOtherDay = !curHit
        ? [1, 2, 3].find((d) => d !== this.currentDay && (h.genres[d] || []).some((g) => g.toLowerCase().includes(qLower)))
        : null;
      if (curHit || matchedOtherDay) {
        const showDay = matchedOtherDay || this.currentDay;
        const showGenres = (h.genres[showDay] || []).join(' / ');
        // Searching a hall by name ("东3", "西4"): list the hall itself first, or its booths push it past the 12-row cap
        const isNameHit = h.name.toLowerCase().startsWith(qLower) || h.jpName.toLowerCase().startsWith(qLower);
        results.splice(isNameHit ? hallNameHits++ : results.length, 0, {
          title: `${h.name} (${h.jpName})`,
          sub: `${showDay}日目：${showGenres}`,
          tag: matchedOtherDay ? `${matchedOtherDay}日目` : h.floor,
          color: matchedOtherDay ? C109_DAYS[matchedOtherDay].color : h.color,
          onClick: () => {
            if (matchedOtherDay) this._applyDayUI(matchedOtherDay);
            this._ensureFloorVisible(h.floor);
            this.inspectHall(h);
            this.scene3d.focusHall(h.id);
          },
        });
      }
    }

    // Landmark & Official Facility matches
    const lmTagColors = {
      medical: '#dc2626',
      cosplay: '#db2777',
      dining: '#059669',
      parcel: '#d97706',
      service: '#4f46e5',
      facility: '#7c3aed',
    };
    for (const lm of LANDMARKS) {
      if (
        lm.name.toLowerCase().includes(qLower) ||
        lm.jpName.toLowerCase().includes(qLower) ||
        lm.desc.toLowerCase().includes(qLower)
      ) {
        results.push({
          title: lm.name,
          sub: lm.jpName,
          tag: lm.floor,
          color: lmTagColors[lm.category] || '#0284c7',
          onClick: () => {
            this._ensureFloorVisible(lm.floor);
            this.inspectLandmark(lm);
            this.scene3d.focusPoint(lm.x, lm.z, lm.floor, 75);
          },
        });
      }
    }

    // Circle block matches (deduplicated against smart circle parser above)
    for (const b of CIRCLE_BLOCKS) {
      if (addedCircleIds.has(b.id)) continue;
      if (b.code === q || b.label.includes(q)) {
        const h = HALL_BY_ID[b.hallId];
        results.push({
          title: `${h.name} · ${b.code}区 (${b.minSpace}–${b.maxSpace})`,
          sub: `${h.jpName} · ${b.kind === 'wall' ? '壁摊位' : '岛摊位'}`,
          tag: '社团',
          color: h.color,
          onClick: () => {
            this._ensureFloorVisible('1F');
            this.inspectBooth(b);
            this.scene3d.focusPoint(b.x, b.z, '1F', 52);
          },
        });
      }
    }

    const box = this.el.searchResults;
    box.innerHTML = '';
    if (results.length === 0) {
      box.innerHTML = `<div class="search-item"><div><strong>未找到匹配结果</strong><small>试试输入：東ア-05a、东B、西め、南d-16b、Yostar、原神、救护室</small></div></div>`;
    } else {
      for (const r of results.slice(0, 12)) {
        const item = document.createElement('div');
        item.className = 'search-item';
        item.innerHTML = `
          <div>
            <strong>${r.title}</strong>
            <small>${r.sub}</small>
          </div>
          <span class="search-tag" style="background:${r.color}">${r.tag}</span>
        `;
        if (r.onClick) {
          item.addEventListener('click', () => {
            r.onClick();
            box.classList.add('hidden');
            this.el.sidebar.classList.remove('open');
          });
        } else {
          item.style.cursor = 'default';
        }
        box.appendChild(item);
      }
    }
    box.classList.remove('hidden');
  }

  _selectResolvedTarget(resolved, dropPin = true) {
    this._ensureFloorVisible(resolved.floor);
    if (resolved.kind === 'circle' && resolved.circle) {
      this.inspectCircle(resolved.circle);
      this.scene3d.focusPoint(resolved.x, resolved.z, resolved.floor, 46);
    } else if (resolved.kind === 'space') {
      this.inspectBooth(resolved.booth, resolved.spaceNum, resolved.ab);
      if (dropPin) {
        this.scene3d.showTargetPin({
          x: resolved.x,
          z: resolved.z,
          floor: resolved.floor,
          title: resolved.label,
          subtitle: resolved.subtitle,
        });
      }
      this.scene3d.focusPoint(resolved.x, resolved.z, resolved.floor, 58);
    } else if (resolved.kind === 'booth') {
      this.inspectBooth(resolved.booth);
      this.scene3d.focusPoint(resolved.x, resolved.z, resolved.floor, 64);
    } else if (resolved.kind === 'hall') {
      this.inspectHall(resolved.hall);
      this.scene3d.focusHall(resolved.hall.id);
    } else if (resolved.kind === 'landmark') {
      this.inspectLandmark(resolved.landmark);
      this.scene3d.focusPoint(resolved.x, resolved.z, resolved.floor, 75);
    }
  }

  // ==================== HOVER & INSPECTOR ====================

  _handleHover(info) {
    if (!info) {
      this.el.tooltip.classList.add('hidden');
      return;
    }
    let html = '';
    if (info.kind === 'plan_stop') {
      const s = info.stop;
      const st = this.tracker.getPlanStopStatus(s, this.currentDay);
      const doneTag = st === 'done' ? ' ✅已完成' : st === 'skip' ? ' ⏳暂跳' : s.optional ? '（备选）' : '';
      html = `<strong>[${this._escHtml(s.badge)}] ${this._escHtml(s.code)} · ${this._escHtml(s.shortTitle)}${doneTag}</strong><br/>${this._escHtml(s.timeSlot || '')}${s.price ? ` · ${this._escHtml(s.price)}` : ''}`;
    } else if (info.kind === 'circle') {
      const c = info.circle;
      const titleLine = c.circleName && c.author ? `${c.circleName} / ${c.author}` : c.displayName;
      html = `<strong>${this._escHtml(c.fullCode)} · ${this._escHtml(titleLine)}</strong><br/>${c.day}日目 · ${this._escHtml(c.desc || '点击查看品书与路线导航')}`;
    } else if (info.kind === 'booth') {
      const b = info.booth;
      const h = HALL_BY_ID[b.hallId];
      if (b.boothType === 'corporate') {
        const fb = getCorpFreebieByCode(b.code);
        const st = fb ? this.tracker.getCorpStatus(b.code, this.currentDay) : null;
        const stBadge = st === 'done' ? ' ✅已领' : st === 'skip' ? ' ⏳暂跳' : fb ? ' ⬜未领' : '';
        html = `<strong>${fb ? '🎁 ' : ''}No.${b.code} ${b.name}${stBadge}</strong><br/>${h.name} (4F) · ${b.ip}${fb ? `<br/><span style="color:#fde047">🎁 免费无料(${fb.tierLabel})：${this._escHtml(fb.summary)}</span>` : ''}`;
      } else {
        html = `<strong>${h.name} · ${b.code}区</strong> (${b.kind === 'wall' ? '壁摊' : '岛摊'})<br/>桌号：${b.minSpace}–${b.maxSpace} · 点击查看/导航`;
      }
    } else if (info.kind === 'hall') {
      const h = HALL_BY_ID[info.hallId];
      html = `<strong>${h.name} (${h.jpName})</strong><br/>${h.floor} · ${h.blockRange}`;
    } else if (info.kind === 'gate') {
      const g = info.gate;
      const st = this.gateStates[g.id] || 'open';
      const stTxt = this._formatGateStatusText(g, st);
      html = `<strong>🚧 ${g.name}</strong><br/>当前：${stTxt} · 点击切换`;
    } else if (info.kind === 'landmark') {
      html = `<strong>${info.landmark.name}</strong><br/>${info.landmark.jpName}`;
    }
    this.el.tooltip.innerHTML = html;
    this.el.tooltip.style.left = `${Math.min(window.innerWidth - 250, info.clientX + 14)}px`;
    this.el.tooltip.style.top = `${Math.max(12, info.clientY - 12)}px`;
    this.el.tooltip.classList.remove('hidden');
  }

  inspectHall(hall) {
    this.scene3d.highlightBooth(null);
    const dayGenres = hall.genres[this.currentDay] || [];
    this.inspectedItem = {
      kind: 'hall',
      data: hall,
      navTarget: {
        x: hall.x,
        z: hall.z,
        floor: hall.floor,
        hallId: hall.id,
        nodeId: hall.entryNode,
        label: hall.name,
      },
      saveNote: dayGenres[0] || hall.blockRange,
    };

    this.el.inspBadge.textContent = `${hall.floor} · ${hall.wingLabel}`;
    this.el.inspBadge.style.background = hall.color;
    this.el.inspTitle.textContent = `${hall.name} (${hall.jpName})`;
    this.el.inspSub.textContent = `面积约 ${hall.area.toLocaleString()}㎡ · 区段：${hall.blockRange}`;
    const hallCirclesDay = getKnownCirclesForDay(this.currentDay, hall.id);
    const hallCirclesAll = KNOWN_CIRCLES.filter((c) => c.hallId === hall.id);
    const hallFreebies = hall.type === 'corporate' ? getCorpFreebiesByHall(hall.id) : [];
    let circleExtraHtml = '';
    if (hallFreebies.length > 0) {
      circleExtraHtml = `
        <div class="insp-circle-section">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
            <strong>🎁 本馆免费无料 (${hallFreebies.length}社 · 无需消费)</strong>
            <button class="link-btn" id="btn-open-freebie-drawer" data-hall="${hall.id}">展开速查 ↗</button>
          </div>
          <div class="insp-circle-chips">
            ${hallFreebies
              .map(
                (f) =>
                  `<button class="insp-freebie-chip ${f.tier === 'easy' ? 'easy' : ''}" data-fcode="${f.code}">No.${f.code} ${this._escHtml(f.name.slice(0, 12))}</button>`
              )
              .join('')}
          </div>
        </div>
      `;
    } else if (hallCirclesDay.length > 0) {
      const featured = hallCirclesDay.slice(0, 12);
      circleExtraHtml = `
        <div class="insp-circle-section">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
            <strong>📚 ${this.currentDay}日目 已收录同人社团 (${hallCirclesDay.length}社)</strong>
            <button class="link-btn" id="btn-open-circle-drawer">展开全部 ↗</button>
          </div>
          <div class="insp-circle-chips">
            ${featured
              .map(
                (c) =>
                  `<button class="insp-circle-chip ${c.isWall ? 'wall' : ''}" data-cid="${c.id}">${this._escHtml(c.spaceCode)} ${this._escHtml(c.displayName)}</button>`
              )
              .join('')}
          </div>
        </div>
      `;
    } else if (hallCirclesAll.length > 0) {
      const targetDay = hallCirclesAll[0].day;
      circleExtraHtml = `
        <div class="insp-circle-section">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:11.5px">
            <span>📚 本馆已收录 <strong>${targetDay}日目</strong> ${hallCirclesAll.length} 个同人社团</span>
            <button class="link-btn" id="btn-switch-circle-day" data-day="${targetDay}">切至 ${targetDay}日目查看</button>
          </div>
        </div>
      `;
    }

    this.el.inspBody.innerHTML = `
      <div><strong>${this.currentDay}日目 (${C109_DAYS[this.currentDay].date}) 题材：</strong><br/>
        ${dayGenres.map((g) => `<span class="insp-genre-pill">${g}</span>`).join('')}
      </div>
      <div style="color:var(--text-muted)">${hall.notes}</div>
      ${circleExtraHtml}
    `;
    this.el.inspBody.querySelectorAll('.insp-circle-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const c = KNOWN_CIRCLES.find((x) => x.id === btn.dataset.cid);
        if (c) {
          this.inspectCircle(c);
          this.scene3d.focusPoint(c.x, c.z, c.floor, 44);
        }
      });
    });
    const openFreebieBtn = this.el.inspBody.querySelector('#btn-open-freebie-drawer');
    if (openFreebieBtn && this.el.corpFreebiesDrawer) {
      openFreebieBtn.addEventListener('click', () => {
        const hId = openFreebieBtn.dataset.hall || 'ALL';
        this.freebieHall = hId;
        if (this.el.freebieHallPills) {
          this.el.freebieHallPills.querySelectorAll('button').forEach((b) => {
            b.classList.toggle('active', b.dataset.hall === hId);
          });
        }
        this._renderCorpFreebies();
        this._switchTab('explore');
        this.el.corpFreebiesDrawer.open = true;
        this.el.sidebar.classList.add('open');
        this.el.corpFreebiesDrawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
    this.el.inspBody.querySelectorAll('.insp-freebie-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fb = getCorpFreebieByCode(btn.dataset.fcode);
        if (fb && fb.corpObj) {
          this._ensureFloorVisible('4F');
          this.inspectBooth(fb.corpObj);
          this.scene3d.focusPoint(fb.x, fb.z, '4F', 48);
        }
      });
    });
    const openDrawerBtn = this.el.inspBody.querySelector('#btn-open-circle-drawer');
    if (openDrawerBtn && this.el.circleCatalogDrawer) {
      openDrawerBtn.addEventListener('click', () => {
        this._switchTab('explore');
        this.el.circleCatalogDrawer.open = true;
        this.el.sidebar.classList.add('open');
        this.el.circleCatalogDrawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
    const switchDayBtn = this.el.inspBody.querySelector('#btn-switch-circle-day');
    if (switchDayBtn) {
      switchDayBtn.addEventListener('click', () => {
        this._applyDayUI(Number(switchDayBtn.dataset.day));
      });
    }
    this.el.inspSpacePicker.classList.add('hidden');
    this.el.inspGateControls.classList.add('hidden');
    this.el.inspActions.classList.remove('hidden');
    this.el.inspector.classList.remove('hidden');
    this._syncInspectorSaveBtn();
  }

  inspectBooth(booth, presetSpace = null, presetAb = 'a') {
    const hall = HALL_BY_ID[booth.hallId];
    this.scene3d.highlightBooth(booth.id);

    const isCorp = booth.boothType === 'corporate';
    const corpFreebie = isCorp ? getCorpFreebieByCode(booth.code) : null;
    const baseTarget = {
      x: booth.x,
      z: booth.z,
      floor: booth.floor,
      hallId: booth.hallId,
      label: isCorp ? `${hall.name} No.${booth.code} ${booth.name}` : `${hall.name} ${booth.code}区`,
    };

    this.inspectedItem = {
      kind: 'booth',
      data: booth,
      navTarget: baseTarget,
      saveNote: isCorp
        ? (corpFreebie ? `🎁 免费无料：${corpFreebie.summary}` : booth.ip)
        : (hall.genres[this.currentDay] || [])[0] || '',
    };

    this.el.inspBadge.textContent = isCorp
      ? `4F ${corpFreebie ? `🎁 免费无料(${corpFreebie.tierLabel}) · ` : booth.area ? `${booth.area} · ` : '企业摊 · '}${hall.name}`
      : `1F 社团区 · ${hall.name}`;
    this.el.inspBadge.style.background = isCorp
      ? (corpFreebie ? corpFreebie.tierColor : booth.area ? '#db2777' : '#d97706')
      : hall.color;

    if (isCorp) {
      this.el.inspTitle.textContent = `No.${booth.code} · ${booth.name}`;
      this.el.inspSub.textContent = `${hall.jpName}${booth.area ? ` · ${booth.area}` : ''} (4F) · 1–2日目至17:00 / 3日目至16:00`;
      const freebieHtml = corpFreebie
        ? `
          <div class="insp-freebie-box">
            <div class="insp-freebie-head">
              <span>🎁 免费无料（无需消费 · ${this._escHtml(corpFreebie.tierLabel)}）</span>
              <a class="insp-ext-link" href="${this._escHtml(CORP_FREEBIES_META.sourceUrl)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;padding:1px 6px">来源 ↗</a>
            </div>
            <ul class="insp-freebie-list">
              ${corpFreebie.items
                .map(
                  (it) => `<li><strong>${it.easy ? '🟢 ' : '🔵 '}${this._escHtml(it.item)}</strong><small>条件：${this._escHtml(it.condition)}</small></li>`
                )
                .join('')}
            </ul>
          </div>
        `
        : '';
      const corpSt = corpFreebie ? this.tracker.getCorpStatus(booth.code, this.currentDay) : null;
      const corpDaily = corpFreebie ? isDailyCorp(booth.code) : false;
      const corpPrevDays = corpFreebie ? this.tracker.getCorpOtherDaysDone(booth.code, this.currentDay) : [];
      const corpStateHtml = corpFreebie
        ? `
          <div class="insp-link-row" style="margin-bottom:6px;align-items:center">
            <button id="btn-insp-corp-done" class="${corpSt === 'done' ? 'btn-primary' : 'btn-secondary'} compact">${corpSt === 'done' ? `✅ ${this.currentDay}日目已领（取消）` : `⬜ 标记${this.currentDay}日目已领`}</button>
            <button id="btn-insp-corp-skip" class="btn-secondary compact" style="${corpSt === 'skip' ? 'background:#f59e0b;border-color:#d97706;color:#fff' : ''}">${corpSt === 'skip' ? '⏳ 暂跳中（取消）' : '⏳ 暂跳稍后'}</button>
            <span class="fb-daily-tag">${corpDaily ? '📅日替奖品' : `📅${this.currentDay}日目独立`}</span>
            ${corpPrevDays.length ? `<span class="fb-daily-tag" style="background:#eef2ff;color:#4338ca;border-color:#c7d2fe">✓${corpPrevDays.map((d) => `${d}日目`).join('/')}领过</span>` : ''}
          </div>
        `
        : '';
      this.el.inspBody.innerHTML = `
        ${corpStateHtml}
        ${freebieHtml}
        <div><strong>主要出展作品 / 关键词：</strong>${booth.ip}</div>
        ${booth.desc ? `<div><strong>官方册子参展说明：</strong>${booth.desc}</div>` : ''}
        <div style="color:var(--text-muted);font-size:11px">数据依据 C109 官方企业摊位册子${corpFreebie ? ` 及免费无料汇总（截至 ${CORP_FREEBIES_META.updatedAt}）` : '（11月20日時点 · 共127社）'}，限量发完即止。</div>
      `;
      if (corpFreebie) {
        const btnDone = document.getElementById('btn-insp-corp-done');
        const btnSkip = document.getElementById('btn-insp-corp-skip');
        if (btnDone) {
          btnDone.addEventListener('click', () => {
            const next = corpSt === 'done' ? 'todo' : 'done';
            if (next === 'done') {
              this.lastCheckedCorpPos = { x: booth.x, z: booth.z, floor: '4F', hallId: booth.hallId, label: baseTarget.label };
            }
            this.tracker.setCorpStatus(booth.code, next, this.currentDay);
          });
        }
        if (btnSkip) {
          btnSkip.addEventListener('click', () => {
            const next = corpSt === 'skip' ? 'todo' : 'skip';
            this.tracker.setCorpStatus(booth.code, next, this.currentDay);
          });
        }
      }
      this.el.inspSpacePicker.classList.add('hidden');
      this.scene3d.showTargetPin({
        x: booth.x,
        z: booth.z,
        floor: booth.floor,
        title: `${corpFreebie ? '🎁 ' : ''}No.${booth.code} ${booth.name}`,
        subtitle: corpFreebie ? `免费：${corpFreebie.summary}` : `${hall.name}${booth.area ? ` · ${booth.area}` : ''} (4F)`,
      });
    } else {
      const absent = booth.absentDays && booth.absentDays.includes(this.currentDay);
      this.el.inspTitle.textContent = `${hall.name} · 「${booth.code}」区`;
      this.el.inspSub.textContent = `${hall.jpName} · ${booth.kind === 'wall' ? '壁摊位 (大手区)' : '岛摊位'} · 编号 ${booth.minSpace}–${booth.maxSpace}`;
      const genres = (hall.genres[this.currentDay] || []).map((g) => `<span class="insp-genre-pill">${g}</span>`).join('');
      const inSegment = (c) => c.spaceNum >= booth.minSpace && c.spaceNum <= booth.maxSpace;
      const blockCirclesDay = getKnownCirclesForBlock(booth.hallId, booth.code, this.currentDay).filter(inSegment);
      const blockCirclesAny = blockCirclesDay.length > 0
        ? blockCirclesDay
        : getKnownCirclesForBlock(booth.hallId, booth.code, null).filter(inSegment);
      let blockCirclesHtml = '';
      if (blockCirclesAny.length > 0) {
        const isOtherDay = blockCirclesDay.length === 0;
        const labelDay = blockCirclesAny[0].day;
        blockCirclesHtml = `
          <div class="insp-circle-section">
            <div><strong>📚 本区已收录社团 (${isOtherDay ? `${labelDay}日目 · ` : ''}${blockCirclesAny.length}社)：</strong></div>
            <div class="insp-circle-chips">
              ${blockCirclesAny
                .map(
                  (c) =>
                    `<button class="insp-circle-chip ${c.isWall ? 'wall' : ''}" data-cid="${c.id}">${this._escHtml(c.spaceCode)} ${this._escHtml(c.displayName)}</button>`
                )
                .join('')}
            </div>
          </div>
        `;
      }
      this.el.inspBody.innerHTML = `
        ${absent ? `<div style="color:#dc2626;font-weight:700">⚠️ 注意：官方配置图显示 ${this.currentDay}日目 不设「${booth.code}」区！</div>` : ''}
        ${booth.emptySpaces ? `<div style="color:#b45309">空位提示：${booth.emptySpaces}</div>` : ''}
        <div><strong>${this.currentDay}日目 所属馆题材：</strong><br/>${genres}</div>
        ${blockCirclesHtml}
      `;
      this.el.inspBody.querySelectorAll('.insp-circle-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          const c = KNOWN_CIRCLES.find((x) => x.id === btn.dataset.cid);
          if (c) {
            this.inspectCircle(c);
            this.scene3d.focusPoint(c.x, c.z, c.floor, 44);
          }
        });
      });
      this.el.inspSpacePicker.classList.remove('hidden');
      this.el.inspSpaceNum.min = booth.minSpace;
      this.el.inspSpaceNum.max = booth.maxSpace;
      this.el.inspSpaceNum.value = presetSpace || booth.minSpace;
      this.el.inspSpaceAb.value = presetAb || 'a';

      if (presetSpace) {
        const pos = getSpacePositionInBlock(booth, presetSpace, presetAb);
        this.inspectedItem.exactTarget = {
          x: pos.x,
          z: pos.z,
          floor: booth.floor,
          hallId: booth.hallId,
          label: `${hall.name} ${booth.code}-${String(presetSpace).padStart(2, '0')}${presetAb}`,
        };
      }
    }

    this.el.inspGateControls.classList.add('hidden');
    this.el.inspActions.classList.remove('hidden');
    this.el.inspector.classList.remove('hidden');
    this._syncInspectorSaveBtn();
  }

  /** Small eye-catching mark for cards: the new book can be ordered by mail, or is sold out there. */
  _mailMarkHtml(circle, short = false) {
    const status = getMailOrder(circle)?.status;
    if (status === 'yes') return `<span class="mail-mark">🛒 ${short ? '' : '有'}通贩</span>`;
    if (status === 'sold') return '<span class="mail-mark sold">通贩售罄</span>';
    return '';
  }

  _queueWarnHtml(stop, short = false) {
    const q = stop?.queueWarn;
    if (!q) return '';
    const isHeavy = q.level === 'heavy';
    const icon = isHeavy ? '🔥' : '⏳';
    const label = short ? '注意排队' : q.short || '注意排队';
    return `<span class="queue-mark${isHeavy ? ' heavy' : ''}" title="${this._escHtml(q.detail || '')}">${icon} ${this._escHtml(label)}</span>`;
  }

  _soldOutHtml(stop, short = false) {
    const so = stop?.soldOut;
    if (!so) return '';
    const label = short ? '已售罄' : `已售罄${so.time ? ` ${so.time}` : ''}`;
    return `<span class="soldout-mark" title="${this._escHtml(so.detail || '')}">🚫 ${this._escHtml(label)}</span>`;
  }

  /** Mail-order details of a circle: every title with shop, price, state and link. */
  _mailOrderHtml(circle) {
    const mail = getMailOrder(circle);
    if (!mail) return '';
    const head = { yes: '有', sold: '已售罄', none: '没找到新刊通贩', unlisted: '未收录' }[mail.status];
    const rows = mail.items.map((it) => {
      const offers = it.offers.map((o) => {
        const text = `${this._escHtml(o.shop)}${o.price ? ` ¥${o.price.toLocaleString('en-US')}` : ''} · ${this._escHtml(o.state)}`;
        const cls = `mail-offer${o.open ? '' : o.sold ? ' sold' : ' later'}`;
        return o.url
          ? `<a class="${cls}" href="${this._escHtml(o.url)}" target="_blank" rel="noopener noreferrer">${text} ↗</a>`
          : `<span class="${cls}">${text}</span>`;
      });
      return `<div class="mail-item"><span>${this._escHtml(it.title)}</span>${offers.join('')}</div>`;
    });
    return `
      <div class="mail-box ${mail.status}">
        <strong>🛒 通贩：${head}</strong>
        ${rows.join('')}
        ${mail.note ? `<div class="mail-note">${this._escHtml(mail.note)}</div>` : ''}
        <div class="mail-note">${mail.checkedAt} 查，库存随时会变，以商店页面为准。</div>
      </div>`;
  }

  inspectCircle(circle) {
    if (!circle) return;
    if (this.currentDay !== circle.day) {
      this._applyDayUI(circle.day);
    }
    this._ensureFloorVisible(circle.floor || '1F');

    const hall = HALL_BY_ID[circle.hallId];
    this.scene3d.highlightBooth(circle.blockObj ? circle.blockObj.id : null);

    const exactTarget = {
      x: circle.x,
      z: circle.z,
      floor: circle.floor || '1F',
      hallId: circle.hallId,
      label: circle.fullCode,
    };

    this.inspectedItem = {
      kind: 'circle',
      data: circle,
      navTarget: exactTarget,
      exactTarget,
      saveNote: `${circle.displayName}${circle.desc ? ` · ${circle.desc}` : ''}`,
    };

    this.scene3d.showTargetPin({
      x: circle.x,
      z: circle.z,
      floor: circle.floor || '1F',
      title: `${circle.spaceCode} ${circle.displayName}`,
      subtitle: `${hall.name} · ${circle.day}日目 (${circle.isWall ? '壁摊' : '岛摊'})`,
    });

    this.el.inspBadge.textContent = `${circle.day}日目 · 1F ${hall.name} · ${circle.isWall ? '壁摊' : '岛摊'}`;
    this.el.inspBadge.style.background = circle.isWall ? '#e11d48' : '#059669';
    this.el.inspTitle.textContent = `${circle.spaceCode} · ${circle.displayName}`;
    this.el.inspTitle.insertAdjacentHTML('beforeend', this._mailMarkHtml(circle));
    this.el.inspSub.textContent = `${hall.jpName} · ${C109_DAYS[circle.day].date}${circle.circleName && circle.author ? ` · 作者：${circle.author}` : ''}`;

    const tagsHtml = (circle.tags || []).map((t) => `<span class="insp-genre-pill">${this._escHtml(t)}</span>`).join('');
    const links = [];
    if (circle.profileUrl) {
      links.push(`<a class="insp-ext-link" href="${this._escHtml(circle.profileUrl)}" target="_blank" rel="noopener noreferrer">👤 作者主页 ↗</a>`);
    }
    if (circle.sourceUrl) {
      links.push(`<a class="insp-ext-link" href="${this._escHtml(circle.sourceUrl)}" target="_blank" rel="noopener noreferrer">🔗 ${this._escHtml(circle.sourceLabel || '来源原帖')} ↗</a>`);
    }

    this.el.inspBody.innerHTML = `
      ${circle.circleName ? `<div><strong>社团名：</strong>${this._escHtml(circle.circleName)}</div>` : ''}
      ${circle.author ? `<div><strong>作者：</strong>${this._escHtml(circle.author)}</div>` : ''}
      ${circle.desc ? `<div><strong>新刊 / 品书信息：</strong>${this._escHtml(circle.desc)}</div>` : ''}
      ${this._mailOrderHtml(circle)}
      ${tagsHtml ? `<div>${tagsHtml}</div>` : ''}
      ${links.length > 0 ? `<div class="insp-link-row">${links.join('')}</div>` : ''}
      <div style="color:var(--text-muted);font-size:11px">数据来自公开网络检索核验（${CIRCLE_CATALOG_META.updatedAt}），当天颁布与售罄请以作者最新原帖为准。</div>
    `;

    this.el.inspSpacePicker.classList.add('hidden');
    this.el.inspGateControls.classList.add('hidden');
    this.el.inspActions.classList.remove('hidden');
    this.el.inspector.classList.remove('hidden');
    this._syncInspectorSaveBtn();
  }

  inspectLandmark(lm) {
    this.scene3d.highlightBooth(null);
    this.inspectedItem = {
      kind: 'landmark',
      data: lm,
      navTarget: {
        x: lm.x,
        z: lm.z,
        floor: lm.floor,
        nodeId: lm.nodeId,
        label: lm.name,
      },
      saveNote: lm.jpName,
    };
    const catMeta = {
      medical: { label: '救护室', color: '#dc2626' },
      cosplay: { label: 'Cosplay区', color: '#db2777' },
      dining: { label: '餐饮设施', color: '#059669' },
      parcel: { label: '快递搬出', color: '#d97706' },
      service: { label: '服务台/贩售', color: '#4f46e5' },
      facility: { label: '更衣/寄存', color: '#7c3aed' },
    }[lm.category] || { label: '重要地标', color: '#0284c7' };

    this.el.inspBadge.textContent = `${lm.floor} · ${catMeta.label}`;
    this.el.inspBadge.style.background = catMeta.color;
    this.el.inspTitle.textContent = lm.name;
    this.el.inspSub.textContent = lm.jpName;
    this.el.inspBody.innerHTML = `<p>${lm.desc}</p>`;
    this.el.inspSpacePicker.classList.add('hidden');
    this.el.inspGateControls.classList.add('hidden');
    this.el.inspActions.classList.remove('hidden');
    this.el.inspector.classList.remove('hidden');
    this._syncInspectorSaveBtn();
  }

  // ==================== COMIKET ACCESS GATES & TRAFFIC CONTROL ====================

  _loadTrafficState() {
    try {
      const parsed = JSON.parse(localStorage.getItem(TRAFFIC_STORAGE_KEY) || 'null');
      // Restore only what the user set by hand today; otherwise follow the clock
      if (parsed && parsed.manualDate === this.venueDateKey && TRAFFIC_PHASES[parsed.phase]) {
        const overrides = parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {};
        return { phase: parsed.phase, overrides, manual: true };
      }
    } catch { /* ignore */ }
    return { phase: this._autoTrafficPhase(), overrides: {}, manual: false };
  }

  _saveTrafficState() {
    try {
      localStorage.setItem(
        TRAFFIC_STORAGE_KEY,
        JSON.stringify({
          phase: this.trafficPhase,
          overrides: this.gateOverrides,
          manualDate: this.trafficManual ? this.venueDateKey : null,
        })
      );
    } catch { /* ignore */ }
  }

  _formatGateStatusText(gate, status) {
    if (status === 'closed') return gate.locked ? '⛔ 改修封锁' : '⛔ 封死禁行';
    if (status === 'forward') return `➡️ ${gate.forwardLabel}`;
    if (status === 'backward') return `⬅️ ${gate.backwardLabel}`;
    return '🟢 双向通行';
  }

  _setTrafficPhase(phaseId) {
    if (!TRAFFIC_PHASES[phaseId]) return;
    this.trafficPhase = phaseId;
    this.gateOverrides = {};
    this._applyGateStatesAndReroute();
  }

  _setGateOverride(gateId, nextStatus) {
    const gate = ACCESS_GATE_BY_ID[gateId];
    if (!gate || gate.locked) return;
    const phaseDefault = (TRAFFIC_PHASES[this.trafficPhase]?.states || {})[gateId] || 'open';
    if (nextStatus === phaseDefault) {
      delete this.gateOverrides[gateId];
    } else {
      this.gateOverrides[gateId] = nextStatus;
    }
    this._applyGateStatesAndReroute();
  }

  _applyGateStatesAndReroute() {
    this.gateStates = buildGateStateMap(this.trafficPhase, this.gateOverrides);
    // Picking the phase that matches the clock (with no gate overrides) hands control back to auto mode
    this.trafficManual =
      Object.keys(this.gateOverrides).length > 0 || this.trafficPhase !== this._autoTrafficPhase();
    this._saveTrafficState();
    this.scene3d.updateAccessGates(this.gateStates, this.showAllGates);
    this._refreshTrafficUI();
    if (!this.el.gateListPanel.classList.contains('hidden')) {
      this._renderGateList();
    }
    if (this.inspectedItem && this.inspectedItem.kind === 'gate') {
      this.inspectGate(this.inspectedItem.data);
    }
    if (this.activeTarget) {
      this.navigateToTarget(this.activeTarget, false, { preserveCustomFlag: true, keepInspector: true });
    } else if (!this.hasCustomDestination && !this.routeManuallyCleared) {
      this._syncDefaultCopilotRoute({ focusView: false, keepInspector: true });
    }
    this._syncDayPlan3D();
  }

  _refreshTrafficUI() {
    const phase = TRAFFIC_PHASES[this.trafficPhase] || TRAFFIC_PHASES.peak;
    const overrideCount = Object.keys(this.gateOverrides).length;
    const restrictedCount = ACCESS_GATES.filter((g) => (this.gateStates[g.id] || 'open') !== 'open').length;

    this.el.trafficPhasePills.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b.dataset.phase === this.trafficPhase);
    });

    this.el.trafficBadge.className = `status-pill ${
      restrictedCount <= 1 ? 'live' : overrideCount > 0 ? 'sim' : 'warn'
    }`;
    this.el.trafficBadge.textContent =
      overrideCount > 0
        ? `自定义 · ${restrictedCount}处受限`
        : `${phase.name} · ${restrictedCount}处受限`;

    this.el.trafficDesc.textContent = phase.desc;
    this.el.btnResetGates.classList.toggle('hidden', overrideCount === 0);
  }

  _renderGateList() {
    const container = this.el.gateListItems;
    container.innerHTML = '';

    const groups = new Map();
    for (const g of ACCESS_GATES) {
      if (!groups.has(g.area)) groups.set(g.area, []);
      groups.get(g.area).push(g);
    }

    for (const [area, gates] of groups.entries()) {
      const grpEl = document.createElement('div');
      const head = document.createElement('div');
      head.className = 'gate-group-head';
      head.textContent = area;
      grpEl.appendChild(head);

      for (const g of gates) {
        const st = this.gateStates[g.id] || 'open';
        const row = document.createElement('div');
        row.className = 'gate-row';

        const top = document.createElement('div');
        top.className = 'gate-row-top';
        const nameEl = document.createElement('span');
        nameEl.className = 'gate-row-name';
        nameEl.textContent = `${g.name} (${g.floor})`;
        nameEl.title = '点击定位到 3D 地图该出入口';
        nameEl.addEventListener('click', () => {
          this._ensureFloorVisible(g.floor);
          this.inspectGate(g);
          this.scene3d.focusPoint(g.x, g.z, g.floor, 55);
          this.el.sidebar.classList.remove('open');
        });
        const badge = document.createElement('span');
        badge.className = `gate-row-status ${st}`;
        badge.textContent =
          st === 'closed' ? (g.locked ? '改修封锁' : '封死') :
          st === 'forward' ? (g.shortForward || '正向') :
          st === 'backward' ? (g.shortBackward || '反向') : '双向';
        top.appendChild(nameEl);
        top.appendChild(badge);
        row.appendChild(top);

        const seg = document.createElement('div');
        seg.className = 'gate-seg-btns';
        const opts = [
          { st: 'open', lbl: '双向' },
          { st: 'forward', lbl: g.shortForward || '正向' },
          { st: 'backward', lbl: g.shortBackward || '反向' },
          { st: 'closed', lbl: '封死' },
        ];
        for (const o of opts) {
          const btn = document.createElement('button');
          btn.dataset.st = o.st;
          btn.textContent = o.lbl;
          btn.classList.toggle('active', st === o.st);
          if (g.locked) btn.disabled = true;
          btn.addEventListener('click', () => this._setGateOverride(g.id, o.st));
          seg.appendChild(btn);
        }
        row.appendChild(seg);
        grpEl.appendChild(row);
      }

      container.appendChild(grpEl);
    }
  }

  inspectGate(gate) {
    this.scene3d.highlightBooth(null);
    const st = this.gateStates[gate.id] || 'open';
    this.inspectedItem = { kind: 'gate', data: gate };

    const badgeColors = {
      open: '#10b981',
      forward: '#0284c7',
      backward: '#d97706',
      closed: '#dc2626',
    };
    this.el.inspBadge.textContent = `${gate.floor} · 通行管制闸门`;
    this.el.inspBadge.style.background = badgeColors[st] || '#dc2626';
    this.el.inspTitle.textContent = `🚧 ${gate.name}`;
    this.el.inspSub.textContent = `${gate.jp} · 当前：${this._formatGateStatusText(gate, st)}`;
    this.el.inspBody.innerHTML = `<p style="color:var(--text-muted)">${gate.note}</p>`;

    this.el.inspSpacePicker.classList.add('hidden');
    this.el.inspActions.classList.add('hidden');
    this.el.inspGateControls.innerHTML = '';

    if (gate.locked) {
      this.el.inspGateControls.innerHTML =
        `<div style="grid-column:1/-1;font-size:11.5px;font-weight:700;color:#dc2626;padding:6px 8px;background:rgba(220,38,38,0.1);border-radius:8px;">🔒 东4–6馆改修施工期间物理封死，无法手动解锁</div>`;
    } else {
      const choices = [
        { st: 'open', lbl: '🟢 双向通行' },
        { st: 'forward', lbl: `🔵 ${gate.forwardLabel}` },
        { st: 'backward', lbl: `🟠 ${gate.backwardLabel}` },
        { st: 'closed', lbl: '🔴 封死禁行' },
      ];
      for (const ch of choices) {
        const btn = document.createElement('button');
        btn.className = 'insp-gate-btn';
        btn.dataset.st = ch.st;
        btn.textContent = ch.lbl;
        btn.classList.toggle('active', st === ch.st);
        btn.addEventListener('click', () => this._setGateOverride(gate.id, ch.st));
        this.el.inspGateControls.appendChild(btn);
      }
    }

    this.el.inspGateControls.classList.remove('hidden');
    this.el.inspector.classList.remove('hidden');
  }

  // ==================== GPS & INDOOR POSITIONING ====================

  _toggleGPS() {
    if (this.gpsWatchId !== null) {
      this._stopGPS();
      this._flashGpsStatus('idle', '已关闭实时 GPS，仍可使用预设点或点击地图设定起点。');
      return;
    }

    if (!navigator.geolocation) {
      this._flashGpsStatus('warn', '当前浏览器不支持 Geolocation API，请使用「点地图定位」或预设起点。');
      return;
    }

    this._flashGpsStatus('sim', '正在获取 GPS 卫星/基站定位...');
    this.el.btnGps.textContent = '⏹ 停止 GPS 定位';

    // Also attach gimbal-lock-free 3D compass heading for bird's-eye GPS view cone
    if (window.DeviceOrientationEvent) {
      let gotAbs = false;
      this._gpsOrientHandler = (e) => {
        if (this.pdr.active) return; // PDR engine already drives heading when active
        if (e.type === 'deviceorientationabsolute' && typeof e.alpha === 'number') gotAbs = true;
        else if (e.type === 'deviceorientation' && gotAbs && typeof e.webkitCompassHeading !== 'number') return;
        const { headingDeg } = computeCompassAndPitchFromEvent(e);
        if (headingDeg !== null) {
          this._passiveHeadingDeg = headingDeg;
          const rad = ((headingDeg - 56.5) * Math.PI) / 180;
          this.scene3d.setUserHeading(rad);
        }
      };
      if ('ondeviceorientationabsolute' in window) {
        window.addEventListener('deviceorientationabsolute', this._gpsOrientHandler, true);
      }
      window.addEventListener('deviceorientation', this._gpsOrientHandler, true);
    }

    this._gpsWeak = null;
    this._gpsLastFixText = '';
    this._beginGpsWatch();
    this._gpsWatchdog = setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - this._gpsAliveAt > GPS_SILENCE_MS) this._beginGpsWatch();
    }, 10000);
  }

  _stopGPS() {
    this._gpsWatchToken = null;
    if (this.gpsWatchId !== null) navigator.geolocation.clearWatch(this.gpsWatchId);
    this.gpsWatchId = null;
    clearInterval(this._gpsWatchdog);
    if (this._gpsOrientHandler) {
      window.removeEventListener('deviceorientationabsolute', this._gpsOrientHandler, true);
      window.removeEventListener('deviceorientation', this._gpsOrientHandler, true);
      this._gpsOrientHandler = null;
    }
    this.el.btnGps.textContent = '🛰️ 开启实时 GPS';
  }

  /** (Re)start the position watch: some phones silently stop delivering after a timeout, a screen lock or an app switch */
  _beginGpsWatch() {
    if (this.gpsWatchId !== null) navigator.geolocation.clearWatch(this.gpsWatchId);
    const token = {};
    this._gpsWatchToken = token;
    this._gpsAliveAt = Date.now();
    this.gpsWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (token === this._gpsWatchToken) this._onGpsFix(pos);
      },
      (err) => {
        if (token === this._gpsWatchToken) this._onGpsError(err);
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );
  }

  _onGpsFix(pos) {
    this._gpsAliveAt = Date.now();
    const { latitude, longitude, accuracy } = pos.coords;
    const pt = latLonToScene(latitude, longitude);
    const distFromVenue = Math.hypot(pt.x - 200, pt.z - 50);

    if (distFromVenue > 1500) {
      this._gpsWeak = null;
      this._flashGpsStatus(
        'warn',
        `已获取GPS (${latitude.toFixed(4)}, ${longitude.toFixed(4)})，当前距离东京Big Sight约 ${(distFromVenue / 1000).toFixed(1)} km。到达会场后将自动实时追踪！现在可先用「点地图定位」或预设点测试导航。`
      );
      return;
    }

    // The user placed themselves (or walked with the step counter) while the signal was lost:
    // a rough indoor fix must not throw that away, a precise one may take over again
    const weak = this._gpsWeak;
    const movedByHand = weak && Math.hypot(this.userPos.x - weak.x, this.userPos.z - weak.z) > 0.5;
    if (movedByHand && !(accuracy <= GPS_TAKEOVER_ACCURACY_M)) {
      if (!weak.roughNoticeShown && !this.pdr.active) {
        weak.roughNoticeShown = true;
        this._flashGpsStatus(
          'sim',
          `GPS 目前只有粗略定位 (±${Math.round(accuracy)}m)，先保留你手动设定的位置；信号变准后会自动恢复实时追踪。`
        );
      }
      return;
    }
    this._gpsWeak = null;
    this._gpsLastFixText = getVenueClock().timeText;

    const inferredFloor = this._inferFloorAtPosition(pt.x, pt.z, this.userPos.floor);
    const hall = detectHallAtPosition(pt.x, pt.z, inferredFloor);
    this.userPos = {
      x: pt.x,
      z: pt.z,
      floor: inferredFloor,
      hallId: hall?.id || null,
      label: hall ? `GPS · ${hall.name}内` : `GPS实时位置 (${inferredFloor})`,
      source: 'gps',
      accuracy: accuracy || 10,
    };
    this._syncUserFloorUI(inferredFloor);
    this.el.navStartInput.value = this.userPos.label;
    this.el.navStartSelect.value = '__CURRENT__';
    this.scene3d.setUserPosition({ ...this.userPos, visible: true });
    this._flashGpsStatus(
      'live',
      `实时GPS追踪中 · 精度 ±${Math.round(accuracy || 10)}m · ${hall ? `位于 ${hall.name} (${inferredFloor})` : `东京Big Sight (${inferredFloor})`}`
    );
    if (this.activeTarget) {
      this.navigateToTarget(this.activeTarget, false, { preserveCustomFlag: true, keepInspector: true });
    } else if (!this.hasCustomDestination && !this.routeManuallyCleared) {
      this._syncDefaultCopilotRoute({ focusView: false, keepInspector: true });
    }
  }

  _onGpsError(err) {
    // 1 = PERMISSION_DENIED: the only error that waiting cannot fix
    if (err.code === 1) {
      this._stopGPS();
      this._flashGpsStatus(
        'warn',
        `无法使用 GPS：定位权限未开启 (${err.message})。请在手机设置和浏览器的网站设置里允许「位置」后再点一次（需 HTTPS 或 localhost 访问）；现在可点击地图或选择预设地标作为起点。`
      );
      return;
    }
    // Timeout / position unavailable is normal inside the halls: keep the watch running, say so once
    if (this._gpsWeak) return;
    this._gpsWeak = { x: this.userPos.x, z: this.userPos.z, roughNoticeShown: false };
    if (this.pdr.active) return; // the step counter keeps the position (and this status line) up to date
    this._flashGpsStatus(
      'warn',
      `GPS 信号弱，仍在持续搜索，恢复后自动继续。${this._gpsLastFixText ? `地图上是 ${this._gpsLastFixText} 的位置；` : ''}你也可以先点击地图或选择预设地标设定位置。`
    );
    if (Date.now() - (this._gpsWeakToastAt || 0) > 120000) {
      this._gpsWeakToastAt = Date.now();
      this._showMapToast('📡 GPS 信号弱，仍在搜索 · 可点地图手动定位', 4000);
    }
  }

  _flashGpsStatus(kind, msg) {
    const labels = { idle: '待命', live: 'GPS 实时', sim: '定位中', warn: '模拟模式' };
    this.el.gpsBadge.className = `status-pill ${kind}`;
    this.el.gpsBadge.textContent = labels[kind] || '待命';
    this.el.gpsStatusText.textContent = msg;
  }

  _renderNavSuggestions(rawQuery, container, onPick) {
    const q = (rawQuery || '').trim();
    if (!q) {
      container.classList.add('hidden');
      return;
    }
    const qLower = q.toLowerCase();
    const items = [];

    const addedNavBlockIds = new Set();
    const addedNavCircleIds = new Set();
    const checked = this._checkBoothInput(q);
    const badBooth = checked?.unfinished ? null : checked;
    if (badBooth) {
      items.push({ title: `⚠️ ${badBooth.title}`, sub: badBooth.detail, tag: '编号有误', color: '#c2410c', resolved: null });
      if (badBooth.alt) {
        items.push({
          title: `🎯 是不是要找：${badBooth.alt.label}`,
          sub: badBooth.alt.subtitle,
          tag: badBooth.alt.floor,
          color: '#2563eb',
          resolved: badBooth.alt,
        });
      }
    }
    const circleParsed = this._parseCircleQuery(q);
    if (circleParsed && circleParsed.kind === 'space') {
      addedNavBlockIds.add(circleParsed.booth.id);
      const exactKnown = getKnownCirclesAtSpace(circleParsed.hallId, circleParsed.booth.code, circleParsed.spaceNum, circleParsed.ab, null);
      for (const kc of exactKnown) {
        addedNavCircleIds.add(kc.id);
        items.push({
          title: `⭐ ${kc.fullCode} · ${this._escHtml(kc.displayName)}`,
          sub: `${kc.day}日目 · ${this._escHtml(kc.desc || kc.author || '已收录社团')}`,
          tag: `${kc.day}日`,
          color: kc.isWall ? '#e11d48' : '#059669',
          resolved: {
            kind: 'circle',
            circle: kc,
            booth: kc.blockObj,
            x: kc.x,
            z: kc.z,
            floor: kc.floor,
            hallId: kc.hallId,
            label: kc.fullCode,
            subtitle: `${kc.day}日目 · ${kc.displayName}`,
          },
        });
      }
      items.push({
        title: `🎯 ${circleParsed.label}`,
        sub: circleParsed.subtitle,
        tag: circleParsed.floor,
        color: '#2563eb',
        resolved: circleParsed,
      });
    } else if (circleParsed && circleParsed.candidates) {
      for (const b of circleParsed.candidates) {
        addedNavBlockIds.add(b.id);
        const h = HALL_BY_ID[b.hallId];
        items.push({
          title: `${h.name} · ${b.code}区 (${b.minSpace}–${b.maxSpace})`,
          sub: `${h.jpName} · 1F ${b.kind === 'wall' ? '壁摊位' : '岛摊位'}`,
          tag: '1F',
          color: h.color,
          resolved: { kind: 'booth', booth: b, x: b.x, z: b.z, floor: b.floor, hallId: b.hallId, label: `${h.name} ${b.code}区`, subtitle: `${h.jpName} · 1F` },
        });
      }
    } else {
      const exact = this.resolveQueryToTarget(q);
      if (exact && exact.kind === 'coords') {
        items.push({
          title: `🎯 ${exact.label}`,
          sub: exact.subtitle,
          tag: exact.floor,
          color: '#2563eb',
          resolved: exact,
        });
      }
    }

    for (const kc of searchKnownCircles(q, this.currentDay)) {
      if (addedNavCircleIds.has(kc.id)) continue;
      addedNavCircleIds.add(kc.id);
      items.push({
        title: `${kc.fullCode} · ${this._escHtml(kc.displayName)}`,
        sub: `${kc.day}日目 · ${this._escHtml(kc.desc || kc.author || '')}`,
        tag: `${kc.day}日`,
        color: kc.isWall ? '#e11d48' : '#059669',
        resolved: {
          kind: 'circle',
          circle: kc,
          booth: kc.blockObj,
          x: kc.x,
          z: kc.z,
          floor: kc.floor,
          hallId: kc.hallId,
          label: kc.fullCode,
          subtitle: `${kc.day}日目 · ${kc.displayName}`,
        },
      });
    }

    for (const c of CORPORATE_BOOTHS) {
      const fb = getCorpFreebieByCode(c.code);
      if (
        c.code.includes(q) ||
        c.name.toLowerCase().includes(qLower) ||
        c.ip.toLowerCase().includes(qLower) ||
        (c.desc && c.desc.toLowerCase().includes(qLower)) ||
        (c.area && c.area.toLowerCase().includes(qLower)) ||
        (fb && fb._searchBlob.includes(qLower))
      ) {
        const h = HALL_BY_ID[c.hallId];
        items.push({
          title: `${fb ? '🎁 ' : ''}No.${c.code} ${c.name}`,
          sub: `${h.name}${c.area ? ` · ${c.area}` : ''} (4F)${fb ? ` · 免费：${fb.summary}` : ` · ${c.ip}`}`,
          tag: fb ? '🎁4F' : '4F',
          color: fb ? fb.tierColor : c.area ? '#db2777' : '#d97706',
          resolved: {
            kind: 'booth',
            booth: { ...c, boothType: 'corporate' },
            x: c.x,
            z: c.z,
            floor: c.floor,
            hallId: c.hallId,
            label: `${h.name} No.${c.code} ${c.name}`,
            subtitle: fb ? `🎁 ${fb.summary}` : c.ip,
          },
        });
      }
    }

    // Halls searched by name go first, or their own booths push them past the 7-row cap
    const namedHall = this._matchHallByName(q);
    let hallNameHits = 0;
    for (const h of HALLS) {
      if (h.status !== 'active') continue;
      if (
        h === namedHall ||
        h.name.toLowerCase().includes(qLower) ||
        h.jpName.toLowerCase().includes(qLower) ||
        h.blockRange.toLowerCase().includes(qLower)
      ) {
        const isNameHit =
          h === namedHall || h.name.toLowerCase().startsWith(qLower) || h.jpName.toLowerCase().startsWith(qLower);
        items.splice(isNameHit ? hallNameHits++ : items.length, 0, {
          title: `${h.name} (${h.jpName})`,
          sub: `${h.floor} · ${h.blockRange}`,
          tag: h.floor,
          color: h.color,
          resolved: {
            kind: 'hall',
            hall: h,
            x: h.x,
            z: h.z,
            floor: h.floor,
            hallId: h.id,
            nodeId: h.entryNode,
            label: `${h.name} (${h.floor})`,
            subtitle: `${h.jpName} · ${h.floor}`,
          },
        });
      }
    }

    for (const lm of LANDMARKS) {
      if (
        lm.name.toLowerCase().includes(qLower) ||
        lm.jpName.toLowerCase().includes(qLower) ||
        lm.desc.toLowerCase().includes(qLower)
      ) {
        items.push({
          title: lm.name,
          sub: lm.jpName,
          tag: lm.floor,
          color: lm.category === 'medical' ? '#dc2626' : lm.category === 'cosplay' ? '#db2777' : '#0284c7',
          resolved: { kind: 'landmark', landmark: lm, x: lm.x, z: lm.z, floor: lm.floor, nodeId: lm.nodeId, label: lm.name, subtitle: lm.jpName },
        });
      }
    }

    for (const b of CIRCLE_BLOCKS) {
      if (addedNavBlockIds.has(b.id)) continue;
      const h = HALL_BY_ID[b.hallId];
      if (b.code === q || `${h.name}${b.code}`.includes(q) || `${h.jpName}${b.code}`.includes(q)) {
        items.push({
          title: `${h.name} · ${b.code}区 (${b.minSpace}–${b.maxSpace})`,
          sub: `${h.jpName} · 1F ${b.kind === 'wall' ? '壁摊位' : '岛摊位'}`,
          tag: '1F',
          color: h.color,
          resolved: { kind: 'booth', booth: b, x: b.x, z: b.z, floor: b.floor, hallId: b.hallId, label: `${h.name} ${b.code}区`, subtitle: `${h.jpName} · 1F` },
        });
      }
    }

    container.innerHTML = '';
    if (items.length === 0) {
      container.classList.add('hidden');
      return;
    }
    for (const it of items.slice(0, 7)) {
      const row = document.createElement('div');
      row.className = 'search-item';
      row.innerHTML = `
        <div><strong>${it.title}</strong><small>${it.sub}</small></div>
        <span class="search-tag" style="background:${it.color}">${it.tag}</span>
      `;
      if (it.resolved) row.addEventListener('click', () => onPick(it.resolved));
      else row.style.cursor = 'default';
      container.appendChild(row);
    }
    container.classList.remove('hidden');
  }

  _startPickLocationMode() {
    this.scene3d.setPickLocationMode(true);
    this.el.pickFloorLbl.textContent = this.userPos.floor;
    document.querySelectorAll('.pick-fl-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.pfloor === this.userPos.floor);
    });
    this.el.pickBanner.classList.remove('hidden');
    this.el.sidebar.classList.remove('open');
  }

  _stopPickLocationMode() {
    this.scene3d.setPickLocationMode(false);
    this.el.pickBanner.classList.add('hidden');
  }

  _handleManualMapPick({ x, z, floor, booth = null, circle = null, landmark = null, hallId = null, inferredFromGround = false }) {
    this._stopPickLocationMode();
    let label = '';
    let resolvedHallId = hallId;
    let resolvedNodeId = null;
    let resolvedFloor = floor;

    if (circle) {
      resolvedHallId = circle.hallId;
      resolvedFloor = circle.floor || '1F';
      label = `${circle.fullCode} (${circle.displayName})`;
    } else if (booth) {
      const h = HALL_BY_ID[booth.hallId];
      resolvedHallId = booth.hallId;
      resolvedFloor = booth.floor || h?.floor || '1F';
      if (booth.boothType === 'corporate') {
        label = `${h.name} No.${booth.code} ${booth.name}`;
      } else {
        const inferred = inferSpaceAtPointInBlock(booth, x, z);
        if (inferred) {
          label = `${h.name} ${booth.code}-${String(inferred.spaceNum).padStart(2, '0')}${inferred.ab}`;
        } else {
          label = `${h.name} ${booth.code}区`;
        }
      }
    } else if (landmark) {
      label = landmark.name;
      resolvedFloor = landmark.floor || '2F';
      resolvedNodeId = landmark.nodeId;
    } else {
      if (inferredFromGround) {
        resolvedFloor = this._inferFloorAtPosition(x, z, floor);
      }
      const hall = hallId ? HALL_BY_ID[hallId] : detectHallAtPosition(x, z, resolvedFloor);
      if (hall) {
        resolvedHallId = hall.id;
        resolvedFloor = hall.floor;
      } else {
        resolvedHallId = null;
      }
      const geo = sceneToLatLon(x, z);
      label = hall
        ? `${hall.name} 精准选点 (${resolvedFloor})`
        : `地图选点 (${geo.lat.toFixed(5)}, ${geo.lon.toFixed(5)})`;
    }

    this._setUserPoint(x, z, resolvedFloor, label, resolvedNodeId, 'manual', resolvedHallId);
    if (this.activeTarget) {
      this.navigateToTarget(this.activeTarget, true, { preserveCustomFlag: true });
    } else if (!this.hasCustomDestination && !this.routeManuallyCleared) {
      this._syncDefaultCopilotRoute({ focusView: true });
    } else {
      this._syncFloorViewForUserPos(this.userPos.floor);
    }
    this._showMapToast(`📍 当前位置已设为：${label} (${this.userPos.floor})`);
  }

  _inferFloorAtPosition(x, z, preferredFloor = null) {
    // 1. Check active halls containing (x, z)
    const containing = HALLS.filter(
      (h) => h.status === 'active' && Math.abs(x - h.x) <= h.w / 2 && Math.abs(z - h.z) <= h.d / 2
    );
    if (containing.length === 1) {
      // Unambiguous single-floor hall (e.g. East 1/2/3/7/8 are strictly 1F!)
      return containing[0].floor;
    }
    if (containing.length > 1) {
      // Stacked West (1/2 on 1F + 3/4 on 4F) or South (1/2 on 1F + 3/4 on 4F)
      const prefMatch = containing.find((h) => h.floor === preferredFloor);
      return prefMatch ? prefMatch.floor : containing[0].floor;
    }
    // 2. Unambiguous 2F public plazas, Conference Tower, North Concourse, East Galleria & South 2F skybridge
    if (
      (x >= -80 && x <= 575 && z >= -95 && z <= 18) ||
      (x >= -108 && x <= -52 && z >= 145 && z <= 265)
    ) {
      return '2F';
    }
    // 3. Unambiguous 1F Rinkai station / eplus AM tent / West-East crosswalk road level
    if (z < -105 || (x >= 115 && x <= 235 && z >= 18 && z <= 125)) {
      return '1F';
    }
    return preferredFloor || this.userPos?.floor || '2F';
  }

  _syncUserFloorUI(floor) {
    if (!floor) return;
    if (this.el.userFloorPills) {
      this.el.userFloorPills.querySelectorAll('button').forEach((b) => {
        b.classList.toggle('active', b.dataset.ufloor === floor);
      });
    }
    document.querySelectorAll('.pick-fl-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.pfloor === floor);
    });
    if (this.el.pickFloorLbl) {
      this.el.pickFloorLbl.textContent = floor;
    }
    this._syncFPVFloorPills(floor);
  }

  _syncFloorViewForUserPos(floor) {
    if (!floor) return;
    // Keep ALL floors visible if a multi-floor navigation route is active; otherwise snap 3D view directly to user's floor!
    if (this.activeRoute && this.activeRoute.floorChanges > 0) {
      this._setFloorView('ALL');
    } else {
      this._setFloorView(floor);
    }
  }

  _setUserFloor(floor) {
    if (!floor || !FLOOR_Y.hasOwnProperty(floor)) return;
    const hall = detectHallAtPosition(this.userPos.x, this.userPos.z, floor);
    this.userPos.floor = floor;
    this.userPos.hallId = hall?.id || null;
    this._syncUserFloorUI(floor);
    this._setFloorView(floor);
    this.scene3d.setUserPosition({ ...this.userPos, visible: !this.fpvState.active });
    if (this.activeTarget) {
      this.navigateToTarget(this.activeTarget, false, { preserveCustomFlag: true, keepInspector: true });
    } else if (!this.hasCustomDestination && !this.routeManuallyCleared) {
      this._syncDefaultCopilotRoute({ focusView: false, keepInspector: true });
    }
    this._showMapToast(`↕️ 当前楼层已切换为 ${floor}${hall ? ` · ${hall.name}` : ''}`);
    this._saveUiState();
  }

  _setUserPoint(x, z, floor, label, nodeId = null, source = 'manual', hallId = null) {
    this._stopWalkSimulation();
    const resolvedFloor =
      floor ||
      (hallId && HALL_BY_ID[hallId]?.floor) ||
      this._inferFloorAtPosition(x, z, this.userPos?.floor);
    this.userPos = { x, z, floor: resolvedFloor, label, nodeId, source, hallId, accuracy: 5 };
    this.pdr.resetDrift();
    this._refreshPDRStatsUI();
    this._syncUserFloorUI(resolvedFloor);
    this.el.navStartInput.value = label;
    if (source === 'manual') this.el.navStartSelect.value = '__CURRENT__';
    this.scene3d.setUserPosition({ x, z, floor: resolvedFloor, label, accuracy: 5, visible: !this.fpvState.active });
    const geo = sceneToLatLon(x, z);
    this._flashGpsStatus(
      'sim',
      `起点已精准锁定：${label} (${resolvedFloor} · ${geo.lat.toFixed(5)}, ${geo.lon.toFixed(5)})`
    );
    this._saveUiState();
  }

  /** @param action optional button { label, run } */
  _showMapToast(msg, ms = 2200, action = null) {
    if (this.fpvState?.active && !action) {
      this._showFPVToast(msg, ms); // the map toast would sit behind the first-person panels
      return;
    }
    const el = this.el.mapToast;
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle('has-action', !!action);
    if (action) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'map-toast-btn';
      btn.textContent = action.label;
      btn.addEventListener('click', () => {
        el.classList.add('hidden');
        action.run();
      });
      el.appendChild(btn);
    }
    el.classList.remove('hidden');
    if (this._mapToastTimer) clearTimeout(this._mapToastTimer);
    this._mapToastTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, ms);
  }

  async _startPassiveCompass(fromUserGesture = false) {
    if (typeof window === 'undefined' || !window.DeviceOrientationEvent) return;
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      if (!fromUserGesture) return; // iOS 13+: wait for direct click gesture (e.g. "我在这")
      try {
        const perm = await DeviceOrientationEvent.requestPermission();
        if (perm !== 'granted') return;
      } catch {
        return;
      }
    }
    if (this._passiveCompassActive) return;
    this._passiveCompassActive = true;
    let gotAbs = false;
    this._passiveOrientHandler = (e) => {
      if (this.pdr.active) return; // PDR engine drives smoothed heading when active
      if (e.type === 'deviceorientationabsolute' && typeof e.alpha === 'number') gotAbs = true;
      else if (e.type === 'deviceorientation' && gotAbs && typeof e.webkitCompassHeading !== 'number') return;
      const { headingDeg } = computeCompassAndPitchFromEvent(e);
      if (headingDeg === null) return;
      const r = (headingDeg * Math.PI) / 180;
      if (this._passiveHeadingDeg === null) {
        this._passiveSin = Math.sin(r);
        this._passiveCos = Math.cos(r);
      } else {
        const alpha = 0.28;
        this._passiveSin = this._passiveSin * (1 - alpha) + Math.sin(r) * alpha;
        this._passiveCos = this._passiveCos * (1 - alpha) + Math.cos(r) * alpha;
      }
      const smoothDeg = ((Math.atan2(this._passiveSin, this._passiveCos) * 180) / Math.PI + 360) % 360;
      this._passiveHeadingDeg = smoothDeg;
      const sceneRad = ((smoothDeg - 56.5) * Math.PI) / 180;
      if (this.scene3d) this.scene3d.setUserHeading(sceneRad);
    };
    if ('ondeviceorientationabsolute' in window) {
      window.addEventListener('deviceorientationabsolute', this._passiveOrientHandler, true);
    }
    window.addEventListener('deviceorientation', this._passiveOrientHandler, true);
  }

  _focusCurrentLocation() {
    if (!this.userPos) return;
    // On iOS 13+, tapping "我在这" also unlocks live compass heading inside a direct click gesture!
    this._startPassiveCompass(true);
    const u = this.userPos;
    const fl = u.floor || this._inferFloorAtPosition(u.x, u.z, '2F');
    this.el.sidebar.classList.remove('open');
    this._syncUserFloorUI(fl);
    this._syncFloorViewForUserPos(fl);
    this.scene3d.setUserPosition({ ...u, floor: fl, visible: true });
    this.scene3d.focusPoint(u.x, u.z, fl, 58);
    const liveDeg = this.pdr.active ? this.pdr.getEffectiveHeadingDeg() : this._passiveHeadingDeg;
    const dirTxt = liveDeg !== null && Number.isFinite(liveDeg)
      ? ` · 朝向 ${Math.round(liveDeg)}° ${this._degToCardinal(liveDeg)}`
      : '';
    this._showMapToast(`📍 当前位置：${u.label || '已定位'} (${fl}${dirTxt})`);
  }

  _resetDefaultView() {
    this.el.sidebar.classList.remove('open');
    if (this.scene3d.exploded) {
      this.scene3d.setExploded(false);
      const btnExplode = document.getElementById('btn-explode');
      if (btnExplode) btnExplode.classList.remove('active');
    }
    this.scene3d.setFloorFilter('ALL');
    document.querySelectorAll('.fl-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.floor === 'ALL');
    });
    if (this._showOverview()) this._showMapToast('🏠 已恢复默认视角：起点 → 目的地');
    else this._showMapToast('🏠 已恢复默认全景视角');
  }

  _isPhoneLayout() {
    return window.innerWidth <= 920;
  }

  /** Default view. The whole venue does not fit an upright phone, so there it frames the current route instead. */
  _showOverview(animate = true) {
    if (this._isPhoneLayout() && window.innerHeight > window.innerWidth && this._frameRoute(animate)) return true;
    this.scene3d.resetOverview(animate);
    return false;
  }

  /** Bring start, route and destination into the part of the screen that no panel covers */
  _frameRoute(animate = true) {
    const route = this.activeRoute;
    if (!route || !this.activeTarget) return false;
    const { userPos: from, activeTarget: to } = this;
    this.scene3d.fitPoints(
      [
        { x: from.x, z: from.z, floor: from.floor, tag: true },
        ...route.points.map((p) => ({ x: p.x, z: p.z, floor: p.floor })),
        { x: to.x, z: to.z, floor: to.floor, tag: true },
      ],
      this._mapInsets(),
      { animate }
    );
    return true;
  }

  /** How much of the map each edge's panels cover, in px */
  _mapInsets() {
    const top = document.querySelector('.top-bar').getBoundingClientRect().bottom;
    const hud = document.querySelector('.right-hud').getBoundingClientRect();
    const card = [this.el.inspector, this.el.routeCopilotBar].find((e) => e && !e.classList.contains('hidden'));
    if (card) this._lastCardTop = window.innerHeight - card.getBoundingClientRect().top;
    return {
      top: top + 14,
      right: window.innerWidth - hud.left + 10,
      bottom: (this._lastCardTop || 190) + 16,
      left: 14,
    };
  }

  // ==================== ONE-THUMB "WHERE AM I?" QUICK LOCATOR MODAL ====================

  openQuickLocator() {
    this.el.locatorModal.classList.remove('hidden');
    if (this.el.locDirectInput) {
      this.el.locDirectInput.value = '';
    }
    if (this.el.locDirectSuggest) {
      this.el.locDirectSuggest.classList.add('hidden');
    }
    this._selectLocatorCategory(this.locatorState.cat || 'kana_katakana');
  }

  closeQuickLocator() {
    this.el.locatorModal.classList.add('hidden');
    if (this.el.locDirectSuggest) {
      this.el.locDirectSuggest.classList.add('hidden');
    }
  }

  _selectLocatorCategory(cat) {
    this.locatorState.cat = cat;
    this.locatorState.picked = null;
    this.el.locConfirmBar.classList.add('hidden');
    this.el.locTabs.querySelectorAll('.loc-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.cat === cat);
    });
    this._renderLocatorGrid(cat);
  }

  _renderLocatorGrid(cat) {
    const grid = this.el.locGrid;
    grid.innerHTML = '';

    const appendCircleGroup = (title, hallId) => {
      const blocks = CIRCLE_BLOCKS.filter((b) => b.hallId === hallId);
      const sec = document.createElement('div');
      sec.innerHTML = `<div class="loc-group-title"><span>${title}</span><span>${HALL_BY_ID[hallId].blockRange}</span></div>`;
      const tiles = document.createElement('div');
      tiles.className = 'loc-tiles';

      for (const b of blocks) {
        const absent = b.absentDays && b.absentDays.includes(this.currentDay);
        const btn = document.createElement('button');
        btn.className = `loc-tile ${b.kind === 'wall' ? 'wall' : ''} ${absent ? 'absent' : ''}`;
        btn.innerHTML = b.kind === 'wall'
          ? `<span>${b.code}</span><small style="font-size:11px;font-weight:700">${b.minSpace}-${b.maxSpace}</small>`
          : `<span>${b.code}</span>`;
        btn.title = `${HALL_BY_ID[hallId].name} ${b.code}区 (${b.minSpace}–${b.maxSpace})${absent ? ` · ${this.currentDay}日目无此区` : ''}`;
        btn.addEventListener('click', () => {
          grid.querySelectorAll('.loc-tile').forEach((t) => t.classList.remove('selected'));
          btn.classList.add('selected');
          this._pickLocatorItem({ kind: 'circle', block: b });
        });
        tiles.appendChild(btn);
      }
      sec.appendChild(tiles);
      grid.appendChild(sec);
    };

    if (cat === 'kana_katakana') {
      appendCircleGroup('东1馆 · 1F (片假名 ア01-39 / イ–シ)', 'east1');
      appendCircleGroup('东2馆 · 1F (片假名 ア40-56 / ス–ハ)', 'east2');
      appendCircleGroup('东3馆 · 1F (片假名 ア57-95 / ヒ–ユ)', 'east3');
    } else if (cat === 'alpha_upper') {
      appendCircleGroup('东7馆 · 1F (大写 A–W)', 'east7');
    } else if (cat === 'kana_hiragana') {
      appendCircleGroup('西2馆 · 1F (平假名 あ–ち)', 'west2');
      appendCircleGroup('西1馆 · 1F (平假名 つ–め)', 'west1');
    } else if (cat === 'alpha_lower') {
      appendCircleGroup('南2馆 · 1F (小写 a01-32 / b–j)', 'south2');
      appendCircleGroup('南1馆 · 1F (小写 a33-54 / k–t)', 'south1');
    } else if (cat === 'corporate') {
      const filterWrap = document.createElement('div');
      filterWrap.className = 'loc-corp-filter';
      filterWrap.innerHTML = `<input type="text" class="loc-corp-input" placeholder="🔍 速筛 127 家企业摊（如 2411、NIKKE、崩铁、型月、122）" autocomplete="off" />`;
      grid.appendChild(filterWrap);

      const listContainer = document.createElement('div');
      listContainer.className = 'loc-corp-groups';
      grid.appendChild(listContainer);

      const renderCorpGroups = (rawFilter = '') => {
        const q = rawFilter.trim();
        const qLow = q.toLowerCase();
        listContainer.innerHTML = '';
        let matchedTotal = 0;

        for (const hId of ['west3', 'west4', 'south3', 'south4']) {
          const list = CORPORATE_BOOTHS.filter((c) => {
            if (c.hallId !== hId) return false;
            if (!q) return true;
            return (
              c.code.includes(q) ||
              c.name.toLowerCase().includes(qLow) ||
              c.ip.toLowerCase().includes(qLow) ||
              (c.desc && c.desc.toLowerCase().includes(qLow)) ||
              (c.area && c.area.toLowerCase().includes(qLow))
            );
          });
          if (list.length === 0) continue;
          matchedTotal += list.length;
          const h = HALL_BY_ID[hId];
          const sec = document.createElement('div');
          sec.innerHTML = `<div class="loc-group-title"><span>${h.name} · 4F (${list.length}社)</span><span>${h.jpName}</span></div>`;
          const tiles = document.createElement('div');
          tiles.className = 'loc-tiles wide';
          for (const c of list) {
            const fb = getCorpFreebieByCode(c.code);
            const btn = document.createElement('button');
            btn.className = 'loc-tile wide-card';
            btn.innerHTML = `<strong>${fb ? '🎁 ' : ''}No.${c.code} ${c.name}</strong><small>${fb ? `免费(${fb.tierLabel}) · ${fb.summary.slice(0, 20)}` : `${c.area ? '🌸 Girls Area · ' : ''}${c.ip.slice(0, 26)}`}</small>`;
            btn.addEventListener('click', () => {
              grid.querySelectorAll('.loc-tile').forEach((t) => t.classList.remove('selected'));
              btn.classList.add('selected');
              this._pickLocatorItem({ kind: 'corporate', corp: c });
            });
            tiles.appendChild(btn);
          }
          sec.appendChild(tiles);
          listContainer.appendChild(sec);
        }

        if (matchedTotal === 0) {
          listContainer.innerHTML = `<div style="text-align:center;color:var(--text-muted);font-size:12px;padding:18px 0">未找到匹配「${q}」的企业展位</div>`;
        }
      };

      filterWrap.querySelector('input').addEventListener('input', (e) => renderCorpGroups(e.target.value));
      renderCorpGroups('');
    } else if (cat === 'landmarks') {
      const iconById = {
        lm_entrance_hall: '⚪',
        lm_red_sphere: '🔴',
        lm_blue_sphere: '🔵',
        lm_plaza: '🏟️',
        lm_link_space: '🔗',
        lm_south_concourse: '🌉',
        lm_west_east_crosswalk: '🚦',
        lm_garden_cosplay: '🌿',
        lm_e7_antenna: '📸',
        lm_changing_w: '👗',
        lm_changing_m: '👔',
        lm_cloak_conf7: '🧳',
        lm_tft_changing: '🏢',
        lm_kokusai: '🚃',
        lm_bigsight_st: '🚝',
        lm_eplus_am: '🎟️',
        lm_eplus_pm: '🎟️',
        lm_west3_outdoor_yard: '🧣',
        lm_west4_outdoor_yard: '🚚',
      };
      const sections = [
        { title: '大玉集合点 / 公共大厅 / 车站', sub: '一键锁定', cats: ['sphere', 'hub', 'station'] },
        { title: 'Cosplay 区 / 更衣室 / 寄存处 (含 TFT)', sub: '官方点位', cats: ['cosplay', 'facility'] },
        { title: '救护室 / 服务台 / 快递 / 餐饮', sub: '官方设施', cats: ['medical', 'service', 'parcel', 'dining'] },
      ];
      for (const s of sections) {
        const list = LANDMARKS.filter((lm) => s.cats.includes(lm.category));
        if (list.length === 0) continue;
        const sec = document.createElement('div');
        sec.innerHTML = `<div class="loc-group-title"><span>${s.title}</span><span>${s.sub}</span></div>`;
        const tiles = document.createElement('div');
        tiles.className = 'loc-tiles wide';
        for (const lm of list) {
          const btn = document.createElement('button');
          btn.className = 'loc-tile wide-card';
          const prefix = iconById[lm.id] ? `${iconById[lm.id]} ` : '';
          btn.innerHTML = `<strong>${prefix}${lm.name}</strong><small>${lm.floor} · ${lm.jpName}</small>`;
          btn.addEventListener('click', () => {
            grid.querySelectorAll('.loc-tile').forEach((t) => t.classList.remove('selected'));
            btn.classList.add('selected');
            this._pickLocatorItem({ kind: 'landmark', landmark: lm });
          });
          tiles.appendChild(btn);
        }
        sec.appendChild(tiles);
        grid.appendChild(sec);
      }
    }
  }

  _pickLocatorItem(item) {
    this.locatorState.picked = item;
    this.el.locConfirmBar.classList.remove('hidden');

    if (item.kind === 'circle') {
      const b = item.block;
      const h = HALL_BY_ID[b.hallId];
      this.el.locSpaceControls.classList.remove('hidden');
      const mid = Math.round((b.minSpace + b.maxSpace) / 2);
      this.locatorState.spaceNum = mid;
      this.el.locPickedBadge.textContent = `1F · ${h.name}`;
      this.el.locPickedBadge.style.background = h.color;
      this._buildLocatorWheels(b.minSpace, b.maxSpace, mid, this.locatorState.ab);
      this._refreshLocatorPickedText();
    } else if (item.kind === 'corporate') {
      const c = item.corp;
      const h = HALL_BY_ID[c.hallId];
      this.el.locSpaceControls.classList.add('hidden');
      this.el.locPickedBadge.textContent = `4F · ${h.name}`;
      this.el.locPickedBadge.style.background = '#d97706';
      this.el.locPickedTitle.textContent = `No.${c.code} ${c.name}`;
      this.el.locPickedSub.textContent = c.ip;
    } else if (item.kind === 'landmark') {
      const lm = item.landmark;
      this.el.locSpaceControls.classList.add('hidden');
      this.el.locPickedBadge.textContent = `${lm.floor} · 地标`;
      this.el.locPickedBadge.style.background = '#0284c7';
      this.el.locPickedTitle.textContent = lm.name;
      this.el.locPickedSub.textContent = lm.jpName;
    }
  }

  _buildLocatorWheels(minSpace, maxSpace, initialNum, initialAb) {
    const ITEM_H = 38;
    const numDrum = this.el.locWheelNum;
    const abDrum = this.el.locWheelAb;
    if (!numDrum || !abDrum) return;

    const abOpts = [
      { val: 'a', label: 'a 侧' },
      { val: 'b', label: 'b 侧' },
      { val: 'ab', label: 'ab 双摊' },
      { val: '', label: '中间/不限' },
    ];
    this._wheelMeta = { minSpace, maxSpace, abOpts, itemH: ITEM_H };

    this._wheelSyncing = true;
    numDrum.innerHTML = '';
    const topSp1 = document.createElement('div');
    topSp1.className = 'wheel-spacer';
    numDrum.appendChild(topSp1);
    for (let n = minSpace; n <= maxSpace; n++) {
      const div = document.createElement('div');
      div.className = `wheel-item ${n === initialNum ? 'active' : ''}`;
      div.dataset.val = String(n);
      div.textContent = String(n).padStart(2, '0');
      const idx = n - minSpace;
      div.addEventListener('click', () => {
        numDrum.scrollTo({ top: idx * ITEM_H, behavior: 'smooth' });
        this._setLocatorSpaceNum(n);
      });
      numDrum.appendChild(div);
    }
    const botSp1 = document.createElement('div');
    botSp1.className = 'wheel-spacer';
    numDrum.appendChild(botSp1);

    abDrum.innerHTML = '';
    const topSp2 = document.createElement('div');
    topSp2.className = 'wheel-spacer';
    abDrum.appendChild(topSp2);
    abOpts.forEach((opt, idx) => {
      const div = document.createElement('div');
      div.className = `wheel-item ${opt.val === initialAb ? 'active' : ''}`;
      div.dataset.val = opt.val;
      div.textContent = opt.label;
      div.addEventListener('click', () => {
        abDrum.scrollTo({ top: idx * ITEM_H, behavior: 'smooth' });
        this._setLocatorAb(opt.val);
      });
      abDrum.appendChild(div);
    });
    const botSp2 = document.createElement('div');
    botSp2.className = 'wheel-spacer';
    abDrum.appendChild(botSp2);

    const numIdx = Math.max(0, Math.min(maxSpace - minSpace, initialNum - minSpace));
    const abIdx = Math.max(0, abOpts.findIndex((o) => o.val === initialAb));
    requestAnimationFrame(() => {
      numDrum.scrollTop = numIdx * ITEM_H;
      abDrum.scrollTop = abIdx * ITEM_H;
      setTimeout(() => {
        this._wheelSyncing = false;
      }, 60);
    });
  }

  _onNumWheelScroll() {
    if (!this._wheelMeta || !this.el.locWheelNum) return;
    const { minSpace, maxSpace, itemH } = this._wheelMeta;
    const idx = Math.max(0, Math.min(maxSpace - minSpace, Math.round(this.el.locWheelNum.scrollTop / itemH)));
    const nextVal = minSpace + idx;
    if (nextVal !== this.locatorState.spaceNum) {
      if (navigator.vibrate) {
        try { navigator.vibrate(5); } catch {}
      }
      this._setLocatorSpaceNum(nextVal);
    }
  }

  _onAbWheelScroll() {
    if (!this._wheelMeta || !this.el.locWheelAb) return;
    const { abOpts, itemH } = this._wheelMeta;
    const idx = Math.max(0, Math.min(abOpts.length - 1, Math.round(this.el.locWheelAb.scrollTop / itemH)));
    const nextAb = abOpts[idx].val;
    if (nextAb !== this.locatorState.ab) {
      if (navigator.vibrate) {
        try { navigator.vibrate(5); } catch {}
      }
      this._setLocatorAb(nextAb);
    }
  }

  _setLocatorSpaceNum(val) {
    const item = this.locatorState.picked;
    if (!item || item.kind !== 'circle') return;
    const b = item.block;
    const clamped = Math.max(b.minSpace, Math.min(b.maxSpace, Math.round(val)));
    this.locatorState.spaceNum = clamped;
    if (this.el.locWheelNum) {
      this.el.locWheelNum.querySelectorAll('.wheel-item').forEach((el) => {
        el.classList.toggle('active', Number(el.dataset.val) === clamped);
      });
    }
    this._refreshLocatorPickedText();
  }

  _setLocatorAb(abVal) {
    this.locatorState.ab = abVal;
    if (this.el.locWheelAb) {
      this.el.locWheelAb.querySelectorAll('.wheel-item').forEach((el) => {
        el.classList.toggle('active', el.dataset.val === abVal);
      });
    }
    this._refreshLocatorPickedText();
  }

  _refreshLocatorPickedText() {
    const item = this.locatorState.picked;
    if (!item || item.kind !== 'circle') return;
    const b = item.block;
    const h = HALL_BY_ID[b.hallId];
    const numStr = String(this.locatorState.spaceNum).padStart(2, '0');
    this.el.locPickedTitle.textContent = `${h.name} · ${b.code}-${numStr}${this.locatorState.ab}`;
    this.el.locPickedSub.textContent = `${h.jpName} · ${b.kind === 'wall' ? '壁摊位' : '岛摊位'} (${b.minSpace}–${b.maxSpace})`;
  }

  _confirmQuickLocator() {
    const item = this.locatorState.picked;
    if (!item) return;

    let x = 0;
    let z = 0;
    let floor = '1F';
    let label = '';
    let hallId = null;
    let nodeId = null;

    if (item.kind === 'circle') {
      const b = item.block;
      const h = HALL_BY_ID[b.hallId];
      const pos = getSpacePositionInBlock(b, this.locatorState.spaceNum, this.locatorState.ab);
      x = pos.x;
      z = pos.z;
      floor = b.floor;
      hallId = b.hallId;
      label = `${h.name} ${b.code}-${String(this.locatorState.spaceNum).padStart(2, '0')}${this.locatorState.ab}`;
    } else if (item.kind === 'corporate') {
      const c = item.corp;
      const h = HALL_BY_ID[c.hallId];
      x = c.x;
      z = c.z;
      floor = c.floor;
      hallId = c.hallId;
      label = `${h.name} No.${c.code} ${c.name}`;
    } else if (item.kind === 'landmark') {
      const lm = item.landmark;
      x = lm.x;
      z = lm.z;
      floor = lm.floor;
      nodeId = lm.nodeId;
      label = lm.name;
    }

    this.closeQuickLocator();
    this.el.sidebar.classList.remove('open');
    this._setUserPoint(x, z, floor, label, nodeId, 'manual', hallId);

    if (this.activeTarget) {
      const wasFpv = this.fpvState.active;
      const wasPdrDriven = this.fpvState.pdrDriven;
      this.navigateToTarget(this.activeTarget, !wasFpv, { preserveCustomFlag: true });
      if (wasFpv && this.activeRoute) {
        this.startFPVGuidance(wasPdrDriven);
        this._showFPVToast(`✅ 位置已校准：${label}（漂移已清零）`);
      }
    } else if (this.fpvState.active) {
      const pitch = this.fpvState.sensorPitchEnabled && this.pdr.hasPitchSensor ? this.pdr.getPitchRad() : -0.06;
      this.scene3d.updateFPVPose({
        x,
        z,
        floor: this.userPos.floor,
        heading: this.pdr.getSceneHeadingRad(),
        pitch,
        instant: true,
      });
      this._syncFPVFloorPills(this.userPos.floor);
      this._refreshLiveFPVBanner();
      this._drawFPVMiniMap({ x, z, floor: this.userPos.floor });
      if (!this.el.fpvNearbySheet.classList.contains('hidden')) {
        this._renderFPVNearbySheet();
      }
      this._showFPVToast(`✅ 位置已校准：${label}（漂移已清零）`);
    } else if (!this.hasCustomDestination && !this.routeManuallyCleared) {
      this._syncDefaultCopilotRoute({ focusView: true });
    } else {
      this._syncFloorViewForUserPos(this.userPos.floor);
      this.scene3d.focusPoint(x, z, this.userPos.floor, 58);
    }
    this._showMapToast(`📍 当前位置已锁定：${label} (${this.userPos.floor})`);
  }

  // ==================== INDOOR INERTIAL NAVIGATION (PDR: STEP + COMPASS) ====================

  _degToCardinal(deg) {
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
  }

  async _togglePDR() {
    if (this.pdr.active) {
      this._stopPDRAutoStep();
      this.pdr.stop();
      this.el.btnPdrToggle.textContent = '🧭 开启计步+罗盘';
      this.el.btnPdrToggle.classList.remove('running');
      this.el.pdrBadge.className = 'status-pill idle';
      this.el.pdrBadge.textContent = '未开启';
      this.el.pdrDesc.textContent = '无 GPS 的展馆内可用手机加速度计计步 + 电子罗盘实时推算位置，随时看牌校准。';
      this.el.pdrTelemetry.classList.add('hidden');
      this.fpvState.pdrDriven = false;
      this.el.btnFpvPdrMode.classList.remove('active-pdr');
      return;
    }

    const res = await this.pdr.start();
    this.el.btnPdrToggle.textContent = '⏹ 停止惯性推算';
    this.el.btnPdrToggle.classList.add('running');
    this.el.pdrTelemetry.classList.remove('hidden');

    if (res.warnings && res.warnings.length > 0) {
      this.el.pdrBadge.className = 'status-pill warn';
      this.el.pdrBadge.textContent = '手动推算';
      this.el.pdrDesc.textContent = `${res.warnings.join('；')}。仍可使用下方罗盘滑块与「+1步 / 自动迈步」体验室内航位推算。`;
    } else {
      this.el.pdrBadge.className = 'status-pill live';
      this.el.pdrBadge.textContent = '惯性运行中';
      this.el.pdrDesc.textContent = '手机端行走时将自动计步并跟随罗盘推进；电脑端可用下方「对齐路线方向」+「+1步/自动迈步」实测！';
    }

    if (this.activeRoute) this._alignPDRHeadingToRoute();
    this._refreshPDRStatsUI();
  }

  _alignPDRHeadingToRoute() {
    if (!this.activeRoute || !this.activeRoute.segments || this.activeRoute.segments.length === 0) return;
    let bestSeg = this.activeRoute.segments[0];
    let bestD = Infinity;
    for (const seg of this.activeRoute.segments) {
      if (seg.from.floor !== this.userPos.floor && seg.to.floor !== this.userPos.floor) continue;
      const mx = (seg.from.x + seg.to.x) / 2;
      const mz = (seg.from.z + seg.to.z) / 2;
      const d = Math.hypot(mx - this.userPos.x, mz - this.userPos.z);
      if (d < bestD) {
        bestD = d;
        bestSeg = seg;
      }
    }
    const sceneRad = Math.atan2(bestSeg.to.z - bestSeg.from.z, bestSeg.to.x - bestSeg.from.x);
    const compassDeg = (((sceneRad * 180) / Math.PI + 56.5) % 360 + 360) % 360;
    this.pdr.setManualHeadingDeg(compassDeg);
  }

  _triggerManualPDRSteps(count = 1) {
    if (!this.pdr.active) {
      this._togglePDR().then(() => {
        for (let i = 0; i < count; i++) this.pdr.triggerStep(1);
      });
      return;
    }
    for (let i = 0; i < count; i++) {
      this.pdr.triggerStep(1);
    }
  }

  _togglePDRAutoStep() {
    if (this.pdrAutoStepTimer) {
      this._stopPDRAutoStep();
      return;
    }
    this.el.btnPdrStepAuto.textContent = '⏹ 停步';
    this.el.btnPdrStepAuto.classList.add('active');
    this.pdrAutoStepTimer = setInterval(() => {
      if (!this.pdr.active) {
        this._stopPDRAutoStep();
        return;
      }
      if (this.pdr.snapToRoute && this.activeRoute) {
        const proj = this._projectOntoActiveRoute(this.userPos.x, this.userPos.z, this.userPos.floor);
        if (proj && proj.distToRoute < 14 && proj.seg) {
          const segRad = Math.atan2(proj.seg.to.z - proj.seg.from.z, proj.seg.to.x - proj.seg.from.x);
          const deg = (((segRad * 180) / Math.PI + 56.5) % 360 + 360) % 360;
          this.pdr.setManualHeadingDeg(deg);
        }
      }
      this.pdr.triggerStep(1);
    }, 360);
  }

  _stopPDRAutoStep() {
    if (this.pdrAutoStepTimer) {
      clearInterval(this.pdrAutoStepTimer);
      this.pdrAutoStepTimer = null;
    }
    if (this.el.btnPdrStepAuto) {
      this.el.btnPdrStepAuto.textContent = '▶ 自动迈步';
      this.el.btnPdrStepAuto.classList.remove('active');
    }
  }

  _projectOntoActiveRoute(x, z, floor) {
    if (!this.activeRoute || !this.activeRoute.segments) return null;
    let best = null;
    let cum = 0;
    for (let i = 0; i < this.activeRoute.segments.length; i++) {
      const seg = this.activeRoute.segments[i];
      const segLen = Math.max(0.5, seg.dist);
      if (seg.from.floor === floor || seg.to.floor === floor) {
        const vx = seg.to.x - seg.from.x;
        const vz = seg.to.z - seg.from.z;
        const lenSq = vx * vx + vz * vz;
        let t = lenSq > 0.01 ? ((x - seg.from.x) * vx + (z - seg.from.z) * vz) / lenSq : 0;
        t = Math.max(0, Math.min(1, t));
        const px = seg.from.x + vx * t;
        const pz = seg.from.z + vz * t;
        const d = Math.hypot(x - px, z - pz);
        if (!best || d < best.distToRoute) {
          best = {
            segIdx: i,
            seg,
            t,
            px,
            pz,
            distToRoute: d,
            routeDist: cum + t * segLen,
            floorAtProj: t < 0.5 ? seg.from.floor : seg.to.floor,
          };
        }
      }
      cum += segLen;
    }
    return best;
  }

  _handlePDRHeading(ev) {
    const deg = Math.round(ev.compassDeg);
    this.el.pdrHeading.textContent = `${deg}° ${this._degToCardinal(deg)}`;
    this.el.pdrHeadingSlider.value = deg;
    this.el.pdrHeadingDegVal.textContent = `${deg}°`;

    if (ev.hasCompassSensor) {
      this.el.pdrBadge.className = 'status-pill live';
      this.el.pdrBadge.textContent = ev.hasMotionSensor ? '传感器实时' : '罗盘实时';
    }

    this._passiveHeadingDeg = ev.compassDeg;
    this.scene3d.setUserHeading(ev.sceneHeadingRad);

    if (this.fpvState.active && (this.fpvState.freeRoam || this.fpvState.pdrDriven || this.el.pdrLinkFpv.checked)) {
      const pitch = this.fpvState.sensorPitchEnabled && ev.hasPitchSensor ? ev.pitchRad : -0.06;
      this.scene3d.updateFPVPose({
        x: this.userPos.x,
        z: this.userPos.z,
        floor: this.userPos.floor,
        heading: ev.sceneHeadingRad,
        pitch,
      });
      if (this.fpvState.freeRoam) {
        this._refreshLiveFPVBanner();
      }
    }
  }

  _handlePDRStep(ev) {
    let nx = Math.max(-205, Math.min(720, this.userPos.x + ev.dx));
    let nz = Math.max(-420, Math.min(330, this.userPos.z + ev.dz));
    let nFloor = this.userPos.floor;

    let routeProj = null;
    if (this.pdr.snapToRoute && this.activeRoute && !this.fpvState.freeRoam) {
      routeProj = this._projectOntoActiveRoute(nx, nz, nFloor);
      if (routeProj && routeProj.distToRoute < 12) {
        nx = nx * 0.55 + routeProj.px * 0.45;
        nz = nz * 0.55 + routeProj.pz * 0.45;
        if (routeProj.seg.from.floor !== routeProj.seg.to.floor && routeProj.t > 0.35) {
          nFloor = routeProj.seg.to.floor;
        }
      }
    }

    const hall = detectHallAtPosition(nx, nz, nFloor);
    const label = hall ? `实时位置 · ${hall.name} (${nFloor})` : `实时位置 (${nFloor})`;
    this.userPos = {
      ...this.userPos,
      x: nx,
      z: nz,
      floor: nFloor,
      hallId: hall?.id || null,
      label,
      source: 'pdr',
      accuracy: ev.estimatedAccuracy,
    };

    this._syncUserFloorUI(nFloor);
    this.el.navStartInput.value = label;

    this.scene3d.setUserPosition({
      x: nx,
      z: nz,
      floor: nFloor,
      label,
      accuracy: ev.estimatedAccuracy,
      heading: ev.sceneHeadingRad,
      visible: !this.fpvState.active,
    });

    this._refreshPDRStatsUI();
    this._flashGpsStatus(
      'live',
      `🧭 室内惯性推算：${ev.stepsSinceCalib} 步 / ${ev.distSinceCalib.toFixed(1)} m · ${hall ? `位于 ${hall.name}` : nFloor} (±${ev.estimatedAccuracy}m)`
    );

    if (this.fpvState.active && (this.fpvState.freeRoam || this.fpvState.pdrDriven || this.el.pdrLinkFpv.checked)) {
      this.fpvState.playing = false;
      this.el.btnFpvPlay.textContent = '▶ 继续';
      const pitch = this.fpvState.sensorPitchEnabled && this.pdr.hasPitchSensor ? this.pdr.getPitchRad() : -0.06;
      this.scene3d.updateFPVPose({
        x: nx,
        z: nz,
        floor: nFloor,
        // Never overwrite camera targetHeading with override lookRad (which already includes lookYawOffset!)
        heading: ev.isOverrideHeading ? null : this.pdr.getSceneHeadingRad(),
        pitch,
      });
      this._syncFPVFloorPills(nFloor);
      if (this.fpvState.freeRoam || !this.activeRoute) {
        this._refreshLiveFPVBanner();
      } else if (routeProj) {
        this.fpvState.dist = routeProj.routeDist;
        const turn = this._computeTurnBadge(routeProj.segIdx, Math.max(0, routeProj.seg.dist * (1 - routeProj.t)));
        const remDist = Math.max(0, Math.round(this.fpvState.totalDist - routeProj.routeDist));
        this.el.fpvTurnIcon.textContent = turn.icon;
        this.el.fpvFloorPill.textContent = nFloor;
        this.el.fpvMinimapFloor.textContent = nFloor;
        this.el.fpvSegDist.textContent = turn.distLabel;
        this.el.fpvRemMeta.textContent = `实景行走 · 剩余 ${remDist} m`;
        this.el.fpvTurnText.textContent = turn.mainText;
        this.el.fpvTurnSub.textContent = `已计 ${ev.stepsSinceCalib} 步 (${ev.distSinceCalib.toFixed(1)}m) · 误差 ±${ev.estimatedAccuracy}m`;
        this.el.fpvScrubber.value = Math.round((routeProj.routeDist / Math.max(1, this.fpvState.totalDist)) * 1000);
        this.el.fpvProgressLbl.textContent = `${Math.round(routeProj.routeDist)} / ${Math.round(this.fpvState.totalDist)} m`;
      } else {
        this._refreshLiveFPVBanner();
      }
      this._drawFPVMiniMap({ x: nx, z: nz, floor: nFloor });
      if (!this.el.fpvNearbySheet.classList.contains('hidden')) {
        this._renderFPVNearbySheet();
      }
    }
  }

  _refreshPDRStatsUI() {
    if (!this.el.pdrSteps) return;
    const deg = Math.round(this.pdr.getEffectiveHeadingDeg());
    const err = this.pdr.getEstimatedDriftRadius();
    this.el.pdrSteps.textContent = `${this.pdr.stepsSinceCalib} 步`;
    this.el.pdrDist.textContent = `${this.pdr.distSinceCalib.toFixed(1)} m`;
    this.el.pdrHeading.textContent = `${deg}° ${this._degToCardinal(deg)}`;
    this.el.pdrHeadingSlider.value = deg;
    this.el.pdrHeadingDegVal.textContent = `${deg}°`;
    this.el.pdrErr.textContent = `±${err} m`;
    this.el.pdrDriftWarn.classList.toggle('hidden', this.pdr.distSinceCalib < 35);
  }

  async _toggleFPVPDRMode() {
    if (!this.fpvState.active) return;
    if (this.fpvState.freeRoam) {
      // In Free-Roam Live FPV, toggle real hardware sensor listening on/off while keeping manual step controls usable
      await this._togglePDR();
      this.fpvState.pdrDriven = true;
      this.el.btnFpvPdrMode.classList.toggle('active-pdr', this.pdr.active);
      this._refreshLiveFPVBanner();
      this._showFPVToast(this.pdr.active ? '🧭 手机传感器实时追踪已开启' : '⏸ 已暂停传感器，可点「👣 +1步」手动漫游');
      return;
    }

    const next = !this.fpvState.pdrDriven;
    if (next && !this.pdr.active) {
      await this._togglePDR();
    }
    this.fpvState.pdrDriven = next;
    this.el.btnFpvPdrMode.classList.toggle('active-pdr', next);
    this.el.fpvSensorRow.classList.toggle('hidden', !next);
    if (next) {
      this.fpvState.playing = false;
      this.el.btnFpvPlay.textContent = '▶ 自动播放';
      this._alignPDRHeadingToRoute();
      this._syncFPVFloorPills(this.userPos.floor);
      this.el.fpvTurnSub.textContent = '🧭 传感器实走模式：迈步前进 / 转动手机环顾 · 偏航时点「🧭 锁朝向」';
      this._showFPVToast('🧭 已切至传感器实走模式');
    } else {
      this._stopLiveFPVAutoWalk();
      this.fpvState.playing = true;
      this.el.btnFpvPlay.textContent = '⏸ 暂停';
    }
  }

  // ==================== 3D MULTI-FLOOR NAVIGATION ====================

  navigateToTarget(target, focusView = true, opts = {}) {
    this._stopWalkSimulation();
    if (!opts.preserveCustomFlag) {
      this.hasCustomDestination = opts.isCustomDestination !== false;
    }
    this.routeManuallyCleared = false;
    this.activeTarget = target;

    // Close any stale unrelated inspector card when starting a new navigation route
    if (
      !opts.keepInspector &&
      this.inspectedItem &&
      this.inspectedItem.navTarget?.label !== target.label &&
      this.inspectedItem.exactTarget?.label !== target.label
    ) {
      this.el.inspector.classList.add('hidden');
      this.scene3d.highlightBooth(null);
    }

    const route = findRoute(this.userPos, target, this.gateStates);
    if (!route) {
      this.el.routeBlockedBox.classList.add('hidden');
      this._flashGpsStatus('warn', '未能计算出可行路径，请重新选择起点或终点。');
      return;
    }

    if (route.unreachable) {
      this.activeRoute = null;
      this.scene3d.clearRoute();
    this._renderCopilotBar();
      this.scene3d.showTargetPin({
        x: target.x,
        z: target.z,
        floor: target.floor,
        title: target.label,
        subtitle: '⛔ 当前管制下不可达',
      });
      this.el.routePanel.classList.add('hidden');
      const phaseName = TRAFFIC_PHASES[this.trafficPhase]?.name || '当前管制';
      const blockers = route.blockingGates || [];
      const blockerHtml = blockers
        .map((b) => `<li><strong>${b.gate.name}</strong>：${this._formatGateStatusText(b.gate, b.status)}</li>`)
        .join('');
      this.el.routeBlockedBox.innerHTML = `
        <strong>⛔ 当前「${phaseName}」管制下无法到达 ${this._escHtml(target.label)}</strong>
        <ul class="route-blocked-list">${blockerHtml || '<li>通往该区域的出入口均处于封锁或反向单行状态</li>'}</ul>
        <div class="route-blocked-actions">
          <button id="btn-unlock-blockers" class="btn-primary compact">🔓 临时放开受阻通道</button>
          ${this.trafficPhase !== 'afternoon' && this.trafficPhase !== 'free'
            ? `<button id="btn-switch-afternoon" class="btn-secondary compact">☀️ 切至午后缓和期</button>`
            : ''}
        </div>
      `;
      this.el.routeBlockedBox.classList.remove('hidden');

      const btnUnlock = document.getElementById('btn-unlock-blockers');
      if (btnUnlock) {
        btnUnlock.addEventListener('click', () => {
          for (const b of blockers) {
            if (!b.gate.locked) this.gateOverrides[b.gate.id] = 'open';
          }
          this._applyGateStatesAndReroute();
        });
      }
      const btnAft = document.getElementById('btn-switch-afternoon');
      if (btnAft) {
        btnAft.addEventListener('click', () => this._setTrafficPhase('afternoon'));
      }
      // The box above sits in the (collapsed on mobile) sidebar, so also say it on the map - once, not on every GPS update
      const blockedKey = `${this.trafficPhase}|${target.label}`;
      if (focusView || blockedKey !== this._lastBlockedKey) {
        this._showMapToast(`⛔「${phaseName}」管制下到不了 ${target.label}，可在「位置 & 导航」临时放开`, 4200);
      }
      this._lastBlockedKey = blockedKey;
      return;
    }

    this._lastBlockedKey = null;
    this.el.routeBlockedBox.classList.add('hidden');
    this.activeRoute = route;
    if (route.floorChanges > 0) {
      this._setFloorView('ALL');
    } else if (target.floor) {
      this._setFloorView(target.floor);
    }
    this.scene3d.renderRoute(route);
    this._renderCopilotBar();
    this.scene3d.showTargetPin({
      x: target.x,
      z: target.z,
      floor: target.floor,
      title: opts.pinTitle || target.label,
      subtitle: opts.pinSubtitle || target.subtitle || `${target.floor} 导航终点`,
    });

    // Render route summary metrics
    this.el.rtDist.textContent = `${route.totalDist} m`;
    this.el.rtNormal.textContent = `约 ${route.normalMin} 分`;
    this.el.rtCrowd.textContent = `约 ${route.crowdMin} 分`;

    const warnings = [];
    const phaseName = TRAFFIC_PHASES[this.trafficPhase]?.name || '当前管制';
    if (route.bypassedGates && route.bypassedGates.length > 0) {
      const names = route.bypassedGates
        .slice(0, 3)
        .map((b) => `${b.gate.name}(${b.status === 'closed' ? '封锁' : '单向'})`)
        .join('、');
      const detourTxt = route.extraDist > 5 ? `，自动绕行 +${route.extraDist} m` : '';
      warnings.push(`🚧 已按「${phaseName}」避开：${names}${detourTxt}。`);
    } else if (route.usedOneWayGates && route.usedOneWayGates.length > 0) {
      const names = route.usedOneWayGates
        .slice(0, 2)
        .map((u) => `${u.gate.name}(${u.status === 'forward' ? u.gate.shortForward : u.gate.shortBackward})`)
        .join('、');
      warnings.push(`➡️ 路线含单行通道：${names}（请注意现场引导牌）。`);
    }
    if (route.usesCrosswalk) {
      warnings.push('🚦 本路线经 1F 室外斑马线横穿东西栋间公道（2F北连廊正下方），请遵从红绿灯信号与警备员引导，注意往来车辆！');
    } else if (route.crossesEastWest) {
      warnings.push('⚠️ 跨东西馆移动：C109期间东4–6馆闭馆，东画廊与2F北连廊高峰期极拥挤，建议预留 15–20 分钟！');
    } else if (route.floorChanges > 0 && warnings.length === 0) {
      warnings.push(`↕️ 本路线包含 ${route.floorChanges} 次跨楼层换乘（可开启顶部「分层展开」查看立体扶梯路线）。`);
    }

    if (warnings.length > 0) {
      this.el.rtWarning.textContent = warnings.join(' ');
      this.el.rtWarning.classList.remove('hidden');
    } else {
      this.el.rtWarning.classList.add('hidden');
    }

    // Render turn-by-turn bilingual steps
    const iconMap = {
      up: '🔼',
      down: '🔽',
      moving: '⏩',
      crosswalk: '🚦',
      bridge: '🌉',
      outdoor: '🚶',
      walk: '👣',
      arrive: '🏁',
    };
    this.el.rtSteps.innerHTML = '';
    for (const s of route.steps) {
      const li = document.createElement('li');
      li.className = 'route-step';
      li.innerHTML = `
        <span class="step-ico">${iconMap[s.icon] || '👣'}</span>
        <div>
          <div>${s.text}</div>
          ${s.gateTag ? `<span class="step-gate-badge">🚧 ${s.gateTag}</span>` : ''}
          <span class="step-meta">约 ${Math.max(1, Math.round(s.dist))} m · ${s.floor}</span>
        </div>
      `;
      li.addEventListener('click', () => {
        this.scene3d.focusPoint(s.point.x, s.point.z, s.point.floor, 75);
      });
      this.el.rtSteps.appendChild(li);
    }

    this.el.routePanel.classList.remove('hidden');

    if (focusView && this._isPhoneLayout()) {
      // Next frame: panels that open or close together with this call have their final size then
      cancelAnimationFrame(this._frameRouteRaf);
      this._frameRouteRaf = requestAnimationFrame(() => {
        if (!this.fpvState.active) this._frameRoute();
      });
    } else if (focusView) {
      // Frame midpoint between start and end with generous margin & desktop sidebar offset
      const midX = (this.userPos.x + target.x) / 2;
      const midZ = (this.userPos.z + target.z) / 2;
      const span = Math.max(150, Math.hypot(this.userPos.x - target.x, this.userPos.z - target.z) * 1.05);
      const sx = window.innerWidth > 920 ? -Math.min(110, span * 0.22) : 0;
      this.scene3d.flyTo(
        { x: midX + sx, y: 14, z: midZ + 12 },
        { x: 0, y: Math.min(460, span * 0.92), z: Math.min(490, span * 1.0) }
      );
    }
  }

  _clearRoute() {
    this.stopFPVGuidance(false);
    this._stopWalkSimulation();
    const wasCustom = this.hasCustomDestination;
    this.hasCustomDestination = false;
    this.activeRoute = null;
    this.activeTarget = null;
    this.scene3d.clearRoute();
    this.scene3d.clearTargetPin();
    this.el.routePanel.classList.add('hidden');
    this.el.routeBlockedBox.classList.add('hidden');
    if (wasCustom) {
      this.routeManuallyCleared = false;
      this._syncDefaultCopilotRoute({ focusView: this._isPhoneLayout() });
      this._showMapToast('↩️ 已清除自定义终点，已恢复显示下方滑动栏目的地路线');
    } else {
      this.routeManuallyCleared = true;
      this._renderCopilotBar();
    }
  }

  // ==================== FIRST-PERSON (FPV) LIVE SENSOR EXPLORER & ROUTE GUIDANCE ====================

  async _requestScreenWakeLock() {
    try {
      if ('wakeLock' in navigator && !this.fpvState.wakeLock) {
        this.fpvState.wakeLock = await navigator.wakeLock.request('screen');
        this.fpvState.wakeLock.addEventListener('release', () => {
          this.fpvState.wakeLock = null;
        });
      }
    } catch { /* ignore unsupported or low-battery denial */ }
  }

  _releaseScreenWakeLock() {
    if (this.fpvState.wakeLock) {
      this.fpvState.wakeLock.release().catch(() => {});
      this.fpvState.wakeLock = null;
    }
  }

  _showFPVToast(msg, durationMs = 2600) {
    if (!this.el.fpvToast) return;
    this.el.fpvToast.textContent = msg;
    this.el.fpvToast.classList.remove('hidden');
    if (this.fpvState.toastTimer) clearTimeout(this.fpvState.toastTimer);
    this.fpvState.toastTimer = setTimeout(() => {
      this.el.fpvToast.classList.add('hidden');
      this.fpvState.toastTimer = null;
    }, durationMs);
  }

  _syncFPVFloorPills(floor) {
    if (!this.el.fpvLiveFloors) return;
    this.el.fpvLiveFloors.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b.dataset.lfloor === floor);
    });
  }

  _relativeDirLabel(targetX, targetZ) {
    const lookRad = this.scene3d.getFPVLookHeading();
    const toTarget = Math.atan2(targetZ - this.userPos.z, targetX - this.userPos.x);
    let diff = toTarget - lookRad;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const deg = (diff * 180) / Math.PI;
    if (deg >= -22.5 && deg < 22.5) return '⬆️ 正前';
    if (deg >= 22.5 && deg < 67.5) return '↗️ 右前';
    if (deg >= 67.5 && deg < 112.5) return '➡️ 右侧';
    if (deg >= 112.5 && deg < 157.5) return '↘️ 右后';
    if (deg >= 157.5 || deg < -157.5) return '⬇️ 后方';
    if (deg >= -157.5 && deg < -112.5) return '↙️ 左后';
    if (deg >= -112.5 && deg < -67.5) return '⬅️ 左侧';
    return '↖️ 左前';
  }

  _findNearestBoothAt(x, z, floor) {
    let best = null;
    let bestDist = 36;
    for (const b of ALL_BOOTHS) {
      if (b.floor !== floor) continue;
      if (b.absentDays && b.absentDays.includes(this.currentDay)) continue;
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < bestDist) {
        bestDist = d;
        best = { booth: b, dist: d };
      }
    }
    return best;
  }

  _refreshLiveFPVBanner() {
    if (!this.fpvState.active) return;
    const { x, z, floor } = this.userPos;
    const hall = detectHallAtPosition(x, z, floor);
    const nearestBooth = this._findNearestBoothAt(x, z, floor);
    const deg = Math.round(
      (((this.scene3d.getFPVLookHeading() * 180) / Math.PI + 56.5) % 360 + 360) % 360
    );
    const cardinal = this._degToCardinal(deg);
    const sensorTag = this.pdr.hasCompassSensor || this.pdr.hasMotionSensor
      ? '传感器实时'
      : this.pdr.active
        ? '实景漫游'
        : '手动漫游';

    this.el.fpvTurnIcon.textContent = '🧭';
    this.el.fpvFloorPill.textContent = floor;
    this.el.fpvMinimapFloor.textContent = floor;
    this.el.fpvSegDist.textContent = `${deg}° ${cardinal} · ${sensorTag}`;
    this.el.fpvRemMeta.textContent = `👣 ${this.pdr.stepsSinceCalib}步 · ${this.pdr.distSinceCalib.toFixed(1)}m`;

    let mainText = `当前位置：${this.userPos.label}`;
    if (hall && nearestBooth) {
      const b = nearestBooth.booth;
      const bTag = b.boothType === 'corporate' ? `No.${b.code} ${b.name}` : `「${b.code}」区`;
      mainText = `${hall.name} · 靠近 ${bTag} (${Math.round(nearestBooth.dist)}m)`;
    } else if (hall) {
      mainText = `当前位于：${hall.name} (${hall.jpName})`;
    }
    this.el.fpvTurnText.textContent = mainText;

    // Context-aware on-site cue: warn about nearby closed/one-way gates first, else nearest landmark/facility!
    let nearGate = null;
    let nearGateDist = 55;
    for (const g of ACCESS_GATES) {
      const st = this.gateStates[g.id] || 'open';
      if (st === 'open' || g.floor !== floor) continue;
      const d = Math.hypot(g.x - x, g.z - z);
      if (d < nearGateDist) {
        nearGateDist = d;
        nearGate = { gate: g, status: st, dist: d };
      }
    }

    if (nearGate) {
      const dir = this._relativeDirLabel(nearGate.gate.x, nearGate.gate.z);
      this.el.fpvTurnSub.textContent = `🚧 ${dir} ${Math.round(nearGate.dist)}m：${nearGate.gate.name}（${this._formatGateStatusText(nearGate.gate, nearGate.status)}）`;
    } else {
      let nearLm = null;
      let nearLmDist = Infinity;
      for (const h of HALLS) {
      if (h.status !== 'active') continue;
      if (
        h.name.toLowerCase().includes(qLower) ||
        h.jpName.toLowerCase().includes(qLower) ||
        h.blockRange.toLowerCase().includes(qLower)
      ) {
        items.push({
          title: `${h.name} (${h.jpName})`,
          sub: `${h.floor} · ${h.blockRange}`,
          tag: h.floor,
          color: h.color,
          resolved: {
            kind: 'hall',
            hall: h,
            x: h.x,
            z: h.z,
            floor: h.floor,
            hallId: h.id,
            nodeId: h.entryNode,
            label: `${h.name} (${h.floor})`,
            subtitle: `${h.jpName} · ${h.floor}`,
          },
        });
      }
    }

    for (const lm of LANDMARKS) {
        const floorPen = lm.floor === floor ? 0 : 40;
        const d = Math.hypot(lm.x - x, lm.z - z) + floorPen;
        if (d < nearLmDist) {
          nearLmDist = d;
          nearLm = { lm, dist: Math.hypot(lm.x - x, lm.z - z) };
        }
      }
      if (nearLm) {
        const dir = this._relativeDirLabel(nearLm.lm.x, nearLm.lm.z);
        const floorDiff = nearLm.lm.floor !== floor ? ` [${nearLm.lm.floor}]` : '';
        this.el.fpvTurnSub.textContent = `👀 参照：${dir} ${Math.round(nearLm.dist)}m → ${nearLm.lm.name}${floorDiff} · 点「🔍 周边」查厕所/清单`;
      } else {
        this.el.fpvTurnSub.textContent = '📱 迈步自动前进 · 偏航时拖动画面对齐实景后点「🧭 锁朝向」';
      }
    }
  }

  /**
   * Launch 1-Tap Live Sensor First-Person Explorer from current position (works WITH or WITHOUT a route!)
   */
  async startLiveFPV() {
    // Must request iOS 13+ DeviceMotion / DeviceOrientation permissions inside direct user click gesture!
    if (!this.pdr.active) {
      await this._togglePDR();
    }

    // If user already has an active route, jump straight into Sensor-Driven Route FPV (with glowing AR floor arrows!)
    if (this.activeRoute && this.activeRoute.segments && this.activeRoute.segments.length > 0) {
      this.startFPVGuidance(true);
      this._showFPVToast('🧭 已开启路线实时实景：迈步即前进，转动手机环顾');
      return;
    }

    this._stopWalkSimulation();
    this._stopLiveFPVAutoWalk();
    if (this.fpvState.rafId) {
      cancelAnimationFrame(this.fpvState.rafId);
      this.fpvState.rafId = null;
    }

    this.fpvState.active = true;
    this.fpvState.freeRoam = true;
    this.fpvState.playing = false;
    this.fpvState.pdrDriven = true;
    this.fpvState.lastTs = performance.now();

    document.body.classList.add('fpv-active');
    this.el.fpvHud.classList.remove('hidden');
    this.el.fpvRouteRow.classList.add('hidden');
    this.el.fpvSensorRow.classList.remove('hidden');
    this.el.fpvNearbySheet.classList.add('hidden');
    this.el.btnFpvNearby.classList.remove('active-pdr');
    this.el.btnFpvPdrMode.classList.toggle('active-pdr', this.pdr.active);
    this.el.btnFpvPitchToggle.classList.toggle('active-pdr', this.fpvState.sensorPitchEnabled);
    this.el.sidebar.classList.remove('open');
    this.el.inspector.classList.add('hidden');
    this._syncFPVFloorPills(this.userPos.floor);

    // Choose a sensible initial facing direction if hardware compass hasn't reported yet (face into Big Sight!)
    if (!this.pdr.hasCompassSensor) {
      const lookTargetX = this.userPos.z < -40 ? 0 : this.userPos.x < 100 ? 0 : this.userPos.x + 40;
      const lookTargetZ = this.userPos.z < -40 ? 10 : this.userPos.z + 25;
      const initRad = Math.atan2(lookTargetZ - this.userPos.z, lookTargetX - this.userPos.x);
      const initDeg = (((initRad * 180) / Math.PI + 56.5) % 360 + 360) % 360;
      this.pdr.setManualHeadingDeg(initDeg);
    }

    const initHeading = this.pdr.getSceneHeadingRad();
    const initPitch = this.fpvState.sensorPitchEnabled && this.pdr.hasPitchSensor ? this.pdr.getPitchRad() : -0.06;
    this.scene3d.enterFPV({
      x: this.userPos.x,
      z: this.userPos.z,
      floor: this.userPos.floor,
      heading: initHeading,
      pitch: initPitch,
    });

    this._refreshLiveFPVBanner();
    this._drawFPVMiniMap(this.userPos);
    this._requestScreenWakeLock();
    this._showFPVToast('👁️ 实景第一人称已开启 · 屏幕常亮已激活');

    let lastBannerUpdate = 0;
    const loop = (now) => {
      if (!this.fpvState.active || !this.fpvState.freeRoam) return;
      this._drawFPVMiniMap(this.userPos);
      if (now - lastBannerUpdate > 240) {
        lastBannerUpdate = now;
        this._refreshLiveFPVBanner();
      }
      this.fpvState.rafId = requestAnimationFrame(loop);
    };
    this.fpvState.rafId = requestAnimationFrame(loop);
  }

  _stepInLiveFPV(multiplier = 1) {
    if (!this.fpvState.active) return;
    const lookRad = this.scene3d.getFPVLookHeading();
    this.pdr.triggerStep(multiplier, lookRad);
  }

  _toggleLiveFPVAutoWalk() {
    if (this.fpvState.autoWalkTimer) {
      this._stopLiveFPVAutoWalk();
      return;
    }
    this.el.btnFpvWalkHold.textContent = '⏹ 停步';
    this.el.btnFpvWalkHold.classList.add('active-pdr');
    this._stepInLiveFPV(1.6);
    this.fpvState.autoWalkTimer = setInterval(() => {
      if (!this.fpvState.active) {
        this._stopLiveFPVAutoWalk();
        return;
      }
      this._stepInLiveFPV(1.6);
    }, 260);
  }

  _stopLiveFPVAutoWalk() {
    if (this.fpvState.autoWalkTimer) {
      clearInterval(this.fpvState.autoWalkTimer);
      this.fpvState.autoWalkTimer = null;
    }
    if (this.el.btnFpvWalkHold) {
      this.el.btnFpvWalkHold.textContent = '▶ 行走';
      this.el.btnFpvWalkHold.classList.remove('active-pdr');
    }
  }

  _switchFloorInLiveFPV(floor) {
    if (!floor || !FLOOR_Y.hasOwnProperty(floor)) return;
    const hall = detectHallAtPosition(this.userPos.x, this.userPos.z, floor);
    const label = hall ? `${hall.name} (${floor})` : `实时位置 (${floor})`;
    this.userPos = {
      ...this.userPos,
      floor,
      hallId: hall?.id || null,
      label,
    };
    this.el.userFloorPills.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b.dataset.ufloor === floor);
    });
    this.el.navStartInput.value = label;
    this._syncFPVFloorPills(floor);

    const pitch = this.fpvState.sensorPitchEnabled && this.pdr.hasPitchSensor ? this.pdr.getPitchRad() : -0.06;
    this.scene3d.updateFPVPose({
      x: this.userPos.x,
      z: this.userPos.z,
      floor,
      heading: null,
      pitch,
    });
    this._refreshLiveFPVBanner();
    this._drawFPVMiniMap(this.userPos);
    if (!this.el.fpvNearbySheet.classList.contains('hidden')) {
      this._renderFPVNearbySheet();
    }
    this._showFPVToast(`↕️ 已切换至 ${floor}${hall ? ` · ${hall.name}` : ''}`);
  }

  _calibrateHeadingInLiveFPV() {
    if (!this.fpvState.active) return;
    const visualRad = this.scene3d.getFPVLookHeading();
    const lockedDeg = Math.round(this.pdr.calibrateHeadingToSceneRad(visualRad));
    this.scene3d.resetFPVLook();
    const pitch = this.fpvState.sensorPitchEnabled && this.pdr.hasPitchSensor ? this.pdr.getPitchRad() : -0.06;
    this.scene3d.updateFPVPose({
      x: this.userPos.x,
      z: this.userPos.z,
      floor: this.userPos.floor,
      heading: visualRad,
      pitch,
      instant: true,
    });
    this._refreshLiveFPVBanner();
    this._showFPVToast(`🧭 罗盘已对齐当前画面正前 (${lockedDeg}° ${this._degToCardinal(lockedDeg)})`);
  }

  _toggleFPVNearbySheet() {
    if (!this.fpvState.active) return;
    const willOpen = this.el.fpvNearbySheet.classList.contains('hidden');
    this.el.fpvNearbySheet.classList.toggle('hidden', !willOpen);
    this.el.btnFpvNearby.classList.toggle('active-pdr', willOpen);
    if (willOpen) {
      this._renderFPVNearbySheet();
    }
  }

  _navigateFromLiveFPV(target) {
    if (!target) return;
    this.el.fpvNearbySheet.classList.add('hidden');
    this.el.btnFpvNearby.classList.remove('active-pdr');
    this.el.navEndInput.value = target.label || '';
    this.navigateToTarget(target, false);
    if (this.activeRoute && this.activeRoute.segments?.length > 0) {
      this.startFPVGuidance(true);
      this._showFPVToast(`🧭 已规划路线 → ${target.label}（${this.activeRoute.totalDist}m）`);
    } else {
      // Blocked under current traffic control: exit FPV so user can see the 1-click unlock box cleanly
      this.stopFPVGuidance(false);
      this._switchTab('nav');
      this.el.sidebar.classList.add('open');
    }
  }

  _renderFPVNearbySheet() {
    const body = this.el.fpvNearbyBody;
    if (!body) return;
    const { x, z, floor } = this.userPos;

    // 1. Unvisited Checklist Booths sorted by distance
    const chkItems = [];
    for (const item of this.checklist) {
      if (item.done) continue;
      const target = item.pos || this.resolveQueryToTarget(item.code);
      if (!target) continue;
      const horiz = Math.hypot(target.x - x, target.z - z);
      const floorPenalty = target.floor === floor ? 0 : 35;
      chkItems.push({
        item,
        target,
        dist: Math.round(horiz),
        score: horiz + floorPenalty,
      });
    }
    chkItems.sort((a, b) => a.score - b.score);

    // 2. Official C109 Facilities & Landmarks (C109CtlgNotes.pdf P12–17, P22–26, P32–34)
    const facilityPoints = [
      { id: 'fac_wc_e12', name: '🚻 东1–3 画廊侧 1F 洗手间', floor: '1F', x: 352, z: 16, nodeId: 'e2_entry', note: '东1/东2/东3 画廊侧与南壁均设男女厕' },
      { id: 'fac_wc_e78', name: '🚻 东7/东8 Link Space 洗手间 & 🍼授乳室', floor: '1F', x: 634, z: 4, nodeId: 'link_space', note: '东7西端及 Link Space 两侧' },
      { id: 'fac_wc_west', name: '🚻 西中庭 1F 洗手间 / 储物柜 / 吸烟区', floor: '1F', x: 8, z: 112, nodeId: 'west_atrium_1f', note: '西1–2入口及西中庭北侧' },
      { id: 'fac_711', name: '🏪 7-Eleven / Tully\'s (8–19)', floor: '2F', x: -34, z: -48, nodeId: 'entrance_plaza', note: '入口广场2F西侧（东栋全家改修休止！）' },
      { id: 'fac_lawson_hall', name: '🏪 中央大厅 LAWSON / PRONTO / 🍼授乳室', floor: '2F', x: 28, z: -22, nodeId: 'entrance_hall', note: '中央入口大厅2F · ATM / 商务中心' },
      { id: 'fac_cafe_royal', name: '☕ カフェテラスロイヤル (10–16)', floor: '2F', x: -14, z: 96, nodeId: 'west_atrium_2f', note: '西中庭2F 咖啡简餐 (140席)' },
      ...LANDMARKS.map((lm) => ({
        id: lm.id,
        name: lm.name,
        floor: lm.floor,
        x: lm.x,
        z: lm.z,
        nodeId: lm.nodeId,
        note: lm.jpName,
      })),
    ]
      .map((f) => ({
        ...f,
        dist: Math.round(Math.hypot(f.x - x, f.z - z)),
        score: Math.hypot(f.x - x, f.z - z) + (f.floor === floor ? 0 : 40),
      }))
      .sort((a, b) => a.score - b.score)
      .slice(0, 8);

    // 3. Nearest currently restricted/closed Access Gates
    const nearGates = ACCESS_GATES
      .filter((g) => (this.gateStates[g.id] || 'open') !== 'open')
      .map((g) => ({
        gate: g,
        status: this.gateStates[g.id],
        dist: Math.round(Math.hypot(g.x - x, g.z - z)),
        score: Math.hypot(g.x - x, g.z - z) + (g.floor === floor ? 0 : 45),
      }))
      .sort((a, b) => a.score - b.score)
      .slice(0, 4);

    body.innerHTML = '';

    const addSection = (title, rows, renderRow) => {
      const sec = document.createElement('div');
      sec.className = 'fpv-nb-sec';
      const head = document.createElement('div');
      head.className = 'fpv-nb-sec-title';
      head.textContent = title;
      sec.appendChild(head);
      if (rows.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'fpv-nb-empty';
        empty.textContent = '暂无项目';
        sec.appendChild(empty);
      } else {
        for (const r of rows) sec.appendChild(renderRow(r));
      }
      body.appendChild(sec);
    };

    addSection(`⭐ 最近巡礼清单（未去 ${chkItems.length}）`, chkItems.slice(0, 4), (c) => {
      const row = document.createElement('div');
      row.className = 'fpv-nb-item';
      const dir = this._relativeDirLabel(c.target.x, c.target.z);
      row.innerHTML = `
        <div class="fpv-nb-info">
          <strong>${this._escHtml(c.item.code)}</strong>
          <small>${dir} · 约 ${c.dist}m · ${c.target.floor}${c.item.note ? ` · ${this._escHtml(c.item.note)}` : ''}</small>
        </div>
        <button class="fpv-nb-go">🧭 导航</button>
      `;
      row.querySelector('.fpv-nb-go').addEventListener('click', () => this._navigateFromLiveFPV(c.target));
      return row;
    });

    addSection('🚻 周边设施与现场地标', facilityPoints, (f) => {
      const row = document.createElement('div');
      row.className = 'fpv-nb-item';
      const dir = this._relativeDirLabel(f.x, f.z);
      row.innerHTML = `
        <div class="fpv-nb-info">
          <strong>${f.name}</strong>
          <small>${dir} · 约 ${f.dist}m · ${f.floor} · ${f.note}</small>
        </div>
        <button class="fpv-nb-go">🧭 导航</button>
      `;
      row.querySelector('.fpv-nb-go').addEventListener('click', () =>
        this._navigateFromLiveFPV({
          x: f.x,
          z: f.z,
          floor: f.floor,
          nodeId: f.nodeId || null,
          label: f.name,
        })
      );
      return row;
    });

    addSection('🚧 附近通行管制提醒', nearGates, (g) => {
      const row = document.createElement('div');
      row.className = 'fpv-nb-item warn';
      const dir = this._relativeDirLabel(g.gate.x, g.gate.z);
      row.innerHTML = `
        <div class="fpv-nb-info">
          <strong>${g.gate.name} (${g.gate.floor})</strong>
          <small>${dir} · 约 ${g.dist}m · ${this._formatGateStatusText(g.gate, g.status)}</small>
        </div>
      `;
      return row;
    });
  }

  _bookmarkCurrentSpotInFPV() {
    const { x, z, floor } = this.userPos;
    const hall = detectHallAtPosition(x, z, floor);
    const nearest = this._findNearestBoothAt(x, z, floor);
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    let spotName = hall ? `${hall.name}` : `会场位置 (${floor})`;
    if (hall && nearest && nearest.dist < 22) {
      const b = nearest.booth;
      spotName = b.boothType === 'corporate' ? `${hall.name} No.${b.code}` : `${hall.name} ${b.code}区附近`;
    }

    const code = `📌 ${spotName} (${hhmm})`;
    this.checklist.unshift({
      id: `spot_${Date.now()}`,
      code,
      note: `现场标记点 · ${floor}（可随时一键导航回此处）`,
      done: false,
      pos: { x, z, floor, hallId: hall?.id || null, label: code },
    });
    this._saveChecklist();
    this._renderChecklist();
    if (!this.el.fpvNearbySheet.classList.contains('hidden')) {
      this._renderFPVNearbySheet();
    }
    this._showFPVToast(`📌 已标记收藏：${spotName}（可在清单或「🔍 周边」导航返回）`);
  }

  startFPVGuidance(startInLiveSensor = false) {
    if (!this.activeRoute || !this.activeRoute.segments || this.activeRoute.segments.length === 0) return;
    this._stopWalkSimulation();
    this._stopLiveFPVAutoWalk();
    if (this.fpvState.rafId) {
      cancelAnimationFrame(this.fpvState.rafId);
      this.fpvState.rafId = null;
    }

    // Precompute cumulative distance table for segments
    const segs = this.activeRoute.segments;
    const cumDists = [0];
    let acc = 0;
    for (const s of segs) {
      acc += Math.max(0.5, s.dist);
      cumDists.push(acc);
    }

    this.fpvState.active = true;
    this.fpvState.freeRoam = false;
    this.fpvState.pdrDriven = !!startInLiveSensor;
    this.fpvState.playing = !startInLiveSensor;
    this.fpvState.dist = 0;
    this.fpvState.totalDist = acc;
    this.fpvState.cumDists = cumDists;
    this.fpvState.lastTs = performance.now();

    document.body.classList.add('fpv-active');
    this.el.fpvHud.classList.remove('hidden');
    this.el.fpvRouteRow.classList.remove('hidden');
    this.el.fpvSensorRow.classList.toggle('hidden', !startInLiveSensor);
    this.el.fpvNearbySheet.classList.add('hidden');
    this.el.btnFpvNearby.classList.remove('active-pdr');
    this.el.btnFpvPdrMode.classList.toggle('active-pdr', !!startInLiveSensor);
    this.el.btnFpvPitchToggle.classList.toggle('active-pdr', this.fpvState.sensorPitchEnabled);
    this.el.sidebar.classList.remove('open');
    this.el.btnFpvPlay.textContent = startInLiveSensor ? '▶ 自动播放' : '⏸ 暂停';

    const initPose = this._sampleRoutePose(0);
    this._syncFPVFloorPills(initPose.floor);
    this.scene3d.enterFPV({
      x: initPose.x,
      z: initPose.z,
      floor: initPose.floor,
      heading: initPose.heading,
      pitch: initPose.pitch,
    });
    this._applyFPVAtDistance(0, true);
    if (startInLiveSensor) {
      this._alignPDRHeadingToRoute();
      this._requestScreenWakeLock();
    }

    const speeds = [8, 16, 30];
    const loop = (now) => {
      if (!this.fpvState.active || this.fpvState.freeRoam) return;
      const dt = Math.min(0.1, (now - this.fpvState.lastTs) / 1000);
      this.fpvState.lastTs = now;

      if (this.fpvState.playing) {
        const speed = speeds[this.fpvState.speedIdx] || 16;
        this.fpvState.dist += speed * dt;
        if (this.fpvState.dist >= this.fpvState.totalDist) {
          this.fpvState.dist = this.fpvState.totalDist;
          this.fpvState.playing = false;
          this.el.btnFpvPlay.textContent = '↻ 重播';
        }
        this._applyFPVAtDistance(this.fpvState.dist, false);
      } else {
        // Keep radar mini-map view cone live while user looks around or walks via sensor!
        const pose = this.fpvState.pdrDriven
          ? { x: this.userPos.x, z: this.userPos.z, floor: this.userPos.floor }
          : this._sampleRoutePose(this.fpvState.dist);
        this._drawFPVMiniMap(pose);
      }

      this.fpvState.rafId = requestAnimationFrame(loop);
    };
    this.fpvState.rafId = requestAnimationFrame(loop);
  }

  stopFPVGuidance(restoreCamera = true) {
    if (!this.fpvState.active) return;
    this._stopLiveFPVAutoWalk();
    this._releaseScreenWakeLock();
    this.fpvState.active = false;
    this.fpvState.freeRoam = false;
    this.fpvState.playing = false;
    this.fpvState.pdrDriven = false;
    this.el.btnFpvPdrMode?.classList.remove('active-pdr');
    this.el.fpvNearbySheet?.classList.add('hidden');
    this.el.btnFpvNearby?.classList.remove('active-pdr');
    if (this.fpvState.rafId) {
      cancelAnimationFrame(this.fpvState.rafId);
      this.fpvState.rafId = null;
    }
    document.body.classList.remove('fpv-active');
    this.el.fpvHud.classList.add('hidden');
    this.scene3d.exitFPV(restoreCamera);
  }

  _toggleFPVPlay() {
    if (!this.fpvState.active || this.fpvState.freeRoam) return;
    if (this.fpvState.pdrDriven) {
      this._stopLiveFPVAutoWalk();
      this.fpvState.pdrDriven = false;
      this.el.btnFpvPdrMode.classList.remove('active-pdr');
      this.el.fpvSensorRow.classList.add('hidden');
      this.fpvState.playing = true;
      this.el.btnFpvPlay.textContent = '⏸ 暂停';
      return;
    }
    if (this.fpvState.dist >= this.fpvState.totalDist - 0.5) {
      this.fpvState.dist = 0;
      this.fpvState.playing = true;
      this.el.btnFpvPlay.textContent = '⏸ 暂停';
      this._applyFPVAtDistance(0, true);
      return;
    }
    this.fpvState.playing = !this.fpvState.playing;
    this.el.btnFpvPlay.textContent = this.fpvState.playing ? '⏸ 暂停' : '▶ 继续';
  }

  _cycleFPVSpeed() {
    const labels = ['1x 步速', '2x 快走', '4x 预览'];
    this.fpvState.speedIdx = (this.fpvState.speedIdx + 1) % labels.length;
    this.el.btnFpvSpeed.textContent = labels[this.fpvState.speedIdx];
  }

  _jumpFPVSegment(delta) {
    if (!this.fpvState.active) return;
    const cum = this.fpvState.cumDists;
    let curIdx = 0;
    for (let i = 0; i < cum.length - 1; i++) {
      if (this.fpvState.dist >= cum[i] - 0.1) curIdx = i;
    }
    const targetIdx = Math.max(0, Math.min(cum.length - 1, curIdx + delta));
    this.fpvState.dist = cum[targetIdx];
    this.scene3d.resetFPVLook();
    this._applyFPVAtDistance(this.fpvState.dist, true);
  }

  _samplePointAtDistance(s) {
    const segs = this.activeRoute.segments;
    const cum = this.fpvState.cumDists;
    const clamped = Math.max(0, Math.min(this.fpvState.totalDist, s));

    let segIdx = segs.length - 1;
    for (let i = 0; i < segs.length; i++) {
      if (clamped <= cum[i + 1] + 1e-4) {
        segIdx = i;
        break;
      }
    }

    const seg = segs[segIdx];
    const segLen = Math.max(0.5, cum[segIdx + 1] - cum[segIdx]);
    const frac = Math.max(0, Math.min(1, (clamped - cum[segIdx]) / segLen));

    const y0 = FLOOR_Y[seg.from.floor] ?? 0;
    const y1 = FLOOR_Y[seg.to.floor] ?? 0;
    return {
      segIdx,
      seg,
      frac,
      segRemaining: Math.max(0, cum[segIdx + 1] - clamped),
      x: seg.from.x + (seg.to.x - seg.from.x) * frac,
      y: y0 + (y1 - y0) * frac,
      z: seg.from.z + (seg.to.z - seg.from.z) * frac,
      floor: frac < 0.5 ? seg.from.floor : seg.to.floor,
    };
  }

  _sampleRoutePose(s) {
    const p = this._samplePointAtDistance(s);
    const lookAheadDist = Math.min(this.fpvState.totalDist, s + 9.5);
    let ahead = this._samplePointAtDistance(lookAheadDist);

    // If right at the end, keep final segment's arrival heading
    let dx = ahead.x - p.x;
    let dy = ahead.y - p.y;
    let dz = ahead.z - p.z;
    if (Math.hypot(dx, dz) < 0.5) {
      dx = p.seg.to.x - p.seg.from.x;
      dy = (FLOOR_Y[p.seg.to.floor] ?? 0) - (FLOOR_Y[p.seg.from.floor] ?? 0);
      dz = p.seg.to.z - p.seg.from.z;
    }

    const horiz = Math.max(0.5, Math.hypot(dx, dz));
    const heading = Math.atan2(dz, dx);
    const slopePitch = Math.atan2(dy, horiz);
    const pitch = Math.max(-0.42, Math.min(0.38, slopePitch - 0.06));
    return { ...p, heading, pitch };
  }

  _getRealWorldLandmarkCue(cur, next) {
    const toId = cur.to.id || '';
    const fromId = cur.from.id || '';
    const hallId = cur.to.hallId || cur.from.hallId || '';

    if (cur.mode === 'crosswalk' || toId.includes('road_cross') || fromId.includes('road_cross') || toId === 'w1_outer_walk' || toId === 'e1_west_outer' || toId === 'e1_west_gate') {
      return '🚦 现场参照：走出西1馆外周 1F，经 2F 北连廊下方东西栋间公道红绿灯斑马线（横断歩道）直达东1馆西口，注意车辆与警备员引导';
    }
    if (toId === 'plaza_south_deck' || fromId === 'plaza_south_deck' || toId === 'event_plaza_walk') {
      return '👀 现场参照：入口广场西侧红柄巨锯雕塑 & 7-Eleven/Tully\'s 旁进入南展示栋 2F 高架天桥';
    }
    if (toId === 'entrance_hall' || fromId === 'entrance_hall') {
      return '👀 现场参照：逆金字塔正下方 2F「灰大玉」、LAWSON / PRONTO 与授乳室，抬头看蓝色分流吊牌';
    }
    if (toId === 'garden_cosplay' || fromId === 'garden_cosplay') {
      return '👀 现场参照：会议栋 1F 北侧室外「庭园 Cosplay 区 (10:30–16:30)」与北连廊 1F 星巴克餐厅街';
    }
    if (toId === 'tft_west' || fromId === 'tft_west') {
      return '👀 现场参照：海鸥线东京Big Sight站西侧天桥直通 TFT 西馆 2F（Hall 500/1000 更衣室与寄存处）';
    }
    if (cur.mode === 'moving_walk' || toId.includes('north_concourse') || toId.includes('galleria')) {
      return '👀 现场参照：沿 2F 自动步道直行经「赤大玉」；东4–6与东栋全家/Royal/C&C 改修闭馆休止';
    }
    if (toId.startsWith('west_atrium') || toId.startsWith('west_1f_esc') || toId.startsWith('west_2f_esc') || toId === 'south_concourse') {
      return '👀 现场参照：西展示栋挑高中庭「青大玉 (蓝大玉)」、失物一斉返却窗口与 2F カフェテラスロイヤル';
    }
    if (toId.startsWith('west_4f') || fromId.startsWith('west_4f')) {
      return '👀 现场参照：西展示栋 4F 企业馆大厅（上4F走东侧EX阶梯，下1F走西侧中庭内部扶梯）';
    }
    if (toId.startsWith('south_2f')) {
      return '👀 现场参照：南展示栋 2F 连廊大厅（设南1馆2F救护室、LAWSON与婴儿护理室；下1F社团 / 上4F企业）';
    }
    if (toId.startsWith('south_4f')) {
      return '👀 现场参照：沿南展示栋 4F 外廊直行，留意粉色「南3/南4ホール」门头牌与 FOOD SQUARE 餐厅';
    }
    if (toId.includes('link_space') || toId.includes('e7_') || toId.includes('e8_')) {
      return '👀 现场参照：东画廊尽头连廊 → Link Space (授乳室) 分岔大厅（左进东7 W–N/M–B，右进东8 Cosplay）';
    }
    if (hallId && HALL_BY_ID[hallId]) {
      const h = HALL_BY_ID[hallId];
      if (h.type === 'corporate') {
        return `👀 现场参照：已进入「${h.jpName}」4F，沿展位间主过道核对墙面 No.编号与企业大招牌`;
      }
      return `👀 现场参照：已进入「${h.jpName}」1F，沿主通道核对岛摊端头字母/假名立牌 (${h.blockRange})`;
    }
    return next ? `下一步：前往 ${next.to.label} (${next.to.floor})` : `目标就在前方：${cur.to.label}`;
  }

  _computeTurnBadge(segIdx, segRemaining) {
    const segs = this.activeRoute.segments;
    const cur = segs[segIdx];
    const next = segs[segIdx + 1];

    if (this.fpvState.dist >= this.fpvState.totalDist - 1.5) {
      return {
        icon: '🏁',
        distLabel: '已抵达目标',
        mainText: `到达：${cur.to.label}`,
        subText: `${cur.to.floor} · 拖动画面可 360° 核对周围摊位立牌与门头`,
      };
    }

    const landmarkCue = this._getRealWorldLandmarkCue(cur, next);

    if (cur.from.floor !== cur.to.floor) {
      const up = (FLOOR_Y[cur.to.floor] ?? 0) > (FLOOR_Y[cur.from.floor] ?? 0);
      return {
        icon: up ? '🔼' : '🔽',
        distLabel: `${cur.from.floor} → ${cur.to.floor}`,
        mainText: `乘扶梯/电梯${up ? '上至' : '下至'} ${cur.to.floor} · ${cur.to.label}`,
        subText: landmarkCue,
      };
    }

    // Compute horizontal turn direction into the next segment when approaching a corner (<26m)
    let icon = cur.mode === 'crosswalk' ? '🚦' : cur.mode === 'moving_walk' ? '⏩' : cur.mode === 'bridge' ? '🌉' : '⬆️';
    let turnHint = cur.mode === 'crosswalk' ? '经斑马线过马路' : cur.mode === 'moving_walk' ? '沿自动步道直行' : '沿通道直行';
    if (next && segRemaining < 26) {
      if (next.from.floor !== next.to.floor) {
        const up = (FLOOR_Y[next.to.floor] ?? 0) > (FLOOR_Y[next.from.floor] ?? 0);
        icon = up ? '🔼' : '🔽';
        turnHint = `前方准备乘扶梯${up ? '上至' : '下至'} ${next.to.floor}`;
      } else {
        const v1x = cur.to.x - cur.from.x;
        const v1z = cur.to.z - cur.from.z;
        const v2x = next.to.x - next.from.x;
        const v2z = next.to.z - next.from.z;
        const len1 = Math.hypot(v1x, v1z) || 1;
        const len2 = Math.hypot(v2x, v2z) || 1;
        const cross = (v1x * v2z - v1z * v2x) / (len1 * len2);
        const dot = (v1x * v2x + v1z * v2z) / (len1 * len2);
        if (dot < 0.72) {
          // In Three.js XZ plane (+X right, +Z down on top-down map), positive cross = right turn!
          if (cross > 0.25) {
            icon = '➡️';
            turnHint = '前方右转';
          } else if (cross < -0.25) {
            icon = '⬅️';
            turnHint = '前方左转';
          }
        }
      }
    }

    const jp = cur.to.jp ? ` (${cur.to.jp})` : '';
    return {
      icon,
      distLabel: `前方 ${Math.max(1, Math.round(segRemaining))} m`,
      mainText: `${turnHint} → ${cur.to.label}${jp}`,
      subText: landmarkCue,
    };
  }

  _applyFPVAtDistance(dist, instant = false) {
    const pose = this._sampleRoutePose(dist);
    this.scene3d.updateFPVPose({
      x: pose.x,
      y: pose.y,
      z: pose.z,
      floor: pose.floor,
      heading: pose.heading,
      pitch: pose.pitch,
      instant,
    });

    // Update AR Turn-by-Turn Banner
    const turn = this._computeTurnBadge(pose.segIdx, pose.segRemaining);
    const remDist = Math.max(0, Math.round(this.fpvState.totalDist - dist));
    const remMin = Math.max(1, Math.round(remDist / 75));

    this.el.fpvTurnIcon.textContent = turn.icon;
    this.el.fpvFloorPill.textContent = pose.floor;
    this.el.fpvMinimapFloor.textContent = pose.floor;
    this.el.fpvSegDist.textContent = turn.distLabel;
    this.el.fpvRemMeta.textContent = remDist > 0 ? `全程剩余 ${remDist} m · 约 ${remMin} 分` : '导航完成';
    this.el.fpvTurnText.textContent = turn.mainText;
    this.el.fpvTurnSub.textContent = turn.subText;

    // Update scrubber & progress meters
    const frac = this.fpvState.totalDist > 0 ? dist / this.fpvState.totalDist : 1;
    this.el.fpvScrubber.value = Math.round(frac * 1000);
    this.el.fpvProgressLbl.textContent = `${Math.round(dist)} / ${Math.round(this.fpvState.totalDist)} m`;

    this._drawFPVMiniMap(pose);
  }

  _drawFPVMiniMap(pose) {
    const canvas = this.el.fpvMinimap;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, W, H);

    // Map world bounds (X: -210..730, Z: -140..335) cleanly onto mini-map canvas
    const minX = -210;
    const maxX = 730;
    const minZ = -140;
    const maxZ = 335;
    const sx = (x) => ((x - minX) / (maxX - minX)) * (W - 24) + 12;
    const sy = (z) => ((z - minZ) / (maxZ - minZ)) * (H - 20) + 10;

    // Draw Conference Tower + Key Skybridges
    ctx.fillStyle = '#475569';
    ctx.fillRect(sx(-44), sy(-38), sx(44) - sx(-44), sy(38) - sy(-38));
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx(-36), sy(-66));
    ctx.lineTo(sx(-96), sy(58));
    ctx.lineTo(sx(-100), sy(184));
    ctx.moveTo(sx(8), sy(112));
    ctx.lineTo(sx(-99), sy(112));
    ctx.stroke();

    // Draw Galleria strip
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.fillRect(sx(45), sy(-12), sx(540) - sx(45), sy(12) - sy(-12));

    // Draw Halls (highlight current floor halls + crisp hall labels!)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const h of HALLS) {
      if (h.id === 'rooftop') continue;
      const isCurFloor = h.floor === pose.floor;
      ctx.fillStyle = h.status === 'closed'
        ? 'rgba(100, 116, 139, 0.35)'
        : isCurFloor
          ? `${h.accent}66`
          : `${h.accent}24`;
      ctx.strokeStyle = h.status === 'closed' ? '#eab308' : isCurFloor ? h.accent : 'rgba(148,163,184,0.3)';
      ctx.lineWidth = isCurFloor ? 1.8 : 1;
      const rx = sx(h.x - h.w / 2);
      const ry = sy(h.z - h.d / 2);
      const rw = sx(h.x + h.w / 2) - rx;
      const rh = sy(h.z + h.d / 2) - ry;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);

      if (isCurFloor || h.wing === 'east' || h.wing === 'east_new') {
        const shortName = h.name.replace(/\s*\(.*\)/g, '');
        ctx.fillStyle = h.status === 'closed' ? '#fde047' : '#e2e8f0';
        ctx.font = '700 10px "Noto Sans SC", sans-serif';
        ctx.fillText(shortName, rx + rw / 2, ry + rh / 2);
      }
    }

    // Draw Conference Tower label & iconic Big Spheres (灰/赤/青大玉) as map anchors
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 10px "Noto Sans SC", sans-serif';
    ctx.fillText('会议栋', sx(0), sy(0));
    const sphereDots = [
      { x: 0, z: 0, c: '#94a3b8' },
      { x: 245, z: 0, c: '#ef4444' },
      { x: 8, z: 145, c: '#3b82f6' },
    ];
    for (const sd of sphereDots) {
      ctx.fillStyle = sd.c;
      ctx.beginPath();
      ctx.arc(sx(sd.x), sy(sd.z), 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw active route polyline
    if (this.activeRoute && this.activeRoute.points.length >= 2) {
      ctx.beginPath();
      this.activeRoute.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(sx(pt.x), sy(pt.z));
        else ctx.lineTo(sx(pt.x), sy(pt.z));
      });
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 3.5;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Destination red pin dot
      const endPt = this.activeRoute.points[this.activeRoute.points.length - 1];
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(sx(endPt.x), sy(endPt.z), 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Draw live FPV user dot + rotating view-cone!
    const ux = sx(pose.x);
    const uy = sy(pose.z);
    const lookAngle = this.scene3d.getFPVLookHeading();

    ctx.save();
    ctx.translate(ux, uy);
    ctx.rotate(lookAngle);
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.72)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0.02)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 34, -0.52, 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#3b82f6';
    ctx.beginPath();
    ctx.arc(ux, uy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  /**
   * Simulate live walking along the 3D multi-floor A* path so user can preview navigation right now!
   */
  _toggleWalkSimulation() {
    if (this.simTimer) {
      this._stopWalkSimulation();
      return;
    }
    if (!this.activeRoute || this.activeRoute.segments.length === 0) return;

    this.el.btnSimWalk.textContent = '⏹ 停止模拟';
    this.scene3d.setFollowCamera(true);
    this.el.btnFollowCam.classList.add('active');
    this.el.sidebar.classList.remove('open');

    const segs = this.activeRoute.segments;
    let segIdx = 0;
    let segDist = 0;
    const speedMetersPerSec = 28; // brisk demo preview speed!
    let lastTs = performance.now();

    const step = (now) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      segDist += speedMetersPerSec * dt;

      while (segIdx < segs.length && segDist >= Math.max(1, segs[segIdx].dist)) {
        segDist -= Math.max(1, segs[segIdx].dist);
        segIdx++;
      }

      if (segIdx >= segs.length) {
        const endPt = this.activeRoute.points[this.activeRoute.points.length - 1];
        this.userPos = { ...this.userPos, x: endPt.x, z: endPt.z, floor: endPt.floor };
        this._syncUserFloorUI(endPt.floor);
        this.scene3d.setUserPosition({ x: endPt.x, z: endPt.z, floor: endPt.floor, accuracy: 5, visible: true });
        this._flashGpsStatus('sim', `🏁 模拟导航已抵达：${endPt.label}`);
        this._showMapToast(`🏁 模拟导航已抵达：${endPt.label}`, 4000);
        this._stopWalkSimulation();
        return;
      }

      const cur = segs[segIdx];
      const frac = Math.min(1, segDist / Math.max(1, cur.dist));
      const x = cur.from.x + (cur.to.x - cur.from.x) * frac;
      const z = cur.from.z + (cur.to.z - cur.from.z) * frac;
      const floor = frac < 0.5 ? cur.from.floor : cur.to.floor;
      const heading = Math.atan2(cur.to.z - cur.from.z, cur.to.x - cur.from.x);

      this.scene3d.setUserPosition({ x, z, floor, accuracy: 5, heading, visible: true });
      this._flashGpsStatus('sim', `🚶 模拟行进中 (${floor}) → ${cur.to.label}`);
      this.simTimer = requestAnimationFrame(step);
    };

    this.simTimer = requestAnimationFrame(step);
  }

  _stopWalkSimulation() {
    if (this.simTimer) {
      cancelAnimationFrame(this.simTimer);
      this.simTimer = null;
    }
    this.el.btnSimWalk.textContent = '▶ 俯视模拟行走';
  }

  // ==================== PERSONAL BOOTH CHECKLIST ====================

  _normalizeChecklistKey(rawCode) {
    const clean = String(rawCode || '').normalize('NFKC').trim();
    if (!clean) return '';
    // 0. On-site markers ("📌 西4馆 No.1351 (14:05)") are places of their own, not the booth they mention
    if (clean.startsWith('📌')) return clean;
    // 1. Circle space canonical key (e.g. "東1 ア-05a" === "东1馆 ア-05a")
    const circleParsed = this._parseCircleQuery(clean);
    if (circleParsed) {
      if (circleParsed.kind === 'space') {
        return `space:${circleParsed.hallId}:${circleParsed.booth.code}:${circleParsed.spaceNum}:${circleParsed.ab || ''}`;
      }
      if (circleParsed.booth) {
        return `block:${circleParsed.hallId}:${circleParsed.booth.code}`;
      }
    }
    // 2. Corporate booth canonical key (e.g. "1111" === "西3馆 No.1111 Yostar")
    const corpMatch = clean.match(/(?:^|[^\d])(\d{3,4})(?:[^\d]|$)/);
    if (corpMatch) {
      const corp = CORPORATE_BOOTHS.find((c) => c.code === corpMatch[1]);
      if (corp) return `corp:${corp.code}`;
    }
    return clean.toLowerCase().replace(/\s+/g, ' ');
  }

  _findChecklistIndex(code) {
    const key = this._normalizeChecklistKey(code);
    if (!key) return -1;
    return this.checklist.findIndex((item) => this._normalizeChecklistKey(item.code) === key);
  }

  _isInChecklist(code) {
    return this._findChecklistIndex(code) !== -1;
  }

  _syncAllStarButtons() {
    document.querySelectorAll('.circle-star-btn[data-chk-code]').forEach((btn) => {
      const saved = this._isInChecklist(btn.dataset.chkCode);
      btn.classList.toggle('saved', saved);
      btn.textContent = saved ? '★' : '☆';
      btn.title = saved ? '已在巡礼清单（点击取消收藏）' : '加入巡礼清单';
    });
    this._syncInspectorSaveBtn();
  }

  _syncInspectorSaveBtn() {
    // A long card scrolls: start at its top for a new item, stay put when the same item is redrawn
    if (this._inspScrollItem !== this.inspectedItem?.data) {
      this._inspScrollItem = this.inspectedItem?.data;
      this.el.inspBody.scrollTop = 0;
    }
    const btn = document.getElementById('btn-insp-save');
    if (!btn) return;
    const t = this.inspectedItem ? (this.inspectedItem.exactTarget || this.inspectedItem.navTarget) : null;
    const saved = t ? this._isInChecklist(t.label) : false;
    btn.classList.toggle('saved', saved);
    btn.textContent = saved ? '★ 已收藏' : '☆ 收藏';
    btn.title = saved ? '已在巡礼清单（再次点击取消收藏）' : '加入巡礼清单';
  }

  _loadChecklist() {
    try {
      const del = JSON.parse(localStorage.getItem(CHECKLIST_DELETED_KEY) || '{}');
      this.checklistDeleted = del && typeof del === 'object' && !Array.isArray(del) ? del : {};
    } catch (_) {
      this.checklistDeleted = {};
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          // Auto-deduplicate any previously saved duplicate items cleanly
          const seen = new Set();
          const deduped = [];
          for (const it of parsed) {
            const k = this._normalizeChecklistKey(it?.code);
            if (!k || seen.has(k)) continue;
            seen.add(k);
            deduped.push(it);
          }
          if (deduped.length !== parsed.length) {
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(deduped)); } catch (_) {}
          }
          return deduped;
        }
      }
    } catch (_) {}
    // Default helpful sample items for C109
    return [
      { id: 's1', code: '東1 ア-05a', note: '1日目 蔚蓝档案大手壁摊 (示例)', done: false },
      { id: 's2', code: '1111', note: '西3馆 Yostar 企业摊', done: false },
      { id: 's3', code: '2621', note: '南4馆 崩铁&绝区零 展示展台', done: false },
    ];
  }

  /** Save after a change made on this device: stamps what changed so that backups and syncs know which version is newer */
  _saveChecklist() {
    const now = Date.now();
    const before = this._checklistSaved;
    const seen = new Set();
    let changed = false;
    for (const item of this.checklist) {
      const key = this._normalizeChecklistKey(item.code);
      seen.add(key);
      const old = before.get(key);
      if (old && old.sig === this._checklistSig(item)) continue;
      item.t = Math.max(now, (item.t || 0) + 1, (this.checklistDeleted[key] || 0) + 1);
      delete this.checklistDeleted[key];
      changed = true;
    }
    for (const [key, old] of before) {
      if (seen.has(key)) continue;
      this.checklistDeleted[key] = Math.max(now, old.t + 1);
      changed = true;
    }
    this._storeChecklist();
    if (changed) this.tracker.noteFavouritesChanged();
  }

  _checklistSig(item) {
    return `${item.done ? 1 : 0}|${item.note || ''}`;
  }

  _snapshotChecklist() {
    this._checklistSaved = new Map(
      this.checklist.map((it) => [this._normalizeChecklistKey(it.code), { sig: this._checklistSig(it), t: it.t || 0 }])
    );
  }

  _storeChecklist() {
    this._snapshotChecklist();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.checklist));
      localStorage.setItem(CHECKLIST_DELETED_KEY, JSON.stringify(this.checklistDeleted));
    } catch (_) {}
  }

  // ---------- favourites in backups (JSON / recovery link) and Gist sync ----------

  _isUntouchedSample(item) {
    return /^s[123]$/.test(item.id) && !item.t && !item.done;
  }

  _planStopNote(stop) {
    return `[${stop.badge}] ${stop.title}${stop.price ? ` · ${stop.price}` : ''}`;
  }

  /** Short form for the recovery link: [code, done, time, note | day number of the plan the note comes from, position?] */
  _exportChecklistCompact() {
    return this.checklist.map((item) => {
      const day = [1, 2, 3].find((d) =>
        (getDayPlan(d)?.stops || []).some((s) => s.code === item.code && this._planStopNote(s) === item.note)
      );
      const row = [item.code, item.done ? 1 : 0, (item.t || 0).toString(36), day || item.note || ''];
      if (item.pos && !day) {
        const { x, z, floor, hallId } = item.pos;
        row.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10, floor, hallId || '']);
      }
      if (this._isUntouchedSample(item)) row[2] = item.id;
      return row;
    });
  }

  _readChecklistBackup(raw) {
    if (Array.isArray(raw?.checklist)) return { items: raw.checklist, deleted: raw.checklistDeleted };
    if (!Array.isArray(raw?.c)) return null;
    const items = raw.c.filter(Array.isArray).map(([code, done, t36, note, pos]) => {
      const sample = /^s[123]$/.test(t36) ? t36 : null;
      const item = { id: sample, code, done: !!done, t: sample ? 0 : parseInt(t36, 36), note };
      if (typeof note === 'number') {
        const stop = (getDayPlan(note)?.stops || []).find((s) => s.code === code);
        item.note = stop ? this._planStopNote(stop) : '';
        item.pos = stop?.navTarget || null;
      } else if (Array.isArray(pos)) {
        item.pos = { x: pos[0], z: pos[1], floor: pos[2], hallId: pos[3] };
      }
      return item;
    });
    return { items, deleted: null };
  }

  /** Backups can come from a link someone else made: keep known fields only, and no characters that could form HTML */
  _cleanChecklistItem(it) {
    if (!it || typeof it !== 'object') return null;
    const text = (v, max) =>
      (typeof v === 'string' ? v : '')
        .replace(/[<>"]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0))
        .slice(0, max)
        .trim();
    const code = text(it.code, 120);
    if (!code) return null;
    const out = { id: text(it.id, 40), code, note: text(it.note, 400), done: it.done === true };
    const t = Number(it.t);
    if (Number.isFinite(t) && t > 0) out.t = t;
    const p = it.pos;
    if (p && Number.isFinite(p.x) && Number.isFinite(p.z) && typeof FLOOR_Y[p.floor] === 'number') {
      out.pos = {
        x: p.x,
        z: p.z,
        floor: p.floor,
        hallId: HALL_BY_ID[p.hallId]?.id === p.hallId ? p.hallId || null : null,
        label: text(p.label, 160) || code,
      };
      if (p.subtitle) out.pos.subtitle = text(p.subtitle, 200);
      if (typeof p.nodeId === 'string' && NAV_NODES[p.nodeId]?.floor) out.pos.nodeId = p.nodeId;
    }
    return out;
  }

  /** Merge favourites from a backup or another device: per booth, the latest change (or deletion) wins */
  _mergeChecklist(raw) {
    const incoming = this._readChecklistBackup(raw);
    if (!incoming) return { total: this.checklist.length, kept: 0 };

    // A new device still showing the three built-in samples takes over the backed-up list as it is
    const fresh = this.checklist.length === 3 && this.checklist.every((it) => this._isUntouchedSample(it));
    if (fresh) this.checklist = [];
    const byKey = new Map(this.checklist.map((it) => [this._normalizeChecklistKey(it.code), it]));
    const ids = new Set(this.checklist.map((it) => it.id));
    let kept = 0;

    for (const rawItem of incoming.items.slice(0, 1000)) {
      const it = this._cleanChecklistItem(rawItem);
      if (!it) continue;
      const key = this._normalizeChecklistKey(it.code);
      const mine = byKey.get(key);
      const t = it.t || 0;
      if (mine) {
        if (t > (mine.t || 0)) {
          mine.done = it.done;
          mine.note = it.note;
          mine.t = t;
        } else if (t === (mine.t || 0)) {
          mine.done = mine.done || it.done;
        } else if (mine.done !== it.done) {
          kept++;
        }
        continue;
      }
      if (!fresh && this._isUntouchedSample(it)) continue;
      if (this.checklistDeleted[key] && this.checklistDeleted[key] >= t) {
        kept++;
        continue;
      }
      delete this.checklistDeleted[key];
      if (!it.id || ids.has(it.id)) it.id = `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      ids.add(it.id);
      byKey.set(key, it);
      this.checklist.push(it);
    }

    for (const [key, value] of Object.entries(incoming.deleted || {})) {
      const ts = Number(value) || 0;
      const mine = byKey.get(key);
      if (ts <= (this.checklistDeleted[key] || 0) || (mine && (mine.t || 0) >= ts)) continue;
      if (mine) this.checklist = this.checklist.filter((it) => it !== mine);
      this.checklistDeleted[key] = ts;
    }

    this._storeChecklist();
    if (this.el) this._renderChecklist();
    return { total: this.checklist.length, kept };
  }

  _addChecklistItem(code, note = '') {
    const idx = this._findChecklistIndex(code);
    if (idx !== -1) {
      // Already exists: never create a duplicate; enrich note if newly provided
      if (note && !this.checklist[idx].note) {
        this.checklist[idx].note = note;
      }
      this._saveChecklist();
      this._renderChecklist();
      return false;
    }
    this.checklist.unshift({
      id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      code,
      note,
      done: false,
    });
    this._saveChecklist();
    this._renderChecklist();
    return true;
  }

  _toggleChecklistItem(code, note = '') {
    const idx = this._findChecklistIndex(code);
    if (idx !== -1) {
      this.checklist.splice(idx, 1);
      this._saveChecklist();
      this._renderChecklist();
      return false;
    }
    return this._addChecklistItem(code, note);
  }

  _renderChecklist() {
    const remaining = this.checklist.filter((c) => !c.done).length;
    this.el.checklistCount.textContent = remaining;
    this._syncAllStarButtons();
    const box = this.el.checklistItems;
    box.innerHTML = '';

    if (this.checklist.length === 0) {
      box.innerHTML = `<div style="text-align:center;color:var(--text-muted);font-size:12px;padding:18px 0">暂无收藏摊位，可点击地图摊位收藏或手动输入摊位号。</div>`;
      return;
    }

    for (const item of this.checklist) {
      const row = document.createElement('div');
      row.className = `chk-card ${item.done ? 'done' : ''}`;
      row.innerHTML = `
        <input type="checkbox" ${item.done ? 'checked' : ''} />
        <div class="chk-info">
          <strong>${this._escHtml(item.code)}</strong>
          <small>${this._escHtml(item.note || '点击定位并导航')}</small>
        </div>
        <button class="btn-secondary compact nav-one" title="导航到此摊位">🧭</button>
        <button class="btn-ghost compact del-one" title="删除">✕</button>
      `;

      row.querySelector('input').addEventListener('change', (e) => {
        item.done = e.target.checked;
        this._saveChecklist();
        this._renderChecklist();
      });

      row.querySelector('.chk-info').addEventListener('click', () => {
        const t = item.pos || this.resolveQueryToTarget(item.code);
        if (t) {
          if (item.pos) {
            this._ensureFloorVisible(t.floor);
            this.scene3d.focusPoint(t.x, t.z, t.floor, 64);
          } else {
            this._selectResolvedTarget(t, true);
          }
          this.el.sidebar.classList.remove('open');
        } else if (this._boothInputWarning(item.code)) {
          alert(this._boothInputWarning(item.code));
        }
      });

      row.querySelector('.nav-one').addEventListener('click', () => {
        const t = item.pos || this.resolveQueryToTarget(item.code);
        if (t) {
          this._switchTab('nav');
          this.el.navEndInput.value = item.code;
          this.navigateToTarget(t);
        } else if (this._boothInputWarning(item.code)) {
          alert(this._boothInputWarning(item.code));
        }
      });

      row.querySelector('.del-one').addEventListener('click', () => {
        this.checklist = this.checklist.filter((x) => x.id !== item.id);
        this._saveChecklist();
        this._renderChecklist();
      });

      box.appendChild(row);
    }
  }

  // ==================== IMPORTED MULTI-STAGE DAY ROUTE CONTROLLER ====================

  _togglePlanStopDone(stop, isDone, day = this.currentDay) {
    if (!stop) return;
    if (isDone && stop.corpCode && typeof stop.x === 'number') {
      this.lastCheckedCorpPos = {
        x: stop.x,
        z: stop.z,
        floor: '4F',
        hallId: stop.hallId || null,
        label: `${stop.code} ${stop.shortTitle || stop.title || ''}`,
      };
    }
    this.tracker.setPlanStopDone(stop, isDone, day);
  }

  _syncDayPlan3D() {
    const plan = getDayPlan(this.currentDay);
    if (!plan) {
      this.lastPlanRouteStats = { totalDist: 0, normalMin: 0, crowdMin: 0 };
      this.scene3d.clearPlanOverlay();
      return;
    }
    const routePack = buildDayPlanRouteLegs(plan, this.planPhaseFilter, this.gateStates);
    this.lastPlanRouteStats = {
      totalDist: routePack.totalDist,
      normalMin: routePack.normalMin,
      crowdMin: routePack.crowdMin,
    };
    if (!this.planOverlayVisible) {
      this.scene3d.clearPlanOverlay();
      return;
    }
    const phaseColorMap = new Map(plan.phases.map((p) => [p.id, p.color]));
    this.scene3d.renderPlanOverlay({
      stops: plan.stops,
      legs: routePack.legs,
      completedIds: this.tracker.getCompletedStopIdSet(plan),
      activePhaseId: this.planPhaseFilter,
      phaseColorMap,
    });
  }

  _renderDayPlan() {
    const plan = getDayPlan(this.currentDay);
    if (!plan) {
      if (this.el.dayPlanQuickCard) this.el.dayPlanQuickCard.classList.add('hidden');
      if (this.el.dayPlanPanel) this.el.dayPlanPanel.classList.add('hidden');
      this._renderCopilotBar();
      return;
    }

    if (this.el.dayPlanQuickCard) this.el.dayPlanQuickCard.classList.remove('hidden');
    if (this.el.dayPlanPanel) this.el.dayPlanPanel.classList.remove('hidden');

    const mainStops = plan.stops.filter((s) => !s.optional);
    const doneCount = mainStops.filter((s) => this.tracker.isPlanStopDone(s, plan.day)).length;
    const progressText = `${doneCount}/${mainStops.length}`;

    if (this.el.dpqTitle) this.el.dpqTitle.textContent = `🗺️ ${plan.title}`;
    if (this.el.dpqSub) this.el.dpqSub.textContent = plan.subtitle;
    if (this.el.dpqProgress) this.el.dpqProgress.textContent = progressText;
    if (this.el.btnDpqToggle3d) {
      this.el.btnDpqToggle3d.textContent = this.planOverlayVisible ? '👁️ 3D全线已开' : '👁️ 显示3D全线';
      this.el.btnDpqToggle3d.className = this.planOverlayVisible ? 'btn-primary compact' : 'btn-secondary compact';
    }

    if (this.el.dpTitle) this.el.dpTitle.textContent = `🗺️ ${plan.title}`;
    if (this.el.dpMeta) this.el.dpMeta.textContent = plan.subtitle;
    if (this.el.dpProgressPill) this.el.dpProgressPill.textContent = `${progressText} 完成`;
    if (this.el.dpTotalDist) this.el.dpTotalDist.textContent = `${this.lastPlanRouteStats.totalDist} m`;
    if (this.el.dpWalkTime) {
      this.el.dpWalkTime.textContent = `${this.lastPlanRouteStats.normalMin}–${this.lastPlanRouteStats.crowdMin} 分`;
    }
    if (this.el.btnDpToggle3d) {
      this.el.btnDpToggle3d.textContent = this.planOverlayVisible ? '🗺️ 隐藏3D路线' : '🗺️ 显示3D路线';
      this.el.btnDpToggle3d.className = this.planOverlayVisible ? 'btn-primary compact' : 'btn-secondary compact';
    }

    // Reminders
    if (this.el.dpReminderSummary) {
      this.el.dpReminderSummary.textContent = `📋 ${plan.day}日目出发前必查（应用/截屏/保底/闹钟）`;
    }
    if (this.el.dpReminderList) {
      this.el.dpReminderList.innerHTML = (plan.reminders || [])
        .map((r) => `<li>${this._escHtml(r)}</li>`)
        .join('');
    }

    // Phase filter pills
    if (this.el.dpPhasePills) {
      this.el.dpPhasePills.innerHTML = '';
      const allBtn = document.createElement('button');
      allBtn.className = `dp-phase-pill ${this.planPhaseFilter === 'ALL' ? 'active' : ''}`;
      allBtn.textContent = '全天总览';
      allBtn.addEventListener('click', () => {
        this.planPhaseFilter = 'ALL';
        this.planFocusStopId = null;
        this.routeManuallyCleared = false;
        this._syncDayPlan3D();
        this._renderDayPlan();
        if (!this.hasCustomDestination) {
          this._syncDefaultCopilotRoute({ focusView: false });
        }
        if (this.planOverlayVisible) {
          this._setFloorView('ALL');
          this._showOverview();
        }
      });
      this.el.dpPhasePills.appendChild(allBtn);

      for (const ph of plan.phases) {
        const b = document.createElement('button');
        b.className = `dp-phase-pill ${this.planPhaseFilter === ph.id ? 'active' : ''}`;
        b.innerHTML = `<span class="dp-dot" style="background:${ph.color}"></span>${this._escHtml(ph.shortLabel)}`;
        b.addEventListener('click', () => {
          this.planPhaseFilter = ph.id;
          this.planFocusStopId = null;
          this.routeManuallyCleared = false;
          this._syncDayPlan3D();
          this._renderDayPlan();
          if (!this.hasCustomDestination) {
            this._syncDefaultCopilotRoute({ focusView: true });
          } else if (ph.focusWing) {
            this._setFloorView(ph.floorHint || 'ALL');
            this.scene3d.focusWing(ph.focusWing);
          }
        });
        this.el.dpPhasePills.appendChild(b);
      }
    }

    // Stops grouped by phase
    const container = this.el.dpStopsContainer;
    if (!container) return;
    container.innerHTML = '';

    const visiblePhases =
      this.planPhaseFilter === 'ALL'
        ? plan.phases
        : plan.phases.filter((p) => p.id === this.planPhaseFilter);

    for (const ph of visiblePhases) {
      const phStops = plan.stops.filter((s) => s.phaseId === ph.id);
      if (phStops.length === 0) continue;

      const groupEl = document.createElement('div');
      groupEl.className = 'dp-phase-group';

      const banner = document.createElement('div');
      banner.className = 'dp-phase-banner';
      banner.style.borderLeftColor = ph.color;
      banner.innerHTML = `
        <div class="dp-phase-banner-top">
          <strong>${this._escHtml(ph.title)}</strong>
          <span>${this._escHtml(ph.time)}</span>
        </div>
        ${ph.alarm ? `<div class="dp-phase-alarm">${this._escHtml(ph.alarm)}</div>` : ''}
      `;
      groupEl.appendChild(banner);

      for (const s of phStops) {
        const st = this.tracker.getPlanStopStatus(s, plan.day);
        const isDone = st === 'done';
        const isSkip = st === 'skip';
        const isSoldOut = !!s.soldOut;
        const isCorpStop = !!(s.corpCode && s.kind !== 'event');
        const daily = isCorpStop && isDailyCorp(s.corpCode);
        const prevDays = isCorpStop ? this.tracker.getCorpOtherDaysDone(s.corpCode, plan.day) : [];
        const card = document.createElement('div');
        card.className = `dp-stop-card ${isDone ? 'done' : ''} ${isSkip ? 'skipped' : ''} ${isSoldOut ? 'soldout' : ''} ${s.optional ? 'optional' : ''}`;
        const badgeBg = isDone ? '#10b981' : isSoldOut ? '#991b1b' : isSkip ? '#f59e0b' : s.optional ? '#64748b' : ph.color;

        card.innerHTML = `
          <input type="checkbox" class="dp-stop-chk" ${isDone ? 'checked' : ''} title="标记已去" />
          <span class="dp-stop-badge" style="background:${badgeBg}">${this._escHtml(s.badge)}</span>
          <div class="dp-stop-body">
            <div class="dp-stop-head">
              <span class="dp-stop-code">${this._escHtml(s.code)}</span>
              <span class="dp-stop-time">${this._escHtml(s.timeSlot || '')}</span>
            </div>
            <div class="dp-stop-title">${this._soldOutHtml(s)}${this._mailMarkHtml(s.circle)}${isSoldOut ? '' : this._queueWarnHtml(s)}${this._escHtml(s.title)}${isSkip ? '<span class="dp-skip-tag">⏳ 暂跳</span>' : ''}${daily ? `<span class="fb-daily-tag" style="margin-left:4px">📅日替</span>` : ''}${prevDays.length ? `<span class="fb-daily-tag" style="margin-left:4px;background:#eef2ff;color:#4338ca;border-color:#c7d2fe">✓${prevDays.map((d) => `${d}日目`).join('/')}领过</span>` : ''}</div>
            ${isSoldOut ? `<div class="dp-soldout-pill" title="${this._escHtml(s.soldOut.detail || '')}">🚫 现场已售罄${s.soldOut.time ? `（${this._escHtml(s.soldOut.time)}）` : ''}${s.soldOut.detail ? ` · ${this._escHtml(s.soldOut.detail)}` : ''}</div>` : s.buyChance ? `<div class="dp-chance-pill chance-${this._escHtml(s.buyChance.level)}" title="${this._escHtml(s.buyChance.detail || '')}">🎯 ${this._escHtml(s.buyChance.short)}</div>` : ''}
            ${s.price ? `<div class="dp-stop-price">💴 ${this._escHtml(s.price)}</div>` : ''}
            ${s.note ? `<div class="dp-stop-note">${this._escHtml(s.note)}</div>` : ''}
          </div>
          <div class="dp-stop-actions">
            <button class="dp-mini-btn primary dp-btn-nav" title="从当前位置导航至此（支持第一人称实景）">🧭</button>
            ${isCorpStop ? `<button class="dp-mini-btn warn ${isSkip ? 'active' : ''} dp-btn-skip" title="${isSkip ? '取消暂跳' : '排太长，标记暂跳稍后补领'}">⏳</button>` : ''}
            <button class="dp-mini-btn dp-btn-from" title="打卡本站并导航至下一站">⏭</button>
          </div>
        `;

        card.querySelector('.dp-stop-chk').addEventListener('change', (e) => {
          this._togglePlanStopDone(s, e.target.checked, plan.day);
        });

        card.querySelector('.dp-stop-body').addEventListener('click', () => {
          this.inspectPlanStop(s);
          if (typeof s.x === 'number' && typeof s.z === 'number') {
            this._ensureFloorVisible(s.floor || '1F');
            this.scene3d.focusPoint(s.x, s.z, s.floor || '1F', s.floor === '4F' ? 68 : 48);
          }
          this.el.sidebar.classList.remove('open');
        });

        card.querySelector('.dp-btn-nav').addEventListener('click', (e) => {
          e.stopPropagation();
          if (s.navTarget) {
            this.planFocusStopId = s.id;
            this.hasCustomDestination = false;
            this.routeManuallyCleared = false;
            this._switchTab('nav');
            this.el.navEndInput.value = s.code;
            this.navigateToTarget(s.navTarget, true, {
              isCustomDestination: false,
              pinTitle: `[${s.badge}] ${s.shortTitle}`,
              pinSubtitle: `${s.code}${s.timeSlot ? ` · ${s.timeSlot}` : ''}`,
            });
            this.el.sidebar.classList.remove('open');
          }
        });

        const skipBtn = card.querySelector('.dp-btn-skip');
        if (skipBtn) {
          skipBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.tracker.setCorpStatus(s.corpCode, isSkip ? 'todo' : 'skip', plan.day);
          });
        }

        card.querySelector('.dp-btn-from').addEventListener('click', (e) => {
          e.stopPropagation();
          this._setStopAsStartAndNavNext(s);
        });

        groupEl.appendChild(card);
      }

      container.appendChild(groupEl);
    }
    this._renderUnscheduledCorpBox(plan);
    this._renderCopilotBar();
  }

  _renderUnscheduledCorpBox(plan) {
    const box = this.el.dpUnscheduledBox;
    const sumEl = this.el.dpUnscheduledSummary;
    const listEl = this.el.dpUnscheduledList;
    if (!box || !sumEl || !listEl) return;

    const scheduledCodes = new Set(
      (plan?.stops || []).filter((s) => s.corpCode).map((s) => String(s.corpCode))
    );
    const unsched = CORP_FREEBIES.filter((f) => !scheduledCodes.has(String(f.code)));

    if (unsched.length === 0) {
      box.classList.add('hidden');
      listEl.innerHTML = '';
      return;
    }

    const uCounts = this.tracker.getCorpCounts(
      unsched.map((f) => f.code),
      plan.day
    );
    box.classList.remove('hidden');
    sumEl.textContent = `🎁 ${plan.day}日目未排入主线的零消费企业摊参考（共 ${unsched.length} 社 · 已领 ${uCounts.done}${uCounts.skip > 0 ? ` · 暂跳 ${uCounts.skip}` : ''}，每天分开记录）`;
    listEl.innerHTML = '';

    const hallGroups = [
      { id: 'west4', label: '西4馆（4F）' },
      { id: 'west3', label: '西3馆（4F）' },
      { id: 'south4', label: '南4馆（4F）' },
      { id: 'south3', label: '南3馆（4F）' },
    ];

    for (const hg of hallGroups) {
      const rows = unsched.filter((f) => f.hallId === hg.id);
      if (rows.length === 0) continue;

      const hTitle = document.createElement('div');
      hTitle.className = 'dp-unsched-hall';
      hTitle.textContent = `${hg.label} · ${rows.length} 社`;
      listEl.appendChild(hTitle);

      for (const f of rows) {
        const st = this.tracker.getCorpStatus(f.code, plan.day);
        const isDone = st === 'done';
        const isSkip = st === 'skip';
        const card = document.createElement('div');
        card.className = `dp-unsched-card ${isDone ? 'done' : ''} ${isSkip ? 'skipped' : ''}`;
        const condText = (f.items || [])
          .map((it) => `${it.item}：${it.condition}`)
          .join('；');

        card.innerHTML = `
          <input type="checkbox" class="dp-stop-chk" ${isDone ? 'checked' : ''} title="标记${plan.day}日目顺手已领（每天分开记录，与台账同步）" />
          <div class="dp-unsched-body">
            <div class="dp-unsched-head">
              <span class="dp-unsched-code">No.${this._escHtml(f.code)}</span>
              <span class="dp-unsched-name">${this._escHtml(f.name)}</span>
              <span class="dp-unsched-tier ${this._escHtml(f.tier)}">${this._escHtml(f.tierLabel)}</span>
              ${isSkip ? '<span class="dp-skip-tag">⏳ 暂跳</span>' : ''}
            </div>
            <div class="dp-unsched-items">🎁 ${this._escHtml(f.summary)}</div>
            ${condText ? `<div class="dp-unsched-cond">${this._escHtml(condText)}</div>` : ''}
          </div>
          <div class="dp-stop-actions">
            <button class="dp-mini-btn primary dp-unsched-nav" title="导航至此企业摊">🧭</button>
            <button class="dp-mini-btn warn ${isSkip ? 'active' : ''} dp-unsched-skip" title="${isSkip ? '取消暂跳' : '标记暂跳'}">⏳</button>
          </div>
        `;

        card.querySelector('.dp-stop-chk').addEventListener('change', (e) => {
          if (e.target.checked) {
            this.lastCheckedCorpPos = { x: f.x, z: f.z, floor: '4F', hallId: f.hallId, label: `${f.hallName} No.${f.code} ${f.name}` };
          }
          this.tracker.setCorpStatus(f.code, e.target.checked ? 'done' : 'todo', plan.day);
        });

        card.querySelector('.dp-unsched-skip').addEventListener('click', (e) => {
          e.stopPropagation();
          this.tracker.setCorpStatus(f.code, isSkip ? 'todo' : 'skip', plan.day);
        });

        card.querySelector('.dp-unsched-body').addEventListener('click', () => {
          this._ensureFloorVisible('4F');
          if (f.corpObj) {
            this.inspectBooth(f.corpObj);
          }
          this.scene3d.focusPoint(f.x, f.z, '4F', 64);
          this.el.sidebar.classList.remove('open');
        });

        card.querySelector('.dp-unsched-nav').addEventListener('click', (e) => {
          e.stopPropagation();
          this._switchTab('nav');
          this.el.navEndInput.value = `${f.hallName} No.${f.code}`;
          this.navigateToTarget({
            x: f.x,
            z: f.z,
            floor: f.floor || '4F',
            hallId: f.hallId,
            label: `${f.hallName} No.${f.code} ${f.name}`,
            subtitle: '4F 企业免费无料',
          });
          this.el.sidebar.classList.remove('open');
        });

        listEl.appendChild(card);
      }
    }
  }

  _getCopilotStop() {
    const plan = getDayPlan(this.currentDay);
    if (!plan) return null;
    const pool =
      this.planPhaseFilter === 'ALL'
        ? plan.stops
        : plan.stops.filter((s) => s.phaseId === this.planPhaseFilter);
    if (pool.length === 0) return null;
    if (this.planFocusStopId) {
      const hit = pool.find((s) => s.id === this.planFocusStopId);
      if (hit) return hit;
    }
    return (
      pool.find((s) => !s.optional && !s.soldOut && this.tracker.getPlanStopStatus(s, plan.day) === 'todo') ||
      pool.find((s) => !s.optional && this.tracker.getPlanStopStatus(s, plan.day) === 'todo') ||
      pool.find((s) => !s.optional && this.tracker.getPlanStopStatus(s, plan.day) === 'skip') ||
      pool[0]
    );
  }

  _syncDefaultCopilotRoute({ focusView = false, keepInspector = false } = {}) {
    if (this.hasCustomDestination || this.routeManuallyCleared) return;
    const stop = this._getCopilotStop();
    if (!stop || !stop.navTarget) {
      if (this.activeRoute) {
        this.activeRoute = null;
        this.activeTarget = null;
        this.scene3d.clearRoute();
        this.scene3d.clearTargetPin();
        this.el.routePanel.classList.add('hidden');
      }
      return;
    }
    this.el.navEndInput.value = stop.code || stop.navTarget.label || '';
    this.navigateToTarget(stop.navTarget, focusView, {
      isCustomDestination: false,
      keepInspector,
      pinTitle: `[${stop.badge}] ${stop.shortTitle}`,
      pinSubtitle: `${stop.code}${stop.timeSlot ? ` · ${stop.timeSlot}` : ''}`,
    });
  }

  _stepCopilotStop(delta) {
    const plan = getDayPlan(this.currentDay);
    if (!plan) return;
    const pool =
      this.planPhaseFilter === 'ALL'
        ? plan.stops
        : plan.stops.filter((s) => s.phaseId === this.planPhaseFilter);
    if (pool.length === 0) return;
    const cur = this._getCopilotStop();
    const curIdx = cur ? pool.findIndex((s) => s.id === cur.id) : 0;
    const nextIdx = (curIdx + delta + pool.length) % pool.length;
    const nextStop = pool[nextIdx];
    this.planFocusStopId = nextStop.id;
    this.routeManuallyCleared = false;
    this._renderCopilotBar();
    if (!this.hasCustomDestination) {
      this._syncDefaultCopilotRoute({ focusView: true });
    } else if (typeof nextStop.x === 'number' && typeof nextStop.z === 'number') {
      this._ensureFloorVisible(nextStop.floor || '1F');
      this.scene3d.focusPoint(nextStop.x, nextStop.z, nextStop.floor || '1F', nextStop.floor === '4F' ? 68 : 48);
    }
  }

  _syncCopilotVisibility() {
    const bar = this.el.routeCopilotBar;
    if (!bar) return;
    const plan = getDayPlan(this.currentDay);
    const mobileSidebarOpen =
      window.innerWidth <= 920 && this.el.sidebar && this.el.sidebar.classList.contains('open');
    const inspOpen = this.el.inspector && !this.el.inspector.classList.contains('hidden');
    const fpvOpen = this.el.fpvHud && !this.el.fpvHud.classList.contains('hidden');
    bar.classList.toggle('hidden', !plan || mobileSidebarOpen || inspOpen || fpvOpen);
  }

  _renderCopilotBar() {
    const plan = getDayPlan(this.currentDay);
    this._syncCopilotVisibility();
    if (!plan || !this.el.routeCopilotBar) return;

    const mainStops = plan.stops.filter((s) => !s.optional);
    const doneCount = mainStops.filter((s) => this.tracker.isPlanStopDone(s, plan.day)).length;
    const progTxt = `${doneCount}/${mainStops.length}`;

    const stop = this._getCopilotStop();
    if (!stop) return;
    const ph = plan.phases.find((p) => p.id === stop.phaseId);
    const st = this.tracker.getPlanStopStatus(stop, plan.day);
    const isDone = st === 'done';
    const isSkip = st === 'skip';
    const isSoldOut = !!stop.soldOut;
    const badgeColor = isDone ? '#10b981' : isSoldOut ? '#991b1b' : isSkip ? '#f59e0b' : stop.optional ? '#64748b' : (ph?.color || '#2563eb');

    if (this.el.cpCollapsedPill) this.el.cpCollapsedPill.classList.toggle('hidden', !this.copilotCollapsed);
    if (this.el.cpExpandedCard) this.el.cpExpandedCard.classList.toggle('hidden', this.copilotCollapsed);

    if (this.el.cpMiniBadge) {
      this.el.cpMiniBadge.textContent = stop.badge;
      this.el.cpMiniBadge.style.background = badgeColor;
    }
    if (this.el.cpMiniText) {
      const qIcon = isSoldOut ? '🚫' : stop.queueWarn ? (stop.queueWarn.level === 'heavy' ? '🔥' : '⏳') : '';
      this.el.cpMiniText.textContent = `${stop.code} · ${qIcon}${stop.shortTitle}`;
    }
    if (this.el.cpMiniProg) this.el.cpMiniProg.textContent = progTxt;
    if (this.el.cpProgPill) this.el.cpProgPill.textContent = progTxt;

    if (this.el.cpStopBadge) {
      this.el.cpStopBadge.textContent = isDone ? `✓${stop.badge}` : isSoldOut ? `🚫${stop.badge}` : isSkip ? `⏳${stop.badge}` : stop.badge;
      this.el.cpStopBadge.style.background = badgeColor;
    }
    if (this.el.cpStopCode) this.el.cpStopCode.textContent = stop.code;
    if (this.el.cpStopTitle) this.el.cpStopTitle.textContent = stop.shortTitle;
    if (this.el.cpStopTime) this.el.cpStopTime.textContent = stop.timeSlot || '';
    if (this.el.cpStopMail) {
      this.el.cpStopMail.innerHTML = `${this._soldOutHtml(stop, true)}${this._mailMarkHtml(stop.circle, true)}${isSoldOut ? '' : this._queueWarnHtml(stop, true)}`;
    }
    if (this.el.cpStopSub) {
      const chancePrefix = isSoldOut
        ? `🚫 已售罄${stop.soldOut.time ? `(${stop.soldOut.time})` : ''} · ${stop.soldOut.detail ? `${stop.soldOut.detail} · ` : ''}`
        : stop.buyChance
          ? `${stop.buyChance.short} · `
          : '';
      this.el.cpStopSub.textContent = `${chancePrefix}${stop.price || stop.note || ''}`;
    }

    const routingThis =
      !this.hasCustomDestination &&
      !!(this.activeRoute && this.activeTarget && stop.navTarget && this.activeTarget.label === stop.navTarget.label);
    const route = this.activeRoute;
    const routeText = route ? `${route.totalDist} m · 约 ${route.normalMin}–${route.crowdMin} 分` : '';
    this.el.cpStopRoute.textContent = routingThis ? `🚶 ${routeText}` : '';
    this.el.cpMiniRoute.textContent = routingThis || this.hasCustomDestination ? routeText : '';
    // Navigating somewhere that is not the stop shown below: say where to, how far, and how to end it
    const custom = this.hasCustomDestination && this.activeTarget;
    this.el.cpCustomNav.classList.toggle('hidden', !custom);
    if (custom) {
      this.el.cpCustomTitle.textContent = `正在去：${this.activeTarget.label.replace(/\s*\(企业摊\)/, '')}`;
      this.el.cpCustomRoute.textContent = route ? `🚶 ${routeText}` : '⛔ 当前管制下到不了';
      this.el.btnCpCustomFpv.classList.toggle('hidden', !route);
    }
    if (this.el.btnCpNav) {
      this.el.btnCpNav.textContent = routingThis ? '👁️ 实景导引' : '🧭 导航去这';
      this.el.btnCpNav.className = routingThis ? 'cp-act-btn fpv-ready' : 'cp-act-btn primary';
    }
    if (this.el.btnCpSkipNext) {
      const showSkip = !!(stop.corpCode && stop.kind !== 'event');
      this.el.btnCpSkipNext.classList.toggle('hidden', !showSkip);
    }

    // Compact phase chips right inside the Co-Pilot bar
    if (this.el.cpPhaseChips) {
      this.el.cpPhaseChips.innerHTML = '';
      const mkChip = (id, label, onClick) => {
        const btn = document.createElement('button');
        btn.className = `cp-phase-chip ${this.planPhaseFilter === id ? 'active' : ''}`;
        btn.textContent = label;
        btn.addEventListener('click', onClick);
        this.el.cpPhaseChips.appendChild(btn);
      };
      mkChip('ALL', '全天', () => {
        this.planPhaseFilter = 'ALL';
        this.planFocusStopId = null;
        this.routeManuallyCleared = false;
        this._syncDayPlan3D();
        this._renderDayPlan();
        if (!this.hasCustomDestination) {
          this._syncDefaultCopilotRoute({ focusView: false });
        }
        if (this.planOverlayVisible) {
          this._setFloorView('ALL');
          this._showOverview();
        }
      });
      for (const p of plan.phases) {
        mkChip(p.id, p.shortLabel, () => {
          this.planPhaseFilter = p.id;
          this.planFocusStopId = null;
          this.routeManuallyCleared = false;
          this._syncDayPlan3D();
          this._renderDayPlan();
          if (!this.hasCustomDestination) {
            this._syncDefaultCopilotRoute({ focusView: true });
          } else if (p.focusWing) {
            this._setFloorView(p.floorHint || 'ALL');
            this.scene3d.focusWing(p.focusWing);
          }
        });
      }
    }
  }

  inspectPlanStop(stop) {
    if (!stop) return;
    if (this.currentDay !== stop.day) {
      this._applyDayUI(stop.day);
    }
    this._ensureFloorVisible(stop.floor || '1F');
    if (stop.blockObj) {
      this.scene3d.highlightBooth(stop.blockObj.id);
    } else if (stop.corpBooth) {
      this.scene3d.highlightBooth(stop.corpBooth.id);
    } else {
      this.scene3d.highlightBooth(null);
    }

    const plan = getDayPlan(stop.day);
    const phase = plan?.phases.find((p) => p.id === stop.phaseId);
    const st = this.tracker.getPlanStopStatus(stop, stop.day || this.currentDay);
    const isDone = st === 'done';
    const isSkip = st === 'skip';
    const isSoldOut = !!stop.soldOut;
    const isCorpStop = !!(stop.corpCode && stop.kind !== 'event');

    this.inspectedItem = {
      kind: 'plan_stop',
      data: stop,
      navTarget: stop.navTarget,
      exactTarget: stop.navTarget,
      saveNote: `${stop.title}${stop.price ? ` · ${stop.price}` : ''}`,
    };

    if (typeof stop.x === 'number' && typeof stop.z === 'number') {
      this.scene3d.showTargetPin({
        x: stop.x,
        z: stop.z,
        floor: stop.floor || '1F',
        title: `[${stop.badge}] ${stop.shortTitle}`,
        subtitle: `${stop.code} · ${stop.timeSlot || ''}`,
      });
    }

    this.el.inspBadge.textContent = `${phase ? phase.shortLabel : `${stop.day}日目路线`} · ${stop.floor || '1F'} · ${stop.optional ? '备选' : `第${stop.badge}站`}`;
    this.el.inspBadge.style.background = isDone ? '#10b981' : isSoldOut ? '#991b1b' : isSkip ? '#f59e0b' : stop.optional ? '#64748b' : (phase?.color || '#2563eb');
    this.el.inspTitle.textContent = `${stop.code} · ${stop.title}`;
    this.el.inspTitle.insertAdjacentHTML('beforeend', `${this._soldOutHtml(stop)}${this._mailMarkHtml(stop.circle)}${isSoldOut ? '' : this._queueWarnHtml(stop)}`);
    this.el.inspSub.textContent = `${stop.timeSlot || ''} · ${stop.hallName || ''}${stop.handle ? ` · ${stop.handle}` : ''}`;

    const tagsHtml = (stop.tags || []).map((t) => `<span class="insp-genre-pill">${this._escHtml(t)}</span>`).join('');
    const links = [];
    if (stop.circle?.profileUrl) {
      links.push(`<a class="insp-ext-link" href="${this._escHtml(stop.circle.profileUrl)}" target="_blank" rel="noopener noreferrer">👤 作者主页 ↗</a>`);
    }
    if (stop.circle?.sourceUrl) {
      links.push(`<a class="insp-ext-link" href="${this._escHtml(stop.circle.sourceUrl)}" target="_blank" rel="noopener noreferrer">🔗 ${this._escHtml(stop.circle.sourceLabel || '原帖')} ↗</a>`);
    }

    const soldOutBoxHtml = isSoldOut
      ? `<div class="dp-soldout-box"><strong>🚫 现场已彻底售罄${stop.soldOut.time ? `（${this._escHtml(stop.soldOut.time)} JST）` : ''}</strong><br><small>${this._escHtml(stop.soldOut.detail || '作者已宣告新刊全部售罄或摊位撤收')}${stop.soldOut.url ? ` · <a href="${this._escHtml(stop.soldOut.url)}" target="_blank" rel="noopener noreferrer">查看原推 ↗</a>` : ''}</small></div>`
      : '';

    this.el.inspBody.innerHTML = `
      ${soldOutBoxHtml}
      ${!isSoldOut && stop.queueWarn ? `<div class="dp-queue-box${stop.queueWarn.level === 'heavy' ? ' heavy' : ''}"><strong>${stop.queueWarn.level === 'heavy' ? '🔥' : '⏳'} 排队预警：${this._escHtml(stop.queueWarn.short)}</strong><br><small>${this._escHtml(stop.queueWarn.detail || '')}</small></div>` : ''}
      ${!isSoldOut && stop.buyChance ? `<div class="dp-chance-box chance-${this._escHtml(stop.buyChance.level)}"><strong>🎯 当前日程新刊入手率：${this._escHtml(stop.buyChance.short)}</strong><br><small>${this._escHtml(stop.buyChance.detail || '')}</small></div>` : ''}
      ${stop.price ? `<div><strong>💴 颁布物 / 预算：</strong>${this._escHtml(stop.price)}</div>` : ''}
      ${stop.note ? `<div><strong>📌 实战备注：</strong>${this._escHtml(stop.note)}</div>` : ''}
      ${tagsHtml ? `<div>${tagsHtml}</div>` : ''}
      <div class="insp-link-row" style="margin-top:4px">
        <button id="btn-insp-plan-done" class="btn-secondary compact">${isDone ? '↺ 取消已完成' : '✅ 标记本站已去'}</button>
        ${isCorpStop ? `<button id="btn-insp-plan-skip" class="btn-secondary compact" style="${isSkip ? 'background:#f59e0b;border-color:#d97706;color:#fff' : ''}">${isSkip ? '↺ 取消暂跳' : '⏳ 标为暂跳'}</button>` : ''}
        <button id="btn-insp-plan-next" class="btn-primary compact">⏭ 打卡并去下一站</button>
        ${links.join('')}
      </div>
      ${this._mailOrderHtml(stop.circle)}
    `;

    const doneBtn = document.getElementById('btn-insp-plan-done');
    if (doneBtn) {
      doneBtn.addEventListener('click', () => {
        this._togglePlanStopDone(stop, !this.tracker.isPlanStopDone(stop, stop.day || this.currentDay), stop.day || this.currentDay);
      });
    }
    const skipBtn = document.getElementById('btn-insp-plan-skip');
    if (skipBtn) {
      skipBtn.addEventListener('click', () => {
        this.tracker.setCorpStatus(stop.corpCode, isSkip ? 'todo' : 'skip', stop.day || this.currentDay);
      });
    }
    const nextBtn = document.getElementById('btn-insp-plan-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        this._setStopAsStartAndNavNext(stop);
      });
    }

    this.el.inspSpacePicker.classList.add('hidden');
    this.el.inspGateControls.classList.add('hidden');
    this.el.inspActions.classList.remove('hidden');
    this.el.inspector.classList.remove('hidden');
    this._syncInspectorSaveBtn();
  }

  navigateToNextPlanStop() {
    const plan = getDayPlan(this.currentDay);
    if (!plan) return;
    const next =
      plan.stops.find((s) => !s.optional && !s.soldOut && this.tracker.getPlanStopStatus(s, plan.day) === 'todo' && s.navTarget) ||
      plan.stops.find((s) => !s.optional && this.tracker.getPlanStopStatus(s, plan.day) === 'todo' && s.navTarget) ||
      plan.stops.find((s) => !s.optional && this.tracker.getPlanStopStatus(s, plan.day) === 'skip' && s.navTarget);
    if (!next) {
      alert(`🎉 ${this.currentDay}日目 实战路径的所有主站均已打卡完成！`);
      return;
    }
    this.planFocusStopId = next.id;
    this.hasCustomDestination = false;
    this.routeManuallyCleared = false;
    this._switchTab('nav');
    this.el.navEndInput.value = next.code;
    this.navigateToTarget(next.navTarget, true, {
      isCustomDestination: false,
      pinTitle: `[${next.badge}] ${next.shortTitle}`,
      pinSubtitle: `${next.code}${next.timeSlot ? ` · ${next.timeSlot}` : ''}`,
    });
    this.el.sidebar.classList.remove('open');
  }

  /** Remember everything 已去·下站 / 暂跳 changes. Returns the 撤销 button for the toast. */
  _makeStopUndo(stop) {
    const day = stop.day || this.currentDay;
    const before = {
      status: this.tracker.getPlanStopStatus(stop, day),
      userPos: { ...this.userPos },
      startText: this.el.navStartInput.value,
      phaseFilter: this.planPhaseFilter,
      focusStopId: stop.id,
      custom: this.hasCustomDestination ? this.activeTarget : null,
      cleared: this.routeManuallyCleared,
      lastCheckedCorpPos: this.lastCheckedCorpPos,
    };
    return {
      label: '撤销',
      run: () => {
        if (stop.corpCode && stop.kind !== 'event') this.tracker.setCorpStatus(stop.corpCode, before.status, day);
        else this.tracker.setPlanStopDone(stop, before.status === 'done', day);
        this.lastCheckedCorpPos = before.lastCheckedCorpPos;
        if (this.currentDay !== day) return; // the other day's screen has nothing else to put back
        // Leave the position alone when GPS, a step or the user has moved it in the meantime
        const nt = stop.navTarget;
        if (nt && this.userPos.source === 'manual' && this.userPos.x === nt.x && this.userPos.z === nt.z) {
          this.userPos = before.userPos;
          this.el.navStartInput.value = before.startText;
          this._syncUserFloorUI(this.userPos.floor);
          this.scene3d.setUserPosition({ ...this.userPos, visible: !this.fpvState.active });
          this._saveUiState();
        }
        this.planPhaseFilter = before.phaseFilter;
        this.planFocusStopId = before.focusStopId;
        this.hasCustomDestination = !!before.custom;
        this.routeManuallyCleared = before.cleared;
        this._syncDayPlan3D();
        this._renderDayPlan();
        if (before.custom) this.navigateToTarget(before.custom);
        else this._syncDefaultCopilotRoute({ focusView: true });
        this._showMapToast(`↩️ 已撤销，回到「${stop.code} ${stop.shortTitle}」`);
      },
    };
  }

  _setStopAsStartAndNavNext(stop) {
    const plan = getDayPlan(stop.day || this.currentDay);
    if (!plan) return;
    const undo = this._makeStopUndo(stop);
    // Mark current stop visited & update user position to this stop
    this._togglePlanStopDone(stop, true, plan.day);
    if (stop.navTarget) {
      const nt = stop.navTarget;
      const startLabel = `${stop.code} ${stop.shortTitle}`;
      this.userPos = {
        x: nt.x,
        z: nt.z,
        floor: nt.floor || '1F',
        hallId: nt.hallId || null,
        nodeId: nt.nodeId || null,
        label: startLabel,
        source: 'manual',
        accuracy: 4,
      };
      this.el.navStartInput.value = startLabel;
      if (this.el.navStartSelect) this.el.navStartSelect.value = '__CURRENT__';
      this._syncUserFloorUI(this.userPos.floor);
      this.scene3d.setUserPosition({
        x: this.userPos.x,
        z: this.userPos.z,
        floor: this.userPos.floor,
        label: startLabel,
        accuracy: 4,
        visible: !this.fpvState.active,
      });
      this._saveUiState();
    }
    const idx = plan.stops.findIndex((s) => s.id === stop.id);
    const next =
      plan.stops.slice(idx + 1).find((s) => !s.optional && this.tracker.getPlanStopStatus(s, plan.day) === 'todo' && s.navTarget) ||
      plan.stops.find((s) => !s.optional && this.tracker.getPlanStopStatus(s, plan.day) === 'todo' && s.navTarget) ||
      plan.stops.find((s) => !s.optional && this.tracker.getPlanStopStatus(s, plan.day) === 'skip' && s.navTarget);

    this.planFocusStopId = next ? next.id : null;
    this.hasCustomDestination = false;
    this.routeManuallyCleared = false;
    this._renderCopilotBar();

    if (!next) {
      this._showMapToast(`🎉 已打卡最后一站，${this.currentDay}日目全路线完成！`, 12000, undo);
      return;
    }
    this.el.navEndInput.value = next.code;
    this.navigateToTarget(next.navTarget, true, {
      isCustomDestination: false,
      pinTitle: `[${next.badge}] ${next.shortTitle}`,
      pinSubtitle: `${next.code}${next.timeSlot ? ` · ${next.timeSlot}` : ''}`,
    });
    this.el.sidebar.classList.remove('open');
    // A blocked next stop has just put its own message on screen: keep it, but still offer the way back
    const blocked = this._lastBlockedKey ? `，但「${TRAFFIC_PHASES[this.trafficPhase].name}」下到不了下一站 ${next.code}` : '';
    this._showMapToast(`✅ 已去「${stop.code} ${stop.shortTitle}」${blocked}`, 8000, undo);
  }

  _importDayPlanToChecklist() {
    const plan = getDayPlan(this.currentDay);
    if (!plan) return;
    let added = 0;
    for (const s of plan.stops) {
      if (s.kind === 'hub' || s.optional) continue;
      if (this._isInChecklist(s.code)) continue;
      const note = this._planStopNote(s);
      this.checklist.push({
        id: `chk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        code: s.code,
        note,
        done: this.tracker.isPlanStopDone(s, plan.day),
        pos: s.navTarget || null,
      });
      added++;
    }
    this._saveChecklist();
    this._renderChecklist();
    this._showMapToast(added > 0 ? `已同步 ${added} 个 ${this.currentDay}日目 主站至自定义收藏清单` : '全部主站均已在收藏清单中', 4000);
  }

  // ==================== PERSISTENCE / RECOVERY URL / GITHUB GIST CLOUD SYNC ====================

  _checkIncomingSyncHash() {
    try {
      const hash = window.location.hash || '';
      if (!hash.includes('#sync=')) return '';
      const res = this.tracker.importFromText(hash, 'merge');
      try {
        history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      } catch {
        // ignore
      }
      return `☁️ 已从恢复链接合并：${this._importSummary(res)}`;
    } catch {
      return '⚠️ 恢复链接不完整或已损坏，没有导入任何内容。请重新复制完整链接，或改用「导出 / 导入 JSON」。';
    }
  }

  _importSummary(res) {
    return `企业已领 ${res.corpDone} · 暂跳 ${res.corpSkip} · 路线 ${res.planDone} · 收藏 ${res.favourites}${
      res.keptLocal ? `（另有 ${res.keptLocal} 项本机后来改过，保留本机状态）` : ''
    }`;
  }

  _updateSyncButtonBadges() {
    const st = this.tracker.cloudStatus;
    const hasToken = !!(this.tracker.gistCfg && this.tracker.gistCfg.token);
    const applyBtn = (btn, idleLabel) => {
      if (!btn) return;
      btn.classList.remove('synced', 'queued');
      if (st === 'syncing') {
        btn.textContent = '☁️ 同步中…';
      } else if (st === 'ok') {
        btn.textContent = '☁️ 已云同步';
        btn.classList.add('synced');
      } else if (st === 'offline_queued') {
        btn.textContent = '☁️ 待补传';
        btn.classList.add('queued');
      } else if (st === 'error' && this.tracker.pendingCloudSync) {
        btn.textContent = '☁️ 待重试';
        btn.classList.add('queued');
      } else if (st === 'error') {
        btn.textContent = '⚠️ 同步失败';
      } else if (hasToken) {
        btn.textContent = '☁️ 云已连';
        btn.classList.add('synced');
      } else {
        btn.textContent = idleLabel;
      }
    };
    applyBtn(this.el.btnOpenSyncModal, '☁️ 同步');
    applyBtn(this.el.btnDpOpenSync, '☁️ 云同步');
  }

  _openSyncModal() {
    if (!this.el.syncModal) return;
    if (this.el.syncGistToken) this.el.syncGistToken.value = this.tracker.gistCfg.token || '';
    if (this.el.syncGistId) this.el.syncGistId.value = this.tracker.gistCfg.gistId || '';
    if (this.el.syncGistAuto) this.el.syncGistAuto.checked = this.tracker.gistCfg.autoSync !== false;
    this._renderSyncModalStatus();
    this.el.syncModal.classList.remove('hidden');
  }

  _closeSyncModal() {
    if (this.el.syncModal) this.el.syncModal.classList.add('hidden');
  }

  _renderSyncModalStatus() {
    const counts = this.tracker.getCorpCounts(
      CORP_FREEBIES.map((f) => f.code),
      this.currentDay
    );
    const planDoneCnt = Object.keys(this.tracker.state.planDone || {}).length;

    if (this.el.syncLocalStatus) {
      const idbTxt = this.tracker.idbReady ? '✅ IndexedDB 镜像正常' : 'IndexedDB 初始化中';
      const persTxt =
        this.tracker.storagePersisted === true
          ? ' · 🔒 系统防清理已授权'
          : this.tracker.storagePersisted === false
            ? ' · 建议添加到主屏幕防清理'
            : '';
      this.el.syncLocalStatus.textContent = `💾 localStorage + ${idbTxt}${persTxt}`;
    }

    if (this.el.syncSummaryLine) {
      this.el.syncSummaryLine.textContent = `当前（${this.currentDay}日目视图）：企业已领 ${counts.done}/${counts.total} · 暂跳 ${counts.skip} · 同人/路线打卡 ${planDoneCnt} · 收藏清单 ${this.checklist.length}（全 ${CORP_FREEBIES.length} 社按日独立打卡，支持多日二刷）`;
    }

    if (this.el.syncGistId && this.tracker.gistCfg.gistId && !this.el.syncGistId.value) {
      this.el.syncGistId.value = this.tracker.gistCfg.gistId;
    }

    if (this.el.syncCloudMsg) {
      const msgEl = this.el.syncCloudMsg;
      msgEl.classList.remove('ok', 'err', 'warn');
      if (this.tracker.cloudMessage) {
        msgEl.textContent = this.tracker.cloudMessage;
        if (this.tracker.cloudStatus === 'ok') msgEl.classList.add('ok');
        else if (this.tracker.cloudStatus === 'error') msgEl.classList.add('err');
        else if (this.tracker.cloudStatus === 'offline_queued' || this.tracker.cloudStatus === 'syncing') {
          msgEl.classList.add('warn');
        }
      } else if (this.tracker.gistCfg.token) {
        const lastTxt = this.tracker.gistCfg.lastSyncAt
          ? `上次同步 ${new Date(this.tracker.gistCfg.lastSyncAt).toLocaleString('zh-CN')}`
          : '已填 Token，点击上方按钮立即双向合并';
        msgEl.textContent = `☁️ 私有 Gist 已就绪（${lastTxt}）`;
        msgEl.classList.add('ok');
      } else {
        msgEl.textContent = '未配置云同步（当前以本机 localStorage + IndexedDB 双写离线保护运行中）';
      }
    }
  }

  _setSyncFeedback(msg, level = 'ok') {
    if (!this.el.syncCloudMsg) return;
    this.el.syncCloudMsg.classList.remove('ok', 'err', 'warn');
    if (level) this.el.syncCloudMsg.classList.add(level);
    this.el.syncCloudMsg.textContent = msg;
  }

  _bindSyncModal() {
    if (this.el.btnOpenSyncModal) {
      this.el.btnOpenSyncModal.addEventListener('click', () => this._openSyncModal());
    }
    if (this.el.btnDpOpenSync) {
      this.el.btnDpOpenSync.addEventListener('click', () => this._openSyncModal());
    }
    if (this.el.btnCloseSyncModal) {
      this.el.btnCloseSyncModal.addEventListener('click', () => this._closeSyncModal());
    }
    if (this.el.syncModal) {
      this.el.syncModal.addEventListener('click', (e) => {
        if (e.target === this.el.syncModal) this._closeSyncModal();
      });
    }
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.el.syncModal && !this.el.syncModal.classList.contains('hidden')) {
        this._closeSyncModal();
      }
    });

    if (this.el.btnCopySyncUrl) {
      this.el.btnCopySyncUrl.addEventListener('click', async () => {
        const url = this.tracker.exportRecoveryUrl();
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(url);
            this._setSyncFeedback(`✅ 恢复链接已复制（含打卡和收藏，共 ${url.length} 字符）！发到微信/备忘录即可换机恢复；要粘贴完整，不能缺尾。`, 'ok');
          } else {
            window.prompt('请复制以下完整恢复链接（含你的全部打卡记录和收藏清单）：', url);
          }
        } catch {
          window.prompt('请复制以下完整恢复链接（含你的全部打卡记录和收藏清单）：', url);
        }
      });
    }

    if (this.el.btnExportSyncJson) {
      this.el.btnExportSyncJson.addEventListener('click', () => {
        const json = this.tracker.exportFullJson();
        const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
        a.href = url;
        a.download = `c109-progress-${stamp}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        this._setSyncFeedback(`⬇️ 已导出本机备份文件 c109-progress-${stamp}.json`, 'ok');
      });
    }

    if (this.el.inputImportSyncJson) {
      this.el.inputImportSyncJson.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const res = this.tracker.importFromText(String(reader.result || ''), 'merge');
            this._renderSyncModalStatus();
            this._setSyncFeedback(`✅ JSON 合并成功：${this._importSummary(res)}`, 'ok');
          } catch (err) {
            this._setSyncFeedback(`⚠️ 导入失败：${err.message || 'JSON 格式不正确'}`, 'err');
          }
        };
        reader.readAsText(file);
        e.target.value = '';
      });
    }

    if (this.el.btnImportSyncText) {
      this.el.btnImportSyncText.addEventListener('click', () => {
        const raw = (this.el.syncImportText?.value || '').trim();
        try {
          const res = this.tracker.importFromText(raw, 'merge');
          if (this.el.syncImportText) this.el.syncImportText.value = '';
          this._renderSyncModalStatus();
          this._setSyncFeedback(`✅ 已合并恢复：${this._importSummary(res)}`, 'ok');
        } catch (err) {
          this._setSyncFeedback(`⚠️ 恢复失败：${err.message || '请检查链接或进度码'}`, 'err');
        }
      });
    }

    if (this.el.btnSyncGistNow) {
      this.el.btnSyncGistNow.addEventListener('click', async () => {
        const token = (this.el.syncGistToken?.value || '').trim();
        const gistId = (this.el.syncGistId?.value || '').trim();
        const autoSync = this.el.syncGistAuto ? this.el.syncGistAuto.checked : true;
        if (!token) {
          this._setSyncFeedback('⚠️ 请先粘贴仅含 gist 权限的 GitHub Token', 'err');
          return;
        }
        this.tracker.saveGistConfig({ token, gistId, autoSync });
        this.el.btnSyncGistNow.disabled = true;
        try {
          const res = await this.tracker.syncWithGist({ silent: false });
          if (res && res.gistId && this.el.syncGistId) {
            this.el.syncGistId.value = res.gistId;
          }
          this._renderSyncModalStatus();
        } catch (err) {
          this._setSyncFeedback(`⚠️ ${(err.retry && this.tracker.cloudMessage) || err.message || '云同步失败'}`, 'err');
        } finally {
          this.el.btnSyncGistNow.disabled = false;
        }
      });
    }

    if (this.el.btnSyncGistClear) {
      this.el.btnSyncGistClear.addEventListener('click', () => {
        this.tracker.clearGistConfig();
        if (this.el.syncGistToken) this.el.syncGistToken.value = '';
        if (this.el.syncGistId) this.el.syncGistId.value = '';
        this._renderSyncModalStatus();
        this._setSyncFeedback('已清除本机保存的 GitHub Token（本地进度记录不受影响）', 'warn');
      });
    }
  }

  // ==================== OFFLINE PWA CACHE-FIRST & STANDALONE STATUS ====================

  _initOfflineSupport() {
    this._deferredInstallPrompt = null;
    this._setOfflineBadge = (ready, msg) => {
      if (this.el.offlineStatusDot) {
        this.el.offlineStatusDot.classList.toggle('ready', !!ready);
      }
      if (this.el.offlineStatusText) this.el.offlineStatusText.textContent = msg;
      if (this.el.syncOfflineStatus) this.el.syncOfflineStatus.textContent = msg;
    };

    const isStandaloneHtml = !!window.__C109_OFFLINE_STANDALONE__ || location.protocol === 'file:';
    if (isStandaloneHtml) {
      this._setOfflineBadge(true, '📦 纯本地单文件离线版 (v70 · 0 联网运行)');
      for (const el of [
        this.el.btnInstallPwa,
        this.el.btnSyncInstallPwa,
        this.el.btnRefreshOffline,
        this.el.btnSyncRefreshOffline,
        this.el.linkDownloadOffline,
        this.el.linkSyncDownloadOffline,
      ]) {
        if (el) el.classList.add('hidden');
      }
      return;
    }

    const isInstalledPwa =
      window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
    if (isInstalledPwa) {
      if (this.el.btnInstallPwa) this.el.btnInstallPwa.textContent = '✅ 已装至桌面';
      if (this.el.btnSyncInstallPwa) this.el.btnSyncInstallPwa.textContent = '✅ 已装至桌面';
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this._deferredInstallPrompt = e;
      if (this.el.btnInstallPwa) this.el.btnInstallPwa.textContent = '📲 一键装到桌面';
      if (this.el.btnSyncInstallPwa) this.el.btnSyncInstallPwa.textContent = '📲 一键装到桌面';
    });

    const handleInstallClick = async () => {
      if (this._deferredInstallPrompt) {
        this._deferredInstallPrompt.prompt();
        const choice = await this._deferredInstallPrompt.userChoice.catch(() => null);
        this._deferredInstallPrompt = null;
        if (choice && choice.outcome === 'accepted') {
          this._showMapToast('✅ 已添加到桌面！进会场直接点桌面图标即可离线秒开');
        }
        return;
      }
      const isIOS = /iP(hone|ad|od)/i.test(navigator.userAgent);
      this._showMapToast(
        isIOS
          ? '📲 Safari 点底部「分享」图标 → 选择「添加到主屏幕」即可离线秒开'
          : '📲 Chrome 点右上角「⋮」菜单 → 选择「安装应用 / 添加到主屏幕」即可离线秒开',
        4200
      );
    };
    if (this.el.btnInstallPwa) this.el.btnInstallPwa.addEventListener('click', handleInstallClick);
    if (this.el.btnSyncInstallPwa) this.el.btnSyncInstallPwa.addEventListener('click', handleInstallClick);

    const checkLocalCache = async () => {
      if (!('caches' in window)) {
        this._setOfflineBadge(false, '⚠️ 当前浏览器不支持离线缓存，请下载单文件离线版');
        return;
      }
      try {
        const names = await caches.keys();
        const activeName = names.filter((n) => n.startsWith('c109-bigsight-3d-')).sort().pop();
        if (!activeName) {
          this._setOfflineBadge(false, '⏳ 正在写入本地离线缓存（请保持联网数秒）…');
          return;
        }
        const cache = await caches.open(activeName);
        const keys = await cache.keys();
        const ver = activeName.replace('c109-bigsight-3d-', '');
        if (keys.length >= 14) {
          this._setOfflineBadge(true, `✅ 离线缓存就绪 (${ver} · ${keys.length} 项 · 断网/飞行模式秒开)`);
        } else {
          this._setOfflineBadge(false, `⏳ 离线缓存写入中 (${keys.length}/16)…`);
        }
      } catch {
        this._setOfflineBadge(false, '⏳ 正在检测本机离线缓存…');
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', (ev) => {
        const d = ev.data || {};
        if (d.type === 'SW_OFFLINE_READY' || d.type === 'SW_CACHE_STATUS') {
          const ver = (d.cacheName || 'v70').replace('c109-bigsight-3d-', '');
          if (d.ready) {
            this._setOfflineBadge(true, `✅ 离线缓存就绪 (${ver} · ${d.cached}/${d.total} · 断网/飞行模式秒开)`);
          }
        } else if (d.type === 'SW_PRECACHE_DONE') {
          const ver = (d.cacheName || 'v70').replace('c109-bigsight-3d-', '');
          if (d.ok) {
            this._setOfflineBadge(true, `✅ 离线缓存已更新 (${ver} · ${d.cached}/${d.total} · 断网秒开)`);
            this._showMapToast(`✅ 本地离线缓存已锁定至最新 (${ver})，会场断网也能秒开！`, 3200);
          } else {
            this._showMapToast('⚠️ 当前网络不通，已保留现有本地离线缓存（正常可用）', 3000);
          }
        }
      });

      const handleRefreshCache = async () => {
        this._showMapToast('🔄 正在检查并锁定最新离线缓存…', 2000);
        try {
          const reg = (await window.__c109SwRegPromise) || (await navigator.serviceWorker.getRegistration('./'));
          if (reg) {
            await reg.update().catch(() => {});
            if (reg.waiting) {
              reg.waiting.postMessage({ type: 'SKIP_WAITING' });
              setTimeout(() => location.reload(), 400);
              return;
            }
            const worker = reg.active || navigator.serviceWorker.controller;
            if (worker) {
              worker.postMessage({ type: 'FORCE_PRECACHE' });
              return;
            }
          }
        } catch { /* ignore */ }
        checkLocalCache();
      };
      if (this.el.btnRefreshOffline) this.el.btnRefreshOffline.addEventListener('click', handleRefreshCache);
      if (this.el.btnSyncRefreshOffline) this.el.btnSyncRefreshOffline.addEventListener('click', handleRefreshCache);

      navigator.serviceWorker.ready.then((reg) => {
        checkLocalCache();
        if (reg.active) reg.active.postMessage({ type: 'GET_CACHE_STATUS' });
      });
    }
    checkLocalCache();
    setTimeout(checkLocalCache, 1800);
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => {
    window.__c109App = new C109App();
  });
} else {
  window.__c109App = new C109App();
}
