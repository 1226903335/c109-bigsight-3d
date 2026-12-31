/**
 * Three.js 3D Architectural Renderer for Tokyo Big Sight · Comic Market 109
 * Features:
 *  - True-to-scale Big Sight landmarks (Conference Tower 4 inverted pyramids, East 1-8 + Galleria, West 1-4 + Atrium + Rooftop, South 1-4, Stations)
 *  - Interactive 3D circle blocks & corporate booth pavilions with crisp canvas labels
 *  - Floor isolation (All / 1F / 2F / 4F), X-Ray shells, and smooth animated Exploded Vertical View
 *  - Multi-floor 3D animated navigation ribbon + streaming chevrons + live GPS/Compass beacon
 */
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import {
  FLOOR_Y,
  FLOOR_EXPLODE_DELTA,
  HALLS,
  HALL_BY_ID,
  CIRCLE_BLOCKS,
  CORPORATE_BOOTHS,
  LANDMARKS,
  ACCESS_GATES,
  NAV_NODES,
  NAV_EDGES,
} from './venue-data.js';
import { KNOWN_CIRCLES } from './circle-catalog.js';
import { CORP_FREEBIE_BY_CODE } from './corp-freebies.js';

/** Short names for landmarks seen from far away */
const LANDMARK_TAGS = {
  lm_kokusai: '国际展示场站',
  lm_bigsight_st: 'Big Sight站',
  lm_eplus_am: '早上换手环',
  lm_eplus_pm: '下午换手环',
  lm_entrance_hall: '灰大玉',
  lm_red_sphere: '红大玉',
  lm_blue_sphere: '蓝大玉',
  lm_west_east_crosswalk: '1F 过马路',
  lm_garden_cosplay: '庭园 Cosplay',
  lm_e7_antenna: '天线广场 Cosplay',
  lm_tft_changing: 'TFT 更衣室',
  lm_west3_outdoor_yard: '西3屋外',
  lm_west4_outdoor_yard: '西4屋外',
};

export class BigSightScene3D {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    this.currentDay = 1;
    this.floorFilter = 'ALL'; // 'ALL' | '1F' | '2F' | '4F'
    this.exploded = false;
    this.explodeProgress = 0;
    this.xrayMode = true;
    this.darkMode = false;
    this.pickLocationMode = false;

    this.selectedBoothId = null;
    this.selectedHallId = null;
    this.hoveredObj = null;

    // Animated camera tween state
    this.camAnim = null;

    // Route & user state
    this.activeRoute = null;
    this.routeBeads = [];
    this.routeChevrons = [];
    this.routeCurve = null;
    this.routeXRayTex = null;

    // First-Person View (FPV) navigation camera state
    this.fpv = {
      active: false,
      pos: new THREE.Vector3(),
      targetPos: new THREE.Vector3(),
      heading: 0,
      targetHeading: 0,
      pitch: -0.07,
      targetPitch: -0.07,
      lookYawOffset: 0,
      lookPitchOffset: 0,
      dragging: false,
      lastDragX: 0,
      lastDragY: 0,
      savedCamPos: null,
      savedTarget: null,
      savedExploded: false,
      savedFloorFilter: 'ALL',
    };

    this.userState = {
      visible: false,
      x: 0,
      z: -72,
      floor: '2F',
      accuracy: 8,
      heading: 0,
      followCamera: false,
    };

    // Groups organized by floor so Exploded View & Floor Filtering animate cleanly!
    this.floorGroups = {
      '1F': new THREE.Group(),
      '2F': new THREE.Group(),
      '4F': new THREE.Group(),
    };
    this.staticGroup = new THREE.Group();
    this.explodeGuideGroup = new THREE.Group();
    this.escalatorGroup = new THREE.Group();
    this.routeGroup = new THREE.Group();
    this.planGroup = new THREE.Group();
    this.pinGroup = new THREE.Group();
    this.userGroup = new THREE.Group();

    // Lookup registries for raycasting & state updates
    this.interactableMeshes = [];
    this.planHitMeshes = [];
    this.planData = null;
    this.planOverlayVisible = false;
    this.planXRayTexList = [];
    this.groundPickPlanes = [];
    this.hallVisuals = new Map();
    this.boothVisuals = new Map();
    this.knownCircleVisuals = [];
    this.freebieHighlightMode = 'off'; // 'off' | 'all' | 'easy' | 'task' | 'tba'
    this.gateVisuals = new Map();
    this.showAllGates = false;
    this._tmpGatePos = new THREE.Vector3();
    this.hallLabels = [];
    this.landmarkLabels = [];
    this.macroLabels = [];
    this.roofShells = [];

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointerDownPos = { x: 0, y: 0 };
    this.clock = new THREE.Clock();

    // Drawing on demand: full frame rate while the view moves, no drawing while it stands still
    this._animTime = 0;
    this._awakeUntil = 0;
    this._dirty = true;
    this._headingDirty = false;
    this._lastRenderAt = 0;
    this._drawnHeading = 0;
    this._pageZoomed = false;
    this._tmpLabelPos = new THREE.Vector3();
    this._drawnCamPos = new THREE.Vector3();
    this._drawnCamQuat = new THREE.Quaternion();
    this._camMovedAt = 0;
    this._movingRatioCap = 2;
    this._slowFrames = 0;
    this.plaques = [];

    this._initRenderer();
    this._initLights();
    this._buildEnvironment();
    this._buildConferenceTower();
    this._buildConcoursesAndStations();
    this._buildHalls();
    this._buildBooths();
    this._buildKnownCircles();
    this._buildLandmarks();
    this._buildAccessGates();
    this._buildEyeLevelLandmarks();
    this._buildExplodeGuides();
    this._buildUserMarker();
    this._bindEvents();

    for (const shell of this.roofShells) {
      shell.renderOrder = 2;
    }

    this.applyDay(1);
    this.resetOverview(false);
    this._redrawAfterPublicCalls();
    this._animate();
  }

  /** Real screen resolution (3x on most phones), so that text on the map is as sharp as text on the page */
  _stillPixelRatio() {
    return Math.min(3, Math.max(2, window.devicePixelRatio || 1));
  }

  /** Full resolution while the camera stands still; fewer pixels while it moves, when nobody reads signs */
  _updatePixelRatio(now, frameGap) {
    const cam = this.camera;
    const moved =
      this._drawnCamPos.distanceToSquared(cam.position) > 1e-6 || 8 * (1 - Math.abs(this._drawnCamQuat.dot(cam.quaternion))) > 1e-6;
    if (moved) {
      this._drawnCamPos.copy(cam.position);
      this._drawnCamQuat.copy(cam.quaternion);
      // A phone that cannot keep up gets a lighter moving picture
      if (now - this._camMovedAt < 200) {
        this._slowFrames = Math.max(0, this._slowFrames + (frameGap > 45 ? 1 : -1));
        if (this._slowFrames > 12 && this._movingRatioCap > 1.25) {
          this._movingRatioCap = this._movingRatioCap > 1.5 ? 1.5 : 1.25;
          this._slowFrames = 0;
        }
      }
      this._camMovedAt = now;
    }
    const still = now - this._camMovedAt > 150;
    if (!still) this._dirty = true; // one more frame is due: the sharp one
    const want = still && !this.fpv.active ? this._stillPixelRatio() : Math.min(this._stillPixelRatio(), this._movingRatioCap);
    if (want !== this.renderer.getPixelRatio()) this.renderer.setPixelRatio(want);
  }

  /** Keep drawing at full frame rate for a moment (touches, camera moves) */
  _wake(ms = 2500) {
    this._awakeUntil = Math.max(this._awakeUntil, performance.now() + ms);
  }

  /** Everything the app can change goes through a public method: redraw after each of them */
  _redrawAfterPublicCalls() {
    for (const name of Object.getOwnPropertyNames(BigSightScene3D.prototype)) {
      // setUserHeading fires up to 60 times a second on a phone and decides for itself
      if (name === 'constructor' || name === 'setUserHeading' || name.startsWith('_') || name.startsWith('get')) continue;
      const method = this[name];
      this[name] = (...args) => {
        this._dirty = true;
        return method.apply(this, args);
      };
    }
  }

  /**
   * While the browser page itself is pinch-zoomed, fingers must scroll and un-zoom the page,
   * otherwise a map that swallows every touch leaves no way back.
   */
  setPageZoomed(zoomed) {
    this._pageZoomed = !!zoomed;
    this.fpv.dragging = false;
    // The container counts as well: the strictest setting among the ancestors wins
    for (const el of [this.container, this.renderer.domElement]) el.style.touchAction = zoomed ? 'auto' : 'none';
    this.controls.enabled = !zoomed && !this.fpv.active;
  }

  _initRenderer() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#dce9f5');
    this.scene.fog = new THREE.Fog('#dce9f5', 850, 2100);

    this.camera = new THREE.PerspectiveCamera(42, w / h, 1, 3500);
    this.camera.position.set(160, 410, 520);

    this.isMobileDevice = window.innerWidth < 900 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    this.renderer = new THREE.WebGLRenderer({ antialias: !this.isMobileDevice, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this._stillPixelRatio());
    // Signs are mostly seen at a slant: without this filter their text smears
    this._anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.renderer.shadowMap.enabled = !this.isMobileDevice;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.container.appendChild(this.renderer.domElement);

    // Auto-recover cleanly if mobile browser reclaims WebGL context in background
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      if (this.activeRoute) this._rebuildRouteMeshes();
      if (this.planData && this.planOverlayVisible) this._rebuildPlanMeshes();
      this._dirty = true;
    });
    document.addEventListener('visibilitychange', () => {
      this._dirty = true;
    });

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.screenSpacePanning = false; // 水平沿地面平移，符合地图单指拖曳手感
    this.controls.panSpeed = 1.05;
    this.controls.rotateSpeed = 0.85;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.PAN,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    this.controls.touches = {
      ONE: THREE.TOUCH.PAN,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };
    this.controls.maxPolarAngle = Math.PI * 0.475;
    this.controls.minDistance = 24;
    this.controls.maxDistance = 1350;
    this.controls.target.set(210, 8, 65);

    this.scene.add(this.staticGroup);
    this.scene.add(this.floorGroups['1F']);
    this.scene.add(this.floorGroups['2F']);
    this.scene.add(this.floorGroups['4F']);
    this.scene.add(this.explodeGuideGroup);
    this.scene.add(this.escalatorGroup);
    this.scene.add(this.planGroup);
    this.scene.add(this.routeGroup);
    this.scene.add(this.pinGroup);
    this.scene.add(this.userGroup);

    this.floorGroups['1F'].position.y = FLOOR_Y['1F'];
    this.floorGroups['2F'].position.y = FLOOR_Y['2F'];
    this.floorGroups['4F'].position.y = FLOOR_Y['4F'];
  }

  _initLights() {
    // Guaranteed ambient floor so NO 3D block face can ever collapse into pitch black on mobile GPUs
    this.ambientLight = new THREE.AmbientLight('#ffffff', 0.68);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight('#ffffff', '#cbd5e1', 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff8eb', 0.95);
    this.sunLight.position.set(320, 520, 260);
    this.sunLight.castShadow = !this.isMobileDevice;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.left = -450;
    this.sunLight.shadow.camera.right = 820;
    this.sunLight.shadow.camera.top = 520;
    this.sunLight.shadow.camera.bottom = -520;
    this.sunLight.shadow.camera.near = 60;
    this.sunLight.shadow.camera.far = 1500;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight('#bae6fd', 0.45);
    this.fillLight.position.set(-280, 220, -240);
    this.scene.add(this.fillLight);
  }

  /**
   * Create crisp Hi-DPI CanvasTexture for floating signs and booth tops
   */
  _makeTextTexture(lines, opts = {}) {
    const {
      bg = 'rgba(15,23,42,0.88)',
      border = '#38bdf8',
      color = '#ffffff',
      subColor = '#cbd5e1',
      fontSize = 34,
      subFontSize = 21,
      width = 512,
      height = 160,
      radius = 22,
      align = 'center',
      scale = 2, // canvas pixels per layout unit
    } = opts;

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    if (bg !== 'transparent') {
      ctx.fillStyle = bg;
      this._roundRect(ctx, 6, 6, width - 12, height - 12, radius);
      ctx.fill();
      if (border) {
        ctx.strokeStyle = border;
        ctx.lineWidth = 5;
        ctx.stroke();
      }
    }

    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    const cx = width / 2;
    const arr = Array.isArray(lines) ? lines : [lines];
    if (arr.length === 1) {
      ctx.font = `700 ${fontSize}px "Noto Sans SC", "Hiragino Sans", "Segoe UI", sans-serif`;
      ctx.fillStyle = color;
      ctx.fillText(arr[0], cx, height / 2, width - 32);
    } else {
      ctx.font = `700 ${fontSize}px "Noto Sans SC", "Hiragino Sans", "Segoe UI", sans-serif`;
      ctx.fillStyle = color;
      ctx.fillText(arr[0], cx, height * 0.37, width - 32);
      ctx.font = `500 ${subFontSize}px "Noto Sans SC", "Hiragino Sans", "Segoe UI", sans-serif`;
      ctx.fillStyle = subColor;
      ctx.fillText(arr[1], cx, height * 0.72, width - 32);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = this._anisotropy;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _makeCautionTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
    ctx.lineWidth = 22;
    for (let i = -256; i < 512; i += 56) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 256, 256);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  _makeLabelSprite(lines, opts = {}, scaleW = 46, scaleH = 15, alwaysOnTop = false) {
    const tex = this._makeTextTexture(lines, opts);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: !alwaysOnTop,
      depthWrite: false,
      // Distance haze and film toning turned white text into grey on grey
      fog: false,
      toneMapped: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(scaleW, scaleH, 1);
    sp.renderOrder = alwaysOnTop ? 45 : 10;
    return sp;
  }

  // ---------- Signs that stay readable: a full plaque when near, a short tag of fixed screen size when far ----------

  /** One-line tag, drawn at 3x the size it has on screen */
  _makeTagTexture(text, { bg, border }) {
    const h = 72;
    const pad = 24;
    const font = `800 43px "Noto Sans SC", "PingFang SC", "Hiragino Sans", "Microsoft YaHei", sans-serif`;
    const canvas = document.createElement('canvas');
    let ctx = canvas.getContext('2d');
    ctx.font = font;
    const w = Math.ceil(ctx.measureText(text).width) + pad * 2;
    canvas.width = w;
    canvas.height = h;
    ctx = canvas.getContext('2d');
    ctx.fillStyle = bg.replace(/[\d.]+\)$/, '0.96)');
    this._roundRect(ctx, 3, 3, w - 6, h - 6, 20);
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.font = font;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return { tex, aspect: w / h };
  }

  /**
   * Register a sprite so that it turns into a short tag when its full plaque would be too small to read.
   * rank: 0 is always shown; higher ranks give way when tags would overlap. px: tag height on screen.
   */
  _addPlaque(sprite, { text, bg, border, rank, px = 21, minFullPx = 170 }) {
    sprite.userData.plaque = {
      sprite,
      text,
      bg,
      border,
      rank,
      px,
      minFullPx,
      full: {
        map: sprite.material.map,
        w: sprite.scale.x,
        h: sprite.scale.y,
        depthTest: sprite.material.depthTest,
        renderOrder: sprite.renderOrder,
      },
      tag: null,
      asTag: false,
      tagOnly: false,
    };
    this.plaques.push(sprite.userData.plaque);
    this.plaques.sort((a, b) => a.rank - b.rank);
  }

  /** New content for a registered sprite */
  _setPlaqueContent(sprite, map, { text, bg, border }) {
    const p = sprite.userData.plaque;
    this._showFullPlaque(p);
    p.full.map?.dispose();
    p.tag?.tex.dispose();
    p.tag = null;
    p.full.map = map;
    Object.assign(p, { text, bg, border });
    sprite.material.map = map;
    sprite.material.needsUpdate = true;
  }

  _showFullPlaque(p) {
    const mat = p.sprite.material;
    mat.visible = true;
    if (!p.asTag) return;
    p.asTag = false;
    mat.map = p.full.map;
    mat.depthTest = p.full.depthTest;
    p.sprite.renderOrder = p.full.renderOrder;
    p.sprite.center.set(0.5, 0.5);
    p.sprite.scale.set(p.full.w, p.full.h, 1);
  }

  /** Runs after the distance rules decided which signs are visible at all */
  _layoutPlaques(pxPerUnit, viewW, viewH) {
    const shown = [];
    for (const p of [...this.plaques]) {
      let visible = p.sprite.visible;
      let root = p.sprite;
      while (root.parent) {
        root = root.parent;
        visible = visible && root.visible;
      }
      if (root !== this.scene) {
        // Pins and route tags are thrown away with their group
        p.tag?.tex.dispose();
        p.full.map?.dispose();
        p.sprite.material.dispose();
        this.plaques.splice(this.plaques.indexOf(p), 1);
        continue;
      }
      if (!visible) continue;
      if (this.fpv.active) {
        this._showFullPlaque(p);
        continue;
      }
      const pos = p.sprite.getWorldPosition(this._tmpLabelPos);
      const depth = -pos.applyMatrix4(this.camera.matrixWorldInverse).z;
      if (depth <= this.camera.near) continue;
      pos.applyMatrix4(this.camera.projectionMatrix);
      const x = ((pos.x + 1) / 2) * viewW;
      const y = ((1 - pos.y) / 2) * viewH;
      const unitPx = pxPerUnit / depth;
      p.wantsTag = p.tagOnly || p.full.w * unitPx < p.minFullPx;
      if (!p.wantsTag) {
        this._showFullPlaque(p);
        const w = p.sprite.scale.x * unitPx;
        const h = p.sprite.scale.y * unitPx;
        shown.push([x - w / 2, y - h / 2, x + w / 2, y + h / 2]);
      } else {
        p.at = { x, y, unitPx };
        if (!p.tag) p.tag = this._makeTagTexture(p.text, p);
      }
      p.laidOut = true;
    }
    for (const p of this.plaques) {
      if (!p.laidOut) continue;
      p.laidOut = false;
      if (!p.wantsTag) continue;
      const mat = p.sprite.material;
      const h = p.px;
      const w = h * p.tag.aspect;
      const { x, y, unitPx } = p.at;
      const gap = mat.visible && p.asTag ? 0 : 3; // a tag already on screen keeps its place, so tags do not flicker
      let spot = null;
      for (const up of [0, 1.1, -1.1]) {
        const cy = y - up * h;
        const box = [x - w / 2 - gap, cy - h / 2 - gap, x + w / 2 + gap, cy + h / 2 + gap];
        if (!shown.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) {
          spot = { up, box };
          break;
        }
      }
      if (!spot && p.rank > 0) {
        mat.visible = false;
        continue;
      }
      if (!spot) spot = { up: 0, box: [x - w / 2, y - h / 2, x + w / 2, y + h / 2] };
      shown.push(spot.box);
      mat.visible = true;
      mat.map = p.tag.tex;
      mat.opacity = 1;
      mat.depthTest = false;
      p.asTag = true;
      p.sprite.renderOrder = 60 - p.rank;
      p.sprite.center.set(0.5, 0.5 - spot.up);
      p.sprite.scale.set(w / unitPx, h / unitPx, 1);
    }
  }

  _buildEnvironment() {
    // Reclaimed Ariake Land Base
    const landGeo = new THREE.PlaneGeometry(2400, 2200);
    this.landMat = new THREE.MeshStandardMaterial({ color: '#e6edf4', roughness: 0.94, metalness: 0.02 });
    const land = new THREE.Mesh(landGeo, this.landMat);
    land.rotation.x = -Math.PI / 2;
    land.position.set(220, -0.6, -20);
    land.receiveShadow = true;
    this.staticGroup.add(land);

    // Subtle Architectural Grid
    this.gridHelper = new THREE.GridHelper(1800, 90, '#cbd5e1', '#d8e3ee');
    this.gridHelper.position.set(220, -0.45, -10);
    this.staticGroup.add(this.gridHelper);

    // Tokyo Bay Waterfront along the SE / South-East coastline
    const bayMat = new THREE.MeshStandardMaterial({
      color: '#60a5fa',
      roughness: 0.22,
      metalness: 0.15,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const baySouth = new THREE.Mesh(new THREE.PlaneGeometry(1800, 620), bayMat);
    baySouth.rotation.x = -Math.PI / 2;
    baySouth.position.set(260, -0.35, 650);
    this.staticGroup.add(baySouth);

    const bayEastSide = new THREE.Mesh(new THREE.PlaneGeometry(660, 420), bayMat);
    bayEastSide.rotation.x = -Math.PI / 2;
    bayEastSide.position.set(500, -0.35, 360);
    this.staticGroup.add(bayEastSide);

    // Sea wall promenade edge
    const seawallMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.8 });
    const seawall1 = new THREE.Mesh(new THREE.BoxGeometry(1080, 1.4, 8), seawallMat);
    seawall1.position.set(220, 0, 342);
    this.staticGroup.add(seawall1);

    // Roads (Ariake Avenue between East 1-6 and East 7-8, West-East Avenue underneath 2F North Concourse, and front avenue)
    const roadMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.92 });
    const laneLineMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    const roadEastNew = new THREE.Mesh(new THREE.PlaneGeometry(28, 360), roadMat);
    roadEastNew.rotation.x = -Math.PI / 2;
    roadEastNew.position.set(552, -0.3, -20);
    this.staticGroup.add(roadEastNew);

    // Public Avenue separating West Hall / Conference Tower and East Hall (passes underneath 2F North Concourse!)
    const roadWestEast = new THREE.Mesh(new THREE.PlaneGeometry(26, 460), roadMat);
    roadWestEast.rotation.x = -Math.PI / 2;
    roadWestEast.position.set(172, -0.28, 70);
    roadWestEast.receiveShadow = true;
    this.staticGroup.add(roadWestEast);

    // Crisp white road shoulder lines + dashed center lane divider on West-East Avenue
    for (const sx of [160.2, 183.8]) {
      const edgeLine = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 456), laneLineMat);
      edgeLine.rotation.x = -Math.PI / 2;
      edgeLine.position.set(sx, -0.22, 70);
      this.staticGroup.add(edgeLine);
    }
    for (let rz = -146; rz <= 284; rz += 16) {
      if (rz > 64 && rz < 92) continue; // Keep zebra crossing zone clean!
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 7.5), laneLineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(172, -0.22, rz);
      this.staticGroup.add(dash);
    }

    const roadFront = new THREE.Mesh(new THREE.PlaneGeometry(920, 26), roadMat);
    roadFront.rotation.x = -Math.PI / 2;
    roadFront.position.set(220, -0.3, -160);
    this.staticGroup.add(roadFront);

    // East Parking / Morning Waiting Area (東駐車場 - C109 East Morning Queue!)
    const parkMat = new THREE.MeshStandardMaterial({ color: '#d1fae5', roughness: 0.92 });
    const eastQueue = new THREE.Mesh(new THREE.PlaneGeometry(190, 120), parkMat);
    eastQueue.rotation.x = -Math.PI / 2;
    eastQueue.position.set(780, -0.25, -80);
    this.staticGroup.add(eastQueue);
    const eastQueueLbl = this._makeLabelSprite(
      ['东停车场 待機列', '東駐車場 (午前/アーリー待機)'],
      { bg: 'rgba(15, 118, 110, 0.85)', border: '#5eead4', fontSize: 28, subFontSize: 19 },
      54,
      16
    );
    eastQueueLbl.position.set(780, 14, -80);
    this.staticGroup.add(eastQueueLbl);
    this.macroLabels.push(eastQueueLbl);
    this._addPlaque(eastQueueLbl, { text: '东停车场待机列', bg: 'rgba(15, 118, 110, 0.85)', border: '#5eead4', rank: 3 });

    // Symbol Promenade Park (西南待机列)
    const westQueue = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), parkMat);
    westQueue.rotation.x = -Math.PI / 2;
    westQueue.position.set(-140, -0.25, -280);
    this.staticGroup.add(westQueue);
    const westQueueLbl = this._makeLabelSprite(
      ['公园西南待機列', 'シンボルプロムナード公園'],
      { bg: 'rgba(15, 118, 110, 0.85)', border: '#5eead4', fontSize: 28, subFontSize: 19 },
      54,
      16
    );
    westQueueLbl.position.set(-140, 14, -280);
    this.staticGroup.add(westQueueLbl);
    this.macroLabels.push(westQueueLbl);
    this._addPlaque(westQueueLbl, { text: '西南待机列', bg: 'rgba(15, 118, 110, 0.85)', border: '#5eead4', rank: 3 });

    // Elevated Yurikamome Monorail Viaduct
    const railMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.65, metalness: 0.2 });
    const railTrack = new THREE.Mesh(new THREE.BoxGeometry(880, 2.2, 9), railMat);
    railTrack.position.set(-110, 11, -182);
    railTrack.rotation.y = 0.08;
    railTrack.castShadow = true;
    this.staticGroup.add(railTrack);

    // Pick planes per floor for click-to-set-position mode
    for (const fl of ['1F', '2F', '4F']) {
      const pickPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(1400, 1200),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      pickPlane.rotation.x = -Math.PI / 2;
      pickPlane.position.set(220, 0.1, 40);
      pickPlane.userData = { isGroundPickPlane: true, floor: fl };
      this.floorGroups[fl].add(pickPlane);
      this.groundPickPlanes.push(pickPlane);
    }
  }

  /**
   * Iconic Tokyo Big Sight Conference Tower (4 Inverted Metallic Pyramids!)
   */
  _buildConferenceTower() {
    const towerGroup = new THREE.Group();

    const podiumMat = new THREE.MeshLambertMaterial({ color: '#e2e8f0' });
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: '#dce5f2',
      roughness: 0.42,
      metalness: 0.14,
      flatShading: true,
    });
    const glassDarkMat = new THREE.MeshStandardMaterial({
      color: '#3b6ea5',
      roughness: 0.28,
      metalness: 0.18,
    });

    // Base Podium (1F Women's Changing Room / Central Terminal)
    const podium = new THREE.Mesh(new THREE.BoxGeometry(88, 8, 76), podiumMat);
    podium.position.set(0, 4, 0);
    podium.castShadow = true;
    podium.receiveShadow = true;
    towerGroup.add(podium);

    // 4 Support Legs soaring from 2F to the inverted pyramids
    const legGeo = new THREE.BoxGeometry(10, 28, 10);
    const legOffsets = [
      [-28, -22], [28, -22], [-28, 22], [28, 22],
    ];
    for (const [lx, lz] of legOffsets) {
      const leg = new THREE.Mesh(legGeo, podiumMat);
      leg.position.set(lx, 22, lz);
      leg.castShadow = true;
      towerGroup.add(leg);
    }

    // Central core glass shaft (raised above 2F Entrance Hall so First-Person walkthrough has an open concourse!)
    const core = new THREE.Mesh(new THREE.BoxGeometry(44, 14, 34), glassDarkMat);
    core.position.set(0, 25, 0);
    towerGroup.add(core);

    // 4 Iconic Inverted Pyramids (Big Sight signature silhouette!)
    // ConeGeometry(radius, height, 4) rotated upside down makes a sharp 4-sided inverted pyramid!
    const pyrGeo = new THREE.ConeGeometry(24, 28, 4);
    const pyrPositions = [
      [-17, 45, -17],
      [17, 45, -17],
      [-17, 45, 17],
      [17, 45, 17],
    ];
    for (const [px, py, pz] of pyrPositions) {
      const pyr = new THREE.Mesh(pyrGeo, titaniumMat);
      pyr.position.set(px, py, pz);
      pyr.rotation.x = Math.PI; // invert!
      pyr.rotation.y = Math.PI / 4; // square align!
      pyr.castShadow = true;
      pyr.receiveShadow = true;
      towerGroup.add(pyr);

      // Subtle wireframe edge highlight for architectural crispness
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(pyrGeo),
        new THREE.LineBasicMaterial({ color: '#475569', transparent: true, opacity: 0.45, depthWrite: false })
      );
      edges.position.copy(pyr.position);
      edges.rotation.copy(pyr.rotation);
      towerGroup.add(edges);

      // Glass crown cap
      const cap = new THREE.Mesh(new THREE.BoxGeometry(31, 2.5, 31), glassDarkMat);
      cap.position.set(px, py + 14.5, pz);
      towerGroup.add(cap);
    }

    // Conference Tower label (compact & automatically dimmed during active route navigation)
    const confLabel = this._makeLabelSprite(
      ['会议栋 (倒金字塔)', '1F女子更衣室・救护 · 6F男子 · 7F寄存'],
      { bg: 'rgba(15, 23, 42, 0.86)', border: '#94a3b8', fontSize: 28, subFontSize: 18 },
      44,
      12
    );
    confLabel.position.set(0, 69, 0);
    towerGroup.add(confLabel);
    this.macroLabels.push(confLabel);
    this._addPlaque(confLabel, { text: '会议栋', bg: 'rgba(15, 23, 42, 0.86)', border: '#94a3b8', rank: 2 });

    this.staticGroup.add(towerGroup);
  }

  /**
   * Build 2F Entrance Plaza, Concourses, East Galleria (with moving walkways),
   * South 2F Walkway, Link Space, West Atrium, and Train Stations
   */
  _buildConcoursesAndStations() {
    const deckMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.72, metalness: 0.06 });
    const plazaMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.8 });
    const glassRoofMat = new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const movingWalkMat = new THREE.MeshStandardMaterial({
      color: '#0ea5e9',
      emissive: '#0284c7',
      emissiveIntensity: 0.25,
      roughness: 0.4,
    });

    const f2 = this.floorGroups['2F'];
    const f1 = this.floorGroups['1F'];

    // 1. Entrance Plaza (2F outdoor)
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(118, 1.4, 78), plazaMat);
    plaza.position.set(0, -0.7, -76);
    plaza.receiveShadow = true;
    f2.add(plaza);

    // Giant Saw Sculpture (Big Sight famous plaza monument!)
    const sawBlade = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 16, 4.5),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.18, roughness: 0.32 })
    );
    sawBlade.position.set(-28, 7, -86);
    sawBlade.rotation.z = -0.32;
    f2.add(sawBlade);
    const sawHandle = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 5.5, 5.5),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 })
    );
    sawHandle.position.set(-24.8, 15.2, -86);
    sawHandle.rotation.z = -0.32;
    f2.add(sawHandle);

    // 2. Entrance Hall floor (2F) — with real stairwell cutout around conf_1f <-> conf_2f_esc_top (x:-28..-20, z:-14..12)
    const addDeckPart = (parent, x1, x2, z1, z2, thick = 1.2) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x2 - x1, thick, z2 - z1), deckMat);
      m.position.set((x1 + x2) / 2, -thick / 2, (z1 + z2) / 2);
      m.receiveShadow = true;
      parent.add(m);
    };
    addDeckPart(f2, -44, -28, -37, 37, 1.2); // west wing
    addDeckPart(f2, -20, 44, -37, 37, 1.2);  // main central hall (Grey Big Sphere & Info desk)
    addDeckPart(f2, -28, -20, -37, -14, 1.2); // north bridge around stairwell
    addDeckPart(f2, -28, -20, 12, 37, 1.2);   // south landing at top of conf_1f escalator

    // 3. North Concourse Bridge (2F connecting Entrance Hall -> East Galleria)
    const northBridge = new THREE.Mesh(new THREE.BoxGeometry(184, 1.2, 22), deckMat);
    northBridge.position.set(134, -0.6, 0);
    northBridge.receiveShadow = true;
    f2.add(northBridge);
    const northGlass = new THREE.Mesh(new THREE.BoxGeometry(180, 9, 22), glassRoofMat);
    northGlass.position.set(134, 4.5, 0);
    f2.add(northGlass);
    this.roofShells.push(northGlass);
    // Moving walkway strips + stainless steel side handrails (recognizable Big Sight landmark in FPV!)
    const railSteelMat = new THREE.MeshLambertMaterial({ color: '#94a3b8' });
    const mwNorth = new THREE.Mesh(new THREE.BoxGeometry(156, 0.25, 3.2), movingWalkMat);
    mwNorth.position.set(134, 0.15, 0);
    f2.add(mwNorth);
    for (const rz of [-1.9, 1.9]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(156, 1.0, 0.25), railSteelMat);
      r.position.set(134, 0.65, rz);
      f2.add(r);
    }

    // 4. East Galleria (2F balcony z:-15..+8 leaving open south & east escalator drop-offs + 1F lower boulevard)
    const galleria2F = new THREE.Mesh(new THREE.BoxGeometry(301, 1.2, 23), deckMat);
    galleria2F.position.set(375.5, -0.6, -3.5);
    galleria2F.receiveShadow = true;
    f2.add(galleria2F);

    const galleriaGlass = new THREE.Mesh(new THREE.BoxGeometry(318, 11, 30), glassRoofMat);
    galleriaGlass.position.set(385, 5.5, 0);
    f2.add(galleriaGlass);
    this.roofShells.push(galleriaGlass);

    const mwGalleria = new THREE.Mesh(new THREE.BoxGeometry(272, 0.25, 4), movingWalkMat);
    mwGalleria.position.set(381, 0.15, 0);
    f2.add(mwGalleria);
    for (const rz of [-2.3, 2.3]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(272, 1.0, 0.25), railSteelMat);
      r.position.set(381, 0.65, rz);
      f2.add(r);
    }

    const galleria1F = new THREE.Mesh(new THREE.BoxGeometry(330, 0.6, 30), deckMat);
    galleria1F.position.set(390, -0.3, 0);
    galleria1F.receiveShadow = true;
    f1.add(galleria1F);

    // Bridge/Passage to East 7-8 + Link Space (1F)
    const e78Passage = new THREE.Mesh(new THREE.BoxGeometry(62, 0.8, 20), deckMat);
    e78Passage.position.set(556, 0, 0);
    f1.add(e78Passage);
    const linkFloor = new THREE.Mesh(new THREE.BoxGeometry(118, 0.8, 26), deckMat);
    linkFloor.position.set(634, 0, 0);
    linkFloor.receiveShadow = true;
    f1.add(linkFloor);
    const linkRoof = new THREE.Mesh(new THREE.BoxGeometry(116, 11, 26), glassRoofMat);
    linkRoof.position.set(634, 5.5, 0);
    f1.add(linkRoof);
    this.roofShells.push(linkRoof);

    // 5. South Concourse (2F connecting Entrance Hall -> West Atrium)
    const southConc = new THREE.Mesh(new THREE.BoxGeometry(36, 1.2, 72), deckMat);
    southConc.position.set(8, -0.6, 72);
    f2.add(southConc);
    const southConcGlass = new THREE.Mesh(new THREE.BoxGeometry(36, 8, 70), glassRoofMat);
    southConcGlass.position.set(8, 4, 72);
    f2.add(southConcGlass);
    this.roofShells.push(southConcGlass);

    // 6. West Atrium (central open glass hall between West 1 and West 2)
    const atriumFloor = new THREE.Mesh(new THREE.BoxGeometry(58, 0.7, 116), deckMat);
    atriumFloor.position.set(8, -0.35, 152);
    atriumFloor.receiveShadow = true;
    f1.add(atriumFloor);

    const atrium2FBalcony = new THREE.Mesh(new THREE.BoxGeometry(58, 1.0, 20), deckMat);
    atrium2FBalcony.position.set(8, -0.5, 106);
    f2.add(atrium2FBalcony);

    const atriumGlass = new THREE.Mesh(new THREE.BoxGeometry(56, 18.5, 56), glassRoofMat);
    atriumGlass.position.set(8, 9.25, 168);
    atriumGlass.renderOrder = 2;
    f1.add(atriumGlass);
    this.roofShells.push(atriumGlass);

    // 7. South 2F Concourse Walkway (with metallic side guardrails so FPV clearly sees the elevated bridge!)
    const guardrailMat = new THREE.MeshLambertMaterial({ color: '#64748b' });
    const buildWalkwaySegment = (p1, p2, width, group) => {
      const dx = p2[0] - p1[0];
      const dz = p2[1] - p1[1];
      const len = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);
      const mx = (p1[0] + p2[0]) / 2;
      const mz = (p1[1] + p2[1]) / 2;

      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 1.2, len), deckMat);
      mesh.position.set(mx, -0.6, mz);
      mesh.rotation.y = yaw;
      mesh.receiveShadow = true;
      group.add(mesh);

      // Left & right low safety guardrails
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      for (const side of [-1, 1]) {
        const off = side * (width / 2 - 0.35);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.25, len), guardrailMat);
        rail.position.set(mx + cosY * off, 0.65, mz - sinY * off);
        rail.rotation.y = yaw;
        group.add(rail);
      }

      const canopy = new THREE.Mesh(new THREE.BoxGeometry(width, 6, len), glassRoofMat);
      canopy.position.set(mx, 3, mz);
      canopy.rotation.y = yaw;
      group.add(canopy);
      this.roofShells.push(canopy);
    };

    buildWalkwaySegment([-36, -66], [-96, 58], 14, f2);
    buildWalkwaySegment([-96, 58], [-100, 178], 16, f2);
    // West Atrium 2F <-> South 2F North connecting bridge (exact match for west_atrium_2f <-> south_2f_north!)
    buildWalkwaySegment([8, 112], [-99, 112], 14, f2);

    // South 2F foyer strip (x:-100..-87 leaving west escalator drop-off cleanly open!)
    const southFoyer2F = new THREE.Mesh(new THREE.BoxGeometry(14, 1.2, 152), deckMat);
    southFoyer2F.position.set(-93, -0.6, 232);
    southFoyer2F.receiveShadow = true;
    f2.add(southFoyer2F);

    // West 4F Foyer Lobby with REAL OPEN ATRIUM VOID (x:-13..+24, z:116..158) + Glass Atrium Guardrails!
    const f4 = this.floorGroups['4F'];
    addDeckPart(f4, -22, 38, 158, 206, 1.0); // Main 4F Foyer south of open atrium (connects West 3 & West 4!)
    addDeckPart(f4, 24, 38, 114, 158, 1.0);  // East 4F Gallery walkway leading north to Rooftop Cosplay area
    addDeckPart(f4, -22, -13, 114, 158, 1.0); // West 4F balcony gallery

    // West 3 & West 4 Elevated 4F Outdoor Truck Yards (トラックヤード · Corporate Outdoor Overflow Queues!)
    const yardMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.9, metalness: 0.04 });
    const yardStripeMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#d97706',
      emissiveIntensity: 0.25,
      roughness: 0.5,
    });
    // 1) West 3 Outdoor Truck Yard (East exterior of West 3 Hall, directly behind 1111/1141/1151 GRYPHLINE!)
    const w3YardLm = LANDMARKS.find((l) => l.id === 'lm_west3_outdoor_yard');
    const w3YardPad = new THREE.Mesh(new THREE.BoxGeometry(24, 1.0, 72), yardMat);
    w3YardPad.position.set(118, -0.5, 178);
    w3YardPad.receiveShadow = true;
    f4.add(w3YardPad);
    const w3YardBorder = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(24.3, 1.3, 72.3)),
      new THREE.LineBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.95, depthWrite: false })
    );
    w3YardBorder.position.set(118, 0.25, 178);
    f4.add(w3YardBorder);
    // Open shutter portal & queue-zone highlight right behind No.1151 GRYPHLINE (x=106.4, z=196.2)
    const w3ShutterPostL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.2, 0.9), yardStripeMat);
    w3ShutterPostL.position.set(106.4, 3.1, 192.2);
    const w3ShutterPostR = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.2, 0.9), yardStripeMat);
    w3ShutterPostR.position.set(106.4, 3.1, 200.2);
    const w3ShutterHeader = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 8.9), yardStripeMat);
    w3ShutterHeader.position.set(106.4, 6.1, 196.2);
    f4.add(w3ShutterPostL, w3ShutterPostR, w3ShutterHeader);
    // Queue zone lane bars extending out from 1151 shutter onto the 4F outdoor truck yard
    for (let i = 0; i < 4; i++) {
      const lane = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 14), yardStripeMat);
      lane.position.set(110.5 + i * 4.5, 0.08, 196.2);
      f4.add(lane);
      if (w3YardLm) {
        lane.userData = { kind: 'landmark', landmark: w3YardLm };
        this.interactableMeshes.push(lane);
      }
    }
    if (w3YardLm) {
      for (const m of [w3YardPad, w3ShutterPostL, w3ShutterPostR, w3ShutterHeader]) {
        m.userData = { kind: 'landmark', landmark: w3YardLm };
        this.interactableMeshes.push(m);
      }
    }

    // 2) West 4 Outdoor Truck Yard (South exterior of West 4 Hall, directly behind 1351 Hasunosora & 1361 Silver Palace)
    const w4YardLm = LANDMARKS.find((l) => l.id === 'lm_west4_outdoor_yard');
    const w4YardPad = new THREE.Mesh(new THREE.BoxGeometry(64, 1.0, 20), yardMat);
    w4YardPad.position.set(-56, -0.5, 226);
    w4YardPad.receiveShadow = true;
    f4.add(w4YardPad);
    const w4YardBorder = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(64.3, 1.3, 20.3)),
      new THREE.LineBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.9, depthWrite: false })
    );
    w4YardBorder.position.set(-56, 0.25, 226);
    f4.add(w4YardBorder);
    if (w4YardLm) {
      w4YardPad.userData = { kind: 'landmark', landmark: w4YardLm };
      this.interactableMeshes.push(w4YardPad);
    }

    // Sleek glass + stainless guardrails framing the open West Atrium drop-off on 4F (with gaps for x=-6 & x=+18 escalators)
    const atriumRailGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      roughness: 0.12,
      metalness: 0.08,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const addGlassRailing = (parent, x1, z1, x2, z2) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.8) return;
      const yaw = Math.atan2(dx, dz);
      const mx = (x1 + x2) / 2;
      const mz = (z1 + z2) / 2;
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, len), atriumRailGlassMat);
      glass.position.set(mx, 0.58, mz);
      glass.rotation.y = yaw;
      parent.add(glass);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, len), railSteelMat);
      bar.position.set(mx, 1.18, mz);
      bar.rotation.y = yaw;
      parent.add(bar);
    };
    // West 4F south atrium edge (z=158): open bays at x=-6 (4F->1F down) and x=+18 (2F->4F up)!
    addGlassRailing(f4, -13, 158, -8.1, 158);
    addGlassRailing(f4, -3.9, 158, 15.9, 158);
    addGlassRailing(f4, 20.1, 158, 24, 158);
    addGlassRailing(f4, 24, 158, 24, 116);
    addGlassRailing(f4, -13, 158, -13, 116);
    // East Galleria 2F south balcony edge (z=8): open bays at x=245, 280, 380, 480!
    addGlassRailing(f2, 225, 8, 242.8, 8);
    addGlassRailing(f2, 247.2, 8, 277.8, 8);
    addGlassRailing(f2, 282.2, 8, 377.8, 8);
    addGlassRailing(f2, 382.2, 8, 477.8, 8);
    addGlassRailing(f2, 482.2, 8, 526, 8);
    // Central Entrance Hall 2F stairwell railing around conf_1f escalator opening (x:-28..-20, z:-14..12)
    addGlassRailing(f2, -28, -14, -20, -14);
    addGlassRailing(f2, -28, -14, -28, 12);
    addGlassRailing(f2, -20, -14, -20, 12);

    // South 4F Exterior Foyer walkway (x:-106..-94 so east escalator bay at x=-91 climbs unobstructed!)
    const south4FFoyer = new THREE.Mesh(new THREE.BoxGeometry(12, 1.0, 150), deckMat);
    south4FFoyer.position.set(-100, -0.5, 232);
    south4FFoyer.receiveShadow = true;
    f4.add(south4FFoyer);
    // Side landing platform connecting South 4F escalator top (-91, 194) cleanly onto South 4F foyer
    addDeckPart(f4, -95, -88, 190, 199, 1.0);

    // 1F West Atrium <-> Conference 1F indoor passage floor (matches 1F peak detour!)
    const west1FPassage = new THREE.Mesh(new THREE.BoxGeometry(16, 0.7, 152), deckMat);
    west1FPassage.position.set(8, -0.35, 62);
    f1.add(west1FPassage);
    const conf1FLink = new THREE.Mesh(new THREE.BoxGeometry(40, 0.7, 16), deckMat);
    conf1FLink.position.set(-8, -0.35, -12);
    f1.add(conf1FLink);

    // 1F West <-> East Outdoor Road-Crossing Sidewalk, Zebra Crosswalk (横断歩道) & Pedestrian Traffic Lights!
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.85 });
    const zebraMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const curbYellowMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.5 });
    const poleMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.65, roughness: 0.35 });
    const signalBoxMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 });
    const greenLightMat = new THREE.MeshBasicMaterial({ color: '#22c55e' });
    const redLightMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });

    // West side paved outdoor promenade (from West 1F corridor & West 1 east corner to West crosswalk curb)
    const walkWestSide = new THREE.Mesh(new THREE.BoxGeometry(148, 0.4, 11), sidewalkMat);
    walkWestSide.position.set(85, -0.2, 78);
    walkWestSide.receiveShadow = true;
    f1.add(walkWestSide);
    const walkWestSpur = new THREE.Mesh(new THREE.BoxGeometry(18, 0.4, 16), sidewalkMat);
    walkWestSpur.position.set(112, -0.2, 88);
    walkWestSpur.receiveShadow = true;
    f1.add(walkWestSpur);

    // East side paved outdoor promenade (from East crosswalk curb to East 1 west exterior gate)
    const walkEastSide = new THREE.Mesh(new THREE.BoxGeometry(47, 0.4, 11), sidewalkMat);
    walkEastSide.position.set(208.5, -0.2, 78);
    walkEastSide.receiveShadow = true;
    f1.add(walkEastSide);
    const walkEastNorth = new THREE.Mesh(new THREE.BoxGeometry(20, 0.4, 62), sidewalkMat);
    walkEastNorth.position.set(228, -0.2, 52);
    walkEastNorth.receiveShadow = true;
    f1.add(walkEastNorth);

    // Zebra Crosswalk Stripes across the West-East Public Avenue (X: 159..185, Z: 73..83)
    const crossLm = LANDMARKS.find((l) => l.id === 'lm_west_east_crosswalk');
    for (let i = 0; i < 6; i++) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(22.5, 0.08, 1.05), zebraMat);
      stripe.position.set(172, 0.02, 73.7 + i * 1.72);
      if (crossLm) {
        stripe.userData = { kind: 'landmark', landmark: crossLm };
        this.interactableMeshes.push(stripe);
      }
      f1.add(stripe);
    }
    // Yellow tactile curb plates & stop bars flanking the zebra crossing
    for (const cx of [158.8, 185.2]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 11.4), curbYellowMat);
      curb.position.set(cx, 0.05, 78);
      f1.add(curb);
    }
    for (const sz of [71.2, 84.8]) {
      const stopBar = new THREE.Mesh(new THREE.BoxGeometry(24, 0.08, 0.65), zebraMat);
      stopBar.position.set(172, 0.02, sz);
      f1.add(stopBar);
    }
    // 4 Pedestrian Traffic Signal Poles (歩行者用信号機) at crosswalk corners
    const sigCoords = [
      [157.5, 72.2], [157.5, 83.8], [186.5, 72.2], [186.5, 83.8],
    ];
    for (const [sx, sz] of sigCoords) {
      const sGrp = new THREE.Group();
      sGrp.position.set(sx, 0, sz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 5.2, 8), poleMat);
      pole.position.y = 2.6;
      sGrp.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.55, 0.65), signalBoxMat);
      head.position.y = 4.65;
      sGrp.add(head);
      const redLens = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 0.42), redLightMat);
      redLens.position.y = 4.95;
      sGrp.add(redLens);
      const greenLens = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 0.42), greenLightMat);
      greenLens.position.y = 4.35;
      sGrp.add(greenLens);
      f1.add(sGrp);
    }

    // West <-> South 1F & 4F connector bridges
    const ws1F = new THREE.Mesh(new THREE.BoxGeometry(22, 0.8, 22), deckMat);
    ws1F.position.set(-97, 0, 198);
    f1.add(ws1F);
    const ws4F = new THREE.Mesh(new THREE.BoxGeometry(22, 1.0, 20), deckMat);
    ws4F.position.set(-95, -0.5, 190);
    f4.add(ws4F);

    // 8. Train Station Walkways, TFT West Hall 2F Bridge & Station Buildings (2F)
    buildWalkwaySegment([-235, -185], [-175, -165], 10, f2);
    buildWalkwaySegment([-175, -165], [-85, -110], 11, f2);
    buildWalkwaySegment([-85, -110], [-36, -78], 11, f2);
    buildWalkwaySegment([49, -410], [24, -225], 14, f2);
    buildWalkwaySegment([24, -225], [8, -108], 14, f2);

    const stMat = new THREE.MeshLambertMaterial({ color: '#475569' });
    const stAccentMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.35 });

    // TFT West Hall (2F Changing Rooms Hall 500/1000 & Cloakroom, west of Big Sight Station — C109CtlgNotes P11/22/26)
    const tftLm = LANDMARKS.find((l) => l.id === 'lm_tft_changing');
    const tftMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55, metalness: 0.2 });
    const tftMesh = new THREE.Mesh(new THREE.BoxGeometry(42, 14, 34), tftMat);
    tftMesh.position.set(-245, 7, -190);
    tftMesh.castShadow = true;
    tftMesh.receiveShadow = true;
    if (tftLm) {
      tftMesh.userData = { kind: 'landmark', landmark: tftLm };
      this.interactableMeshes.push(tftMesh);
    }
    f2.add(tftMesh);
    const tftTrim = new THREE.Mesh(
      new THREE.BoxGeometry(43, 1.4, 35),
      new THREE.MeshStandardMaterial({ color: '#f472b6', emissive: '#db2777', emissiveIntensity: 0.35 })
    );
    tftTrim.position.set(-245, 14.4, -190);
    f2.add(tftTrim);

    // Official Outdoor Cosplay Areas #3 & #4 (1F: Conference Tower Garden 庭園 & East 7 Antenna Site — C109CtlgNotes P16/P24)
    const gardenLm = LANDMARKS.find((l) => l.id === 'lm_garden_cosplay');
    const gardenLawn = new THREE.Mesh(
      new THREE.BoxGeometry(46, 0.5, 36),
      new THREE.MeshStandardMaterial({ color: '#bbf7d0', roughness: 0.9 })
    );
    gardenLawn.position.set(62, -0.1, -54);
    gardenLawn.receiveShadow = true;
    if (gardenLm) {
      gardenLawn.userData = { kind: 'landmark', landmark: gardenLm };
      this.interactableMeshes.push(gardenLawn);
    }
    f1.add(gardenLawn);
    const gardenBorder = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(46.4, 1.6, 36.4)),
      new THREE.LineBasicMaterial({ color: '#db2777', transparent: true, opacity: 0.9, depthWrite: false })
    );
    gardenBorder.position.set(62, 0.8, -54);
    f1.add(gardenBorder);

    const antLm = LANDMARKS.find((l) => l.id === 'lm_e7_antenna');
    const antPad = new THREE.Mesh(
      new THREE.BoxGeometry(28, 0.5, 58),
      new THREE.MeshStandardMaterial({ color: '#fce7f3', roughness: 0.88 })
    );
    antPad.position.set(714, -0.1, -62);
    antPad.receiveShadow = true;
    if (antLm) {
      antPad.userData = { kind: 'landmark', landmark: antLm };
      this.interactableMeshes.push(antPad);
    }
    f1.add(antPad);
    const antBorder = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(28.4, 1.6, 58.4)),
      new THREE.LineBasicMaterial({ color: '#db2777', transparent: true, opacity: 0.9, depthWrite: false })
    );
    antBorder.position.set(714, 0.8, -62);
    f1.add(antBorder);

    // Tokyo Big Sight Station (Yurikamome)
    const stYuri = new THREE.Mesh(new THREE.BoxGeometry(58, 11, 22), stMat);
    stYuri.position.set(-175, 5, -168);
    stYuri.rotation.y = 0.08;
    stYuri.castShadow = true;
    f2.add(stYuri);
    const stYuriTrim = new THREE.Mesh(new THREE.BoxGeometry(60, 1.4, 23), stAccentMat);
    stYuriTrim.position.set(-175, 10.6, -168);
    stYuriTrim.rotation.y = 0.08;
    f2.add(stYuriTrim);

    // Kokusai-Tenjijo Station (Rinkai Line)
    const stRinkai = new THREE.Mesh(new THREE.BoxGeometry(72, 13, 28), stMat);
    stRinkai.position.set(49, 6, -415);
    stRinkai.castShadow = true;
    f2.add(stRinkai);
    const stRinkaiTrim = new THREE.Mesh(new THREE.BoxGeometry(74, 1.6, 29), stAccentMat);
    stRinkaiTrim.position.set(49, 12.6, -415);
    f2.add(stRinkaiTrim);

    // Official C109 eplus QR Ticket -> Wristband Exchange Booths (NEW C109 location west of Rinkai Station + Entrance Plaza PM/Next-Day)
    const eplusDeckMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.78 });
    const eplusWallMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55 });
    const eplusRoofMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      roughness: 0.35,
      emissive: '#be123c',
      emissiveIntensity: 0.22,
    });
    const eplusGoldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      roughness: 0.3,
      metalness: 0.35,
    });
    const addEplusPavilion = (lmId, x, z, w, d, h) => {
      const lm = LANDMARKS.find((l) => l.id === lmId);
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);
      const pad = new THREE.Mesh(new THREE.BoxGeometry(w + 8, 1.0, d + 8), eplusDeckMat);
      pad.position.set(0, -0.5, 0);
      grp.add(pad);
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), eplusWallMat);
      body.position.set(0, h / 2, 0);
      body.castShadow = true;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 2.6, 1.5, d + 2.6), eplusRoofMat);
      roof.position.set(0, h + 0.75, 0);
      roof.castShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 3.0, 0.5, d + 3.0), eplusGoldMat);
      trim.position.set(0, h + 1.75, 0);
      if (lm) {
        for (const m of [pad, body, roof, trim]) {
          m.userData = { kind: 'landmark', landmark: lm };
          this.interactableMeshes.push(m);
        }
      }
      grp.add(body, roof, trim);
      f2.add(grp);
    };
    // Morning eplus QR Exchange (8:00-12:30, immediately west of Rinkai Kokusai-Tenjijo Station, connected by promenade spur)
    buildWalkwaySegment([49, -410], [-10, -386], 11, f2);
    buildWalkwaySegment([-10, -386], [24, -225], 11, f2);
    addEplusPavilion('lm_eplus_am', -10, -386, 20, 14, 7.5);
    // Afternoon / Next-Day Advance eplus QR Exchange (12:30~ / 13:30~, Entrance Plaza below inverted pyramid)
    addEplusPavilion('lm_eplus_pm', -18, -84, 13, 9, 5.5);
  }

  /**
   * Build all 17 Tokyo Big Sight Exhibition Halls & Rooftop with architectural clarity
   */
  _buildHalls() {
    const cautionTex = this._makeCautionTexture();

    for (const hall of HALLS) {
      const parent = this.floorGroups[hall.floor];
      const hallGroup = new THREE.Group();
      hallGroup.position.set(hall.x, 0, hall.z);

      const isClosed = hall.status === 'closed';
      const isRooftop = hall.id === 'rooftop';

      // 1. Floor Slab (clickable!)
      const floorColor = isClosed
        ? '#475569'
        : isRooftop
          ? '#fdf2f8'
          : hall.type === 'corporate'
            ? '#fffbeb'
            : hall.type === 'cosplay'
              ? '#fdf2f8'
              : '#f8fafc';

      const floorMat = new THREE.MeshStandardMaterial({
        color: floorColor,
        roughness: 0.78,
        metalness: 0.05,
        map: isClosed ? cautionTex : null,
      });
      const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(hall.w, 1.0, hall.d), floorMat);
      floorSlab.position.y = -0.5;
      floorSlab.receiveShadow = true;
      floorSlab.userData = { kind: 'hall', hallId: hall.id };
      hallGroup.add(floorSlab);
      this.interactableMeshes.push(floorSlab);

      // Colored perimeter frame around hall floor for instant visual wing identification
      const borderEdge = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(hall.w + 0.4, 1.4, hall.d + 0.4)),
        new THREE.LineBasicMaterial({ color: hall.color, transparent: true, opacity: isClosed ? 0.85 : 0.92, depthWrite: false })
      );
      borderEdge.position.y = 0.2;
      borderEdge.renderOrder = 1;
      hallGroup.add(borderEdge);

      // 2. Architectural Translucent Shell / Roof (X-Ray friendly!)
      let shellMesh = null;
      let wireMesh = null;
      if (!isRooftop) {
        const shellMat = isClosed
          ? new THREE.MeshStandardMaterial({
              map: cautionTex,
              color: '#94a3b8',
              roughness: 0.85,
            })
          : new THREE.MeshPhysicalMaterial({
              color: hall.accent,
              roughness: 0.25,
              metalness: 0.05,
              transparent: true,
              opacity: 0.14,
              depthWrite: false,
              side: THREE.DoubleSide,
            });

        shellMesh = new THREE.Mesh(new THREE.BoxGeometry(hall.w, hall.h, hall.d), shellMat);
        shellMesh.position.y = hall.h / 2 + 0.06; // its underside must not share a plane with the floor: that flickers
        if (!isClosed) shellMesh.renderOrder = 2;
        if (isClosed) {
          shellMesh.userData = { kind: 'hall', hallId: hall.id };
          this.interactableMeshes.push(shellMesh);
        }
        hallGroup.add(shellMesh);
        if (!isClosed) this.roofShells.push(shellMesh);

        // Crisp architectural roof truss outline
        wireMesh = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(hall.w, hall.h, hall.d)),
          new THREE.LineBasicMaterial({ color: hall.color, transparent: true, opacity: isClosed ? 0.55 : 0.35, depthWrite: false })
        );
        wireMesh.position.y = hall.h / 2;
        wireMesh.renderOrder = 1;
        hallGroup.add(wireMesh);
      } else {
        // Rooftop low parapet railing
        const rail = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(hall.w, 2.2, hall.d)),
          new THREE.LineBasicMaterial({ color: '#ec4899', transparent: true, opacity: 0.8, depthWrite: false })
        );
        rail.position.y = 1.1;
        rail.renderOrder = 1;
        hallGroup.add(rail);
      }

      // 3. Floating Hall Sign Sprite (clean single-line title, offset stacked 1F labels to avoid 4F overlap)
      const badgeBg = isClosed
        ? 'rgba(51, 65, 85, 0.92)'
        : hall.type === 'corporate'
          ? 'rgba(180, 83, 9, 0.90)'
          : hall.type === 'cosplay'
            ? 'rgba(190, 24, 93, 0.90)'
            : 'rgba(15, 23, 42, 0.88)';
      const badgeBorder = isClosed ? '#facc15' : hall.accent;
      const cleanName = hall.name.replace(/\s*\(.*\)/g, '');
      const cleanJp = hall.jpName.replace(/【.*】|\(.*\)/g, '').trim();
      const subText = isClosed ? '改修工事 · 闭馆' : `${hall.floor} · ${hall.blockRange}`;

      const labelSprite = this._makeLabelSprite(
        [`${cleanName} · ${cleanJp}`, subText],
        { bg: badgeBg, border: badgeBorder, fontSize: 36, subFontSize: 23, width: 520, height: 136 },
        46,
        12
      );
      const isStacked1F = hall.floor === '1F' && (hall.wing === 'west' || hall.wing === 'south');
      const lblOffsetX = hall.wing === 'south' && isStacked1F ? -24 : 0;
      const lblOffsetZ = hall.wing === 'west' && isStacked1F ? -34 : 0;
      const lblY = isRooftop ? 10 : isStacked1F ? 10 : hall.h + 8.5;
      labelSprite.position.set(lblOffsetX, lblY, lblOffsetZ);
      hallGroup.add(labelSprite);
      this.hallLabels.push({ sprite: labelSprite, hall });
      this._addPlaque(labelSprite, {
        text: isClosed ? `${cleanName} 闭馆` : cleanName,
        bg: badgeBg,
        border: badgeBorder,
        rank: isClosed ? 2 : 1,
        px: isClosed ? 21 : 25,
      });

      parent.add(hallGroup);
      this.hallVisuals.set(hall.id, { group: hallGroup, floorSlab, shellMesh, wireMesh, labelSprite, hall });
    }
  }

  /**
   * Build all C109 3D Circle Blocks (East 1-3, East 7, West 1-2, South 1-2)
   * and Corporate Booth Pavilions (West 3-4, South 3-4)
   * All block head-letters & corporate signage are rendered physically ON the 3D booth models (no mid-air floating pills!)
   */
  _buildBooths() {
    // Shared texture atlases (a handful of GPU textures instead of 700+):
    // Prevents Android/iOS WebGL texture pool exhaustion & pitch-black 3D blocks even with 70+ tabs open!
    const legMat = new THREE.MeshLambertMaterial({ color: '#94a3b8' });
    const frameDarkMat = new THREE.MeshLambertMaterial({ color: '#334155' });

    const makeAtlasPlaneGeo = (w, h, col, row, cols, rows) => {
      const geo = new THREE.PlaneGeometry(w, h);
      const uv = geo.attributes.uv;
      const padX = 0.004;
      const padY = 0.004;
      const u0 = col / cols + padX;
      const u1 = (col + 1) / cols - padX;
      const v1 = 1 - row / rows - padY;
      const v0 = 1 - (row + 1) / rows + padY;
      uv.setXY(0, u0, v1);
      uv.setXY(1, u1, v1);
      uv.setXY(2, u0, v0);
      uv.setXY(3, u1, v0);
      uv.needsUpdate = true;
      return geo;
    };

    // 1. Just TWO tiny 128x128 power-of-two textures shared across ALL 115 1F circle blocks!
    const makeTableGridTex = (isWall) => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');
      ctx.fillStyle = isWall ? '#ffedd5' : '#eff6ff';
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = isWall ? 'rgba(234, 88, 12, 0.42)' : 'rgba(37, 99, 235, 0.28)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 124, 124);
      ctx.lineWidth = 2;
      for (let y = 32; y < 128; y += 32) {
        ctx.beginPath(); ctx.moveTo(4, y); ctx.lineTo(124, y); ctx.stroke();
      }
      if (!isWall) {
        ctx.beginPath(); ctx.moveTo(64, 4); ctx.lineTo(64, 124); ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };
    const wallTableTex = makeTableGridTex(true);
    const islandTableTex = makeTableGridTex(false);

    // 2. ONE single 1024x1024 Texture Atlas for ALL ~115 block head-letters (12x12 = 144 tiles)!
    const uniqueLetters = [];
    const letterIndexMap = new Map();
    for (const block of CIRCLE_BLOCKS) {
      const isWall = block.kind === 'wall';
      const accent = isWall ? '#ea580c' : HALL_BY_ID[block.hallId].accent;
      const key = `${block.code}_${isWall ? 'W' : accent}`;
      if (!letterIndexMap.has(key)) {
        letterIndexMap.set(key, uniqueLetters.length);
        uniqueLetters.push({ code: block.code, isWall, accent });
      }
    }
    const L_COLS = 12;
    const L_ROWS = Math.max(1, Math.ceil(uniqueLetters.length / L_COLS));
    const L_TILE = 84;
    const L_SCALE = 2;
    const letterCanvas = document.createElement('canvas');
    letterCanvas.width = L_COLS * L_TILE * L_SCALE;
    letterCanvas.height = L_ROWS * L_TILE * L_SCALE;
    const lCtx = letterCanvas.getContext('2d');
    lCtx.scale(L_SCALE, L_SCALE);
    uniqueLetters.forEach((item, idx) => {
      const col = idx % L_COLS;
      const row = Math.floor(idx / L_COLS);
      const ox = col * L_TILE;
      const oy = row * L_TILE;
      lCtx.fillStyle = item.isWall ? '#ea580c' : '#1e293b';
      this._roundRect(lCtx, ox + 4, oy + 4, L_TILE - 8, L_TILE - 8, 14);
      lCtx.fill();
      lCtx.strokeStyle = item.isWall ? '#fef08a' : item.accent;
      lCtx.lineWidth = 4;
      lCtx.stroke();
      lCtx.fillStyle = '#ffffff';
      lCtx.font = '900 48px "Noto Sans SC", "Hiragino Sans", sans-serif';
      lCtx.textAlign = 'center';
      lCtx.textBaseline = 'middle';
      lCtx.fillText(item.code, ox + L_TILE / 2, oy + L_TILE / 2 + 2);
    });
    const letterAtlasTex = new THREE.CanvasTexture(letterCanvas);
    letterAtlasTex.colorSpace = THREE.SRGBColorSpace;
    letterAtlasTex.anisotropy = this._anisotropy;
    const letterAtlasMat = new THREE.MeshBasicMaterial({ map: letterAtlasTex, side: THREE.DoubleSide, toneMapped: false });

    // --- A. Circle Blocks (1F) ---
    for (const block of CIRCLE_BLOCKS) {
      const parent = this.floorGroups[block.floor];
      const isWall = block.kind === 'wall';
      const height = isWall ? 2.8 : 2.1;
      const baseColor = isWall ? '#f97316' : HALL_BY_ID[block.hallId].accent;
      const blockGroup = new THREE.Group();

      const isLongAlongZ = block.d >= block.w;
      const longLen = isLongAlongZ ? block.d : block.w;

      // Bright Lambert materials sharing the 2 tiny table textures (0 per-block texture allocations!)
      const sideMat = new THREE.MeshLambertMaterial({ color: baseColor });
      const topMat = new THREE.MeshLambertMaterial({
        map: isWall ? wallTableTex : islandTableTex,
        color: '#ffffff',
      });

      const mats = [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(block.w, height, block.d), mats);
      mesh.position.set(block.x, height / 2, block.z);
      mesh.castShadow = !this.isMobileDevice;
      mesh.receiveShadow = !this.isMobileDevice;
      mesh.userData = { kind: 'booth', boothId: block.id, booth: block };
      blockGroup.add(mesh);
      this.interactableMeshes.push(mesh);

      // Map head-letter tiles from the SINGLE shared letter atlas onto flat tabletop & end stands
      const key = `${block.code}_${isWall ? 'W' : baseColor}`;
      const tileIdx = letterIndexMap.get(key) ?? 0;
      const col = tileIdx % L_COLS;
      const row = Math.floor(tileIdx / L_COLS);

      // 1) Bird's-eye flush top-printed badges (1-3 spaced along block length)
      const badgeSize = Math.min(isWall ? 3.8 : Math.min(block.w, block.d) * 0.92, 4.0);
      const topBadgeGeo = makeAtlasPlaneGeo(badgeSize, badgeSize, col, row, L_COLS, L_ROWS);
      const badgeFracs = longLen < 20 ? [0] : longLen < 38 ? [-0.26, 0.26] : [-0.34, 0, 0.34];
      for (const f of badgeFracs) {
        const badgeMesh = new THREE.Mesh(topBadgeGeo, letterAtlasMat);
        badgeMesh.rotation.x = -Math.PI / 2;
        badgeMesh.position.set(
          block.x + (isLongAlongZ ? 0 : block.w * f),
          height + 0.08,
          block.z + (isLongAlongZ ? block.d * f : 0)
        );
        blockGroup.add(badgeMesh);
      }

      // 2) Physical Comiket Tabletop End-Stand Signs mounted FLUSH onto ends (reusing the SAME shared atlas!)
      const standW = isWall ? 2.4 : Math.min(2.2, Math.min(block.w, block.d) * 0.72);
      const standH = isWall ? 1.6 : 1.35;
      const legH = 0.32;
      const standFaceGeo = makeAtlasPlaneGeo(standW - 0.14, standH - 0.14, col, row, L_COLS, L_ROWS);
      const mountStand = (sx, sz, rotY) => {
        const sGrp = new THREE.Group();
        sGrp.position.set(sx, height, sz);
        sGrp.rotation.y = rotY;
        const post = new THREE.Mesh(new THREE.BoxGeometry(standW * 0.65, legH, 0.14), legMat);
        post.position.set(0, legH / 2, 0);
        sGrp.add(post);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(standW, standH, 0.18), frameDarkMat);
        frame.position.set(0, legH + standH / 2, 0);
        sGrp.add(frame);
        const faceFront = new THREE.Mesh(standFaceGeo, letterAtlasMat);
        faceFront.position.set(0, legH + standH / 2, 0.11);
        sGrp.add(faceFront);
        const faceBack = new THREE.Mesh(standFaceGeo, letterAtlasMat);
        faceBack.position.set(0, legH + standH / 2, -0.11);
        faceBack.rotation.y = Math.PI;
        sGrp.add(faceBack);
        blockGroup.add(sGrp);
      };

      if (!isWall) {
        if (isLongAlongZ) {
          mountStand(block.x, block.z - block.d / 2 + 0.45, 0);
          mountStand(block.x, block.z + block.d / 2 - 0.45, 0);
        } else {
          mountStand(block.x - block.w / 2 + 0.45, block.z, Math.PI / 2);
          mountStand(block.x + block.w / 2 - 0.45, block.z, Math.PI / 2);
        }
      } else {
        const count = longLen < 24 ? 1 : Math.max(2, Math.round(longLen / 38));
        for (let i = 0; i < count; i++) {
          const frac = count === 1 ? 0 : (i + 0.5) / count - 0.5;
          if (isLongAlongZ) {
            mountStand(block.x, block.z + frac * Math.max(0, block.d - 8), Math.PI / 2);
          } else {
            mountStand(block.x + frac * Math.max(0, block.w - 8), block.z, 0);
          }
        }
      }

      parent.add(blockGroup);

      this.boothVisuals.set(block.id, {
        group: blockGroup,
        mesh,
        pill: null,
        highlightMats: [sideMat, topMat],
        booth: block,
      });
    }

    // --- B. Corporate Booth Pavilions (4F: West 3-4 & South 3-4 — All 127 Official C109 Exhibitors!) ---
    const f4Group = this.floorGroups['4F'];
    if (f4Group) {
      const girlsFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(29, 16),
        new THREE.MeshBasicMaterial({ color: '#fbcfe8', transparent: true, opacity: 0.72, depthWrite: false })
      );
      girlsFloor.rotation.x = -Math.PI / 2;
      girlsFloor.position.set(-159.5, 0.08, 171.8);
      f4Group.add(girlsFloor);

      const girlsZoneTex = this._makeTextTexture(['ガールズエリア', '女性向专区 111–122 / 911–913'], {
        bg: 'rgba(219, 39, 119, 0.90)',
        border: '#f9a8d4',
        color: '#ffffff',
        subColor: '#fce7f3',
        fontSize: 34,
        subFontSize: 20,
        width: 256,
        height: 96,
        radius: 14,
        scale: 4,
      });
      const girlsSign = new THREE.Mesh(
        new THREE.PlaneGeometry(15, 4.6),
        new THREE.MeshBasicMaterial({ map: girlsZoneTex, transparent: true, depthWrite: false })
      );
      girlsSign.rotation.x = -Math.PI / 2;
      girlsSign.position.set(-159.5, 0.14, 174.5);
      f4Group.add(girlsSign);

      const schoolTex = this._makeTextTexture(['学校展示コーナー', '西4ホール 専門教育学校'], {
        bg: 'rgba(185, 28, 28, 0.92)',
        border: '#fca5a5',
        color: '#ffffff',
        subColor: '#fee2e2',
        fontSize: 26,
        subFontSize: 18,
        width: 256,
        height: 96,
        radius: 12,
        scale: 4,
      });
      const schoolMesh = new THREE.Mesh(
        new THREE.BoxGeometry(9.5, 2.8, 3.6),
        new THREE.MeshLambertMaterial({ map: schoolTex })
      );
      schoolMesh.position.set(-80, 1.4, 211);
      f4Group.add(schoolMesh);
    }

    // Corporate roof signs: every sign has the true proportions of its roof, so its text is not stretched, and enough
    // pixels to be read from close by. They are packed into a few shared 2048 px sheets.
    const roofSigns = this._makeRoofSigns(CORPORATE_BOOTHS);

    CORPORATE_BOOTHS.forEach((corp) => {
      const parent = this.floorGroups[corp.floor];
      const footprint = corp.w * corp.d;
      const isCompact = footprint < 24;
      const height = footprint >= 110 ? 5.2 : isCompact ? 3.2 : 4.2;

      // Vibrant solid colored pavilion walls (zero unique texture allocation, works with freebie highlight dimming!)
      const wallMat = new THREE.MeshLambertMaterial({ color: corp.color || '#ea580c' });
      const sign = roofSigns.get(corp.id);
      const roofMat = new THREE.MeshLambertMaterial({ map: sign.tex, toneMapped: false });
      roofMat.color.setScalar(1.35); // the scene light alone leaves white paper beige

      const corpGroup = new THREE.Group();
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(corp.w, height, corp.d), wallMat);
      mesh.position.set(corp.x, height / 2, corp.z);
      mesh.castShadow = !this.isMobileDevice;
      mesh.receiveShadow = !this.isMobileDevice;
      mesh.userData = { kind: 'booth', boothId: corp.id, booth: { ...corp, boothType: 'corporate' } };
      corpGroup.add(mesh);
      this.interactableMeshes.push(mesh);

      // Bright readable roof signage card mapped from the shared atlas
      const roofGeo = new THREE.PlaneGeometry(sign.w, sign.d);
      const [u0, v0, u1, v1] = sign.uv;
      roofGeo.attributes.uv.setXY(0, u0, v1);
      roofGeo.attributes.uv.setXY(1, u1, v1);
      roofGeo.attributes.uv.setXY(2, u0, v0);
      roofGeo.attributes.uv.setXY(3, u1, v0);
      const roofMesh = new THREE.Mesh(roofGeo, roofMat);
      roofMesh.rotation.x = -Math.PI / 2;
      roofMesh.position.set(corp.x, height + 0.08, corp.z);
      roofMesh.userData = { kind: 'booth', boothId: corp.id, booth: { ...corp, boothType: 'corporate' } };
      corpGroup.add(roofMesh);

      parent.add(corpGroup);

      this.boothVisuals.set(corp.id, {
        group: corpGroup,
        mesh,
        pill: null,
        highlightMats: [wallMat, roofMat],
        booth: { ...corp, boothType: 'corporate' },
      });
    });
  }

  /** Largest font size (and line breaks) at which a name fits into a box; breaks between words where possible */
  _fitText(ctx, text, fontOf, maxW, maxH, maxSize) {
    ctx.font = fontOf(100);
    const words = typeof Intl !== 'undefined' && Intl.Segmenter
      ? [...new Intl.Segmenter('ja', { granularity: 'word' }).segment(text)].map((s) => s.segment)
      : [...text];
    // Closing marks stay with the word before them, opening marks with the word after them
    const parts = [];
    for (const w of words) {
      const last = parts[parts.length - 1];
      if (last !== undefined && (/^[)）」』】。、・：:!！?？ー〜～／/＆&×＋+.\-－'’\s]+$/.test(w) || /[(（「『【]$/.test(last))) parts[parts.length - 1] += w;
      else parts.push(w);
    }
    const width = (t) => ctx.measureText(t.trim()).width;
    const wrap = (limit) => {
      const lines = [];
      for (const part of parts) {
        const joined = lines.length ? lines[lines.length - 1] + part : part;
        if (lines.length && width(joined) <= limit) lines[lines.length - 1] = joined;
        else lines.push(part);
      }
      return lines;
    };
    let best = null;
    const total = width(text);
    for (let n = 1; n <= Math.min(4, parts.length); n++) {
      let lo = Math.max(...parts.map(width));
      let hi = Math.max(lo, total);
      for (let i = 0; i < 9; i++) {
        const mid = (lo + hi) / 2;
        if (wrap(mid).length <= n) hi = mid;
        else lo = mid;
      }
      const lines = wrap(hi + 0.5);
      const size = Math.min(maxSize, (maxW / Math.max(...lines.map(width))) * 100, maxH / (lines.length * 1.14));
      // More lines only when the text gets clearly larger
      if (!best || size > best.size * 1.15) best = { size, lines: lines.map((l) => l.trim()) };
    }
    return best;
  }

  /** Roof signs of the corporate booths: Map booth id → { tex, uv: [u0, v0, u1, v1], w, d } */
  _makeRoofSigns(booths) {
    const SHEET = 2048;
    const GAP = 6;
    const fontOf = (weight) => (px) => `${weight} ${px}px "Noto Sans SC", "Hiragino Sans", "Yu Gothic", "Microsoft YaHei", sans-serif`;
    const signs = booths
      .map((corp) => {
        const w = Math.max(1.8, corp.w - 0.2);
        const d = Math.max(1.8, corp.d - 0.2);
        const density = w * d < 26 ? 84 : 50; // pixels per metre: small roofs carry small letters
        return { corp, w, d, density, pw: Math.round(w * density), ph: Math.round(d * density) };
      })
      .sort((a, b) => b.ph - a.ph);

    const sheets = [];
    let x = 0;
    let y = 0;
    let rowH = 0;
    for (const s of signs) {
      if (x + s.pw > SHEET) {
        x = 0;
        y += rowH + GAP;
        rowH = 0;
      }
      if (!sheets.length || y + s.ph > SHEET) {
        const canvas = document.createElement('canvas');
        canvas.width = SHEET;
        canvas.height = SHEET;
        sheets.push(canvas);
        x = 0;
        y = 0;
        rowH = 0;
      }
      Object.assign(s, { sheet: sheets.length - 1, x, y });
      x += s.pw + GAP;
      rowH = Math.max(rowH, s.ph);
    }

    for (const { corp, density, pw, ph, sheet, x: ox, y: oy } of signs) {
      const ctx = sheets[sheet].getContext('2d');
      const color = corp.color || '#ea580c';
      const edge = Math.max(4, Math.round(density * 0.07));
      const head = Math.round(Math.min(ph * 0.34, density * 2.1));
      ctx.fillStyle = color;
      ctx.fillRect(ox, oy, pw, ph);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ox + edge, oy + head, pw - edge * 2, ph - head - edge);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const code = this._fitText(ctx, `No.${corp.code}`, fontOf(900), pw - edge * 4, head * 0.96, head);
      ctx.font = fontOf(900)(code.size);
      ctx.fillText(code.lines.join(''), ox + pw / 2, oy + head / 2 + code.size * 0.04);
      ctx.fillStyle = '#0f172a';
      const boxH = ph - head - edge;
      const name = this._fitText(ctx, corp.name || '', fontOf(800), pw - edge * 4, boxH * 0.94, density * 3);
      if (!name) continue;
      ctx.font = fontOf(800)(name.size);
      name.lines.forEach((line, i) => {
        ctx.fillText(line, ox + pw / 2, oy + head + boxH / 2 + (i - (name.lines.length - 1) / 2) * name.size * 1.12 + name.size * 0.04);
      });
    }

    const textures = sheets.map((canvas) => {
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = this._anisotropy;
      return tex;
    });
    return new Map(
      signs.map((s) => [
        s.corp.id,
        {
          tex: textures[s.sheet],
          uv: [s.x / SHEET, 1 - (s.y + s.ph) / SHEET, (s.x + s.pw) / SHEET, 1 - s.y / SHEET],
          w: s.w,
          d: s.d,
        },
      ])
    );
  }

  /**
   * Build sleek tabletop 3D markers for verified doujin circles (e.g. Day 3 East 7 catalog).
   * Visibility auto-syncs per C109 day in applyDay(day) so markers never clutter other days.
   */
  _buildKnownCircles() {
    if (!KNOWN_CIRCLES || KNOWN_CIRCLES.length === 0) return;
    const plinthGeo = new THREE.CylinderGeometry(0.68, 0.82, 0.24, 12);
    const stemGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.95, 8);
    const gemGeo = new THREE.OctahedronGeometry(0.62);
    const hitGeo = new THREE.SphereGeometry(1.7, 8, 8);

    const wallBaseMat = new THREE.MeshStandardMaterial({ color: '#be123c', roughness: 0.35, metalness: 0.2 });
    const wallGemMat = new THREE.MeshStandardMaterial({
      color: '#f43f5e',
      emissive: '#e11d48',
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.25,
    });
    const islandBaseMat = new THREE.MeshStandardMaterial({ color: '#047857', roughness: 0.35, metalness: 0.2 });
    const islandGemMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#059669',
      emissiveIntensity: 0.42,
      roughness: 0.2,
      metalness: 0.25,
    });
    const stemMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35, metalness: 0.4 });
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    KNOWN_CIRCLES.forEach((circle, idx) => {
      const parent = this.floorGroups[circle.floor || '1F'];
      if (!parent) return;
      const tableTopY = circle.isWall ? 2.8 : 2.1;
      const grp = new THREE.Group();
      grp.position.set(circle.x, tableTopY, circle.z);
      grp.visible = circle.day === this.currentDay;

      const plinth = new THREE.Mesh(plinthGeo, circle.isWall ? wallBaseMat : islandBaseMat);
      plinth.position.y = 0.12;
      grp.add(plinth);

      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.y = 0.62;
      grp.add(stem);

      const gem = new THREE.Mesh(gemGeo, circle.isWall ? wallGemMat : islandGemMat);
      gem.position.y = 1.45;
      grp.add(gem);

      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.y = 1.25;
      hit.userData = { kind: 'circle', circle };
      grp.add(hit);
      this.interactableMeshes.push(hit);

      parent.add(grp);
      this.knownCircleVisuals.push({
        group: grp,
        gem,
        circle,
        phase: idx * 0.43,
      });
    });
  }

  /**
   * Toggle 3D 4F Corporate Freebie Radar ('off' | 'all' | 'easy' | 'task' | 'tba')
   * Supports statusMap ({ [code]: 'todo' | 'skip' | 'done' }) & statusFilter ('ALL' | 'pending' | 'skip' | 'done'):
   * - Unvisited ('todo') glows vivid orange (#f97316)
   * - Skipped ('skip') glows amber (#eab308)
   * - Collected ('done') dims to translucent green (#10b981) unless specifically filtering 'done'
   */
  setFreebieHighlightMode(mode = 'off', statusMap = null, statusFilter = 'ALL') {
    this.freebieHighlightMode = mode || 'off';
    this.freebieStatusMap = statusMap || null;
    this.freebieStatusFilter = statusFilter || 'ALL';
    const active = this.freebieHighlightMode !== 'off';

    for (const [id, entry] of this.boothVisuals.entries()) {
      if (!entry.booth || entry.booth.boothType !== 'corporate') continue;
      const fb = CORP_FREEBIE_BY_CODE[entry.booth.code];
      const st = this.freebieStatusMap ? this.freebieStatusMap[entry.booth.code] || 'todo' : 'todo';
      const tierMatch = !!fb && (this.freebieHighlightMode === 'all' || fb.tier === this.freebieHighlightMode);
      const statusMatch =
        this.freebieStatusFilter === 'ALL'
          ? st !== 'done'
          : this.freebieStatusFilter === 'pending'
            ? st !== 'done'
            : st === this.freebieStatusFilter;
      const matched = tierMatch && statusMatch;
      const isSelected = id === this.selectedBoothId;

      for (const m of entry.highlightMats || []) {
        if (!active) {
          m.transparent = false;
          m.opacity = 1.0;
          if (!isSelected) {
            m.emissive.set('#000000');
            m.emissiveIntensity = 0;
          }
        } else if (matched) {
          m.transparent = false;
          m.opacity = 1.0;
          if (!isSelected) {
            if (st === 'skip') {
              m.emissive.set('#eab308');
              m.emissiveIntensity = 0.44;
            } else if (st === 'done') {
              m.emissive.set('#10b981');
              m.emissiveIntensity = 0.34;
            } else {
              m.emissive.set('#f97316');
              m.emissiveIntensity = 0.42;
            }
          }
        } else if (tierMatch && st === 'done') {
          // Collected freebie booth: dim emerald so remaining unvisited booths stand out!
          m.transparent = true;
          m.opacity = 0.28;
          if (!isSelected) {
            m.emissive.set('#10b981');
            m.emissiveIntensity = 0.14;
          }
        } else {
          m.transparent = true;
          m.opacity = 0.16;
          if (!isSelected) {
            m.emissive.set('#000000');
            m.emissiveIntensity = 0;
          }
        }
        m.needsUpdate = true;
      }
    }
  }

  /**
   * Iconic Big Spheres (赤/灰/青 大玉) and Station/Landmark Markers
   */
  _buildLandmarks() {
    const sphereColors = {
      lm_entrance_hall: '#94a3b8', // 灰大玉
      lm_red_sphere: '#ef4444',    // 赤大玉
      lm_blue_sphere: '#3b82f6',   // 青大玉
    };

    for (const lm of LANDMARKS) {
      const parent = this.floorGroups[lm.floor];

      if (sphereColors[lm.id]) {
        // Stone plinth beneath each iconic Big Sight Big Sphere (赤/灰/青 大玉)
        const plinth = new THREE.Mesh(
          new THREE.CylinderGeometry(4.8, 5.4, 1.2, 24),
          new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6, metalness: 0.3 })
        );
        plinth.position.set(lm.x, 0.6, lm.z);
        parent.add(plinth);

        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(4.2, 24, 24),
          new THREE.MeshStandardMaterial({
            color: sphereColors[lm.id],
            roughness: 0.2,
            metalness: 0.55,
            emissive: sphereColors[lm.id],
            emissiveIntensity: 0.18,
          })
        );
        orb.position.set(lm.x, 5.2, lm.z);
        orb.castShadow = true;
        orb.userData = { kind: 'landmark', landmark: lm };
        parent.add(orb);
        this.interactableMeshes.push(orb);
      }

      if (
        lm.category === 'station' ||
        lm.category === 'sphere' ||
        lm.category === 'cosplay' ||
        lm.id === 'lm_tft_changing' ||
        lm.id === 'lm_west_east_crosswalk' ||
        lm.id === 'lm_eplus_am' ||
        lm.id === 'lm_eplus_pm' ||
        lm.id === 'lm_west3_outdoor_yard' ||
        lm.id === 'lm_west4_outdoor_yard'
      ) {
        const isCos = lm.category === 'cosplay';
        const isTft = lm.id === 'lm_tft_changing';
        const isCross = lm.id === 'lm_west_east_crosswalk';
        const isEplus = lm.id === 'lm_eplus_am' || lm.id === 'lm_eplus_pm';
        const isW3Yard = lm.id === 'lm_west3_outdoor_yard';
        const isW4Yard = lm.id === 'lm_west4_outdoor_yard';
        const isYard = isW3Yard || isW4Yard;
        const bg = isEplus
          ? 'rgba(190, 18, 60, 0.94)'
          : isW3Yard
            ? 'rgba(180, 83, 9, 0.95)'
            : isW4Yard
              ? 'rgba(51, 65, 85, 0.92)'
              : lm.category === 'station'
                ? 'rgba(3, 105, 161, 0.92)'
                : isCross
                  ? 'rgba(15, 118, 110, 0.92)'
                  : isCos
                    ? 'rgba(190, 24, 93, 0.90)'
                    : isTft
                      ? 'rgba(71, 85, 105, 0.92)'
                      : 'rgba(30, 41, 59, 0.88)';
        const border = isEplus || isW3Yard
          ? '#fde047'
          : isW4Yard
            ? '#fb923c'
            : lm.category === 'station'
              ? '#7dd3fc'
              : isCross
                ? '#facc15'
                : isCos || isTft
                  ? '#f472b6'
                  : sphereColors[lm.id] || '#e2e8f0';
        const sp = this._makeLabelSprite(
          [lm.name, lm.jpName],
          { bg, border, fontSize: isEplus || isYard ? 30 : 34, subFontSize: 22, width: isEplus || isYard ? 620 : 520, height: 124 },
          isEplus ? (lm.id === 'lm_eplus_am' ? 62 : 48) : isYard ? 48 : lm.category === 'station' ? 56 : isTft ? 48 : isCos || isCross ? 42 : 36,
          isEplus ? (lm.id === 'lm_eplus_am' ? 14 : 11) : isYard ? 10.5 : lm.category === 'station' ? 14 : isTft ? 12 : isCos || isCross ? 10.5 : 9.5
        );
        sp.position.set(
          lm.x,
          isEplus ? (lm.id === 'lm_eplus_am' ? 21 : 17) : isW3Yard ? 15 : isW4Yard ? 13.5 : lm.category === 'station' || isTft ? 22 : isCross ? 12.5 : isCos ? 11 : 14,
          isCross ? lm.z - 16 : lm.z
        );
        parent.add(sp);
        this.landmarkLabels.push({ sprite: sp, landmark: lm, baseScale: sp.scale.clone() });
        this._addPlaque(sp, {
          text: LANDMARK_TAGS[lm.id] || lm.name.replace(/\s*[(（·].*$/, ''),
          bg,
          border,
          rank: isEplus || lm.category === 'station' ? 2 : 4,
        });
      }
    }
  }

  /**
   * Build 3D Crowd-Control Access Gate markers (Closed Barriers, One-Way Arrows, Clickable Pills)
   */
  _makeGateBadgeTexture(text, bg, border) {
    const c = document.createElement('canvas');
    const k = 2;
    const w = 256;
    const h = 72;
    c.width = w * k;
    c.height = h * k;
    const ctx = c.getContext('2d');
    ctx.scale(k, k);
    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 5;
    const r = 22;
    ctx.beginPath();
    ctx.moveTo(r + 4, 4);
    ctx.lineTo(w - r - 4, 4);
    ctx.quadraticCurveTo(w - 4, 4, w - 4, r + 4);
    ctx.lineTo(w - 4, h - r - 4);
    ctx.quadraticCurveTo(w - 4, h - 4, w - r - 4, h - 4);
    ctx.lineTo(r + 4, h - 4);
    ctx.quadraticCurveTo(4, h - 4, 4, h - r - 4);
    ctx.lineTo(4, r + 4);
    ctx.quadraticCurveTo(4, 4, r + 4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 30px "Noto Sans SC", "Hiragino Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 1, w - 28);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = this._anisotropy;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _makeBarrierStripeTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#fef08a';
    for (let x = -64; x < 320; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x + 18, 64);
      ctx.lineTo(x + 42, 0);
      ctx.lineTo(x + 24, 0);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _buildAccessGates() {
    const barrierTex = this._makeBarrierStripeTexture();

    for (const gate of ACCESS_GATES) {
      const parent = this.floorGroups[gate.floor] || this.floorGroups['1F'];
      const group = new THREE.Group();
      group.position.set(gate.x, 0.9, gate.z);

      const dirX = gate.dirVec?.x ?? 0;
      const dirZ = gate.dirVec?.z ?? 1;
      const baseYaw = Math.atan2(dirX, dirZ);

      // 1. Sealed barrier bar (perpendicular to passage direction)
      const barrierMat = new THREE.MeshStandardMaterial({
        map: barrierTex,
        emissive: '#ef4444',
        emissiveIntensity: 0.28,
        roughness: 0.45,
      });
      const barWidth = gate.id === 'gate_east456_sealed' ? 62 : 11;
      const barrierMesh = new THREE.Mesh(new THREE.BoxGeometry(barWidth, 2.2, 1.8), barrierMat);
      barrierMesh.position.y = 1.4;
      barrierMesh.rotation.y = baseYaw;
      group.add(barrierMesh);

      // 2. One-way 3D directional arrow (stem + cone pointing along +Z in local coords, rotated by yaw)
      const arrowGroup = new THREE.Group();
      arrowGroup.position.y = 1.5;
      const arrowMat = new THREE.MeshStandardMaterial({
        color: '#0ea5e9',
        emissive: '#0284c7',
        emissiveIntensity: 0.55,
        roughness: 0.25,
      });
      const stem = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 5.4), arrowMat);
      stem.position.z = -1.6;
      arrowGroup.add(stem);
      const head = new THREE.Mesh(new THREE.ConeGeometry(2.7, 4.4, 4), arrowMat);
      head.rotation.x = Math.PI / 2;
      head.rotation.y = Math.PI / 4;
      head.position.z = 2.6;
      arrowGroup.add(head);
      group.add(arrowGroup);

      // 3. Open subtle green ring (shown only when user enables "show all gates")
      const openRing = new THREE.Mesh(
        new THREE.RingGeometry(2.3, 3.5, 20),
        new THREE.MeshBasicMaterial({ color: '#10b981', transparent: true, opacity: 0.78, side: THREE.DoubleSide })
      );
      openRing.rotation.x = -Math.PI / 2;
      openRing.position.y = 0.5;
      group.add(openRing);

      // 4. Floating clickable pill sprite (respects true 3D depth occlusion!)
      const pillMat = new THREE.SpriteMaterial({ transparent: true, depthTest: true, depthWrite: false, fog: false, toneMapped: false });
      const pill = new THREE.Sprite(pillMat);
      pill.position.set(0, 7.6, 0);
      pill.scale.set(17, 4.8, 1);
      pill.renderOrder = 10;
      group.add(pill);
      this._addPlaque(pill, { text: '', bg: '', border: '', rank: 5, px: 18, minFullPx: 90 });

      // 5. Generous invisible hit sphere for easy clicking/tapping on mobile & desktop
      const hitMesh = new THREE.Mesh(
        new THREE.SphereGeometry(5.8, 10, 10),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.001, depthWrite: false })
      );
      hitMesh.position.y = 4.6;
      hitMesh.userData = { kind: 'gate', gate };
      group.add(hitMesh);
      this.interactableMeshes.push(hitMesh);

      parent.add(group);
      this.gateVisuals.set(gate.id, {
        gate,
        group,
        barrierMesh,
        arrowGroup,
        arrowMat,
        openRing,
        pill,
        pillMat,
        baseYaw,
        status: 'open',
      });
    }
  }

  /**
   * Update 3D gate visuals when Comiket traffic phase or individual gate states change
   */
  updateAccessGates(gateStates, showAllGates = this.showAllGates) {
    this.showAllGates = showAllGates;
    for (const [id, entry] of this.gateVisuals.entries()) {
      const status = gateStates[id] || 'open';
      entry.status = status;

      const visible = status !== 'open' || showAllGates;
      entry.group.visible = visible;
      if (!visible) continue;

      entry.barrierMesh.visible = status === 'closed';
      entry.arrowGroup.visible = status === 'forward' || status === 'backward';
      entry.openRing.visible = status === 'open';

      let badgeText = '⇄ 双向';
      let bg = 'rgba(5, 150, 105, 0.90)';
      let border = '#6ee7b7';

      if (status === 'closed') {
        badgeText = entry.gate.locked ? '⛔ 改修封锁' : '⛔ 封死禁行';
        bg = 'rgba(220, 38, 38, 0.94)';
        border = '#fecaca';
      } else if (status === 'forward') {
        entry.arrowGroup.rotation.y = entry.baseYaw;
        entry.arrowMat.color.set('#0ea5e9');
        entry.arrowMat.emissive.set('#0284c7');
        badgeText = `➡️ ${entry.gate.shortForward || '正向单行'}`;
        bg = 'rgba(2, 132, 199, 0.94)';
        border = '#bae6fd';
      } else if (status === 'backward') {
        entry.arrowGroup.rotation.y = entry.baseYaw + Math.PI;
        entry.arrowMat.color.set('#f59e0b');
        entry.arrowMat.emissive.set('#d97706');
        badgeText = `⬅️ ${entry.gate.shortBackward || '反向单行'}`;
        bg = 'rgba(217, 119, 6, 0.94)';
        border = '#fde68a';
      }

      this._setPlaqueContent(entry.pill, this._makeGateBadgeTexture(badgeText, bg, border), { text: badgeText, bg, border });
    }
  }

  /**
   * Vertical alignment dashed guide shafts shown during Exploded View
   * so users immediately grasp West 1-2 <-> West 3-4 and South 1-2 <-> South 3-4 vertical stacking!
   */
  _buildExplodeGuides() {
    const shafts = [
      { x: 8, z: 145, color: '#14b8a6' },     // West Atrium Escalators
      { x: 72, z: 175, color: '#f59e0b' },    // West 1 <-> West 3
      { x: -56, z: 165, color: '#f59e0b' },   // West 2 <-> West 4
      { x: -102, z: 175, color: '#6366f1' },  // South 2F <-> 1F & 4F Escalators
      { x: -140, z: 198, color: '#f43f5e' },  // South 1 <-> South 3
      { x: -140, z: 274, color: '#f43f5e' },  // South 2 <-> South 4
      { x: 280, z: 12, color: '#3b82f6' },    // Galleria <-> East 1
      { x: 380, z: 12, color: '#3b82f6' },    // Galleria <-> East 2
      { x: 480, z: 12, color: '#3b82f6' },    // Galleria <-> East 3
    ];

    for (const s of shafts) {
      const pts = [new THREE.Vector3(s.x, 0, s.z), new THREE.Vector3(s.x, 70, s.z)];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(
        geo,
        new THREE.LineDashedMaterial({ color: s.color, dashSize: 3, gapSize: 2.5, transparent: true, opacity: 0.7 })
      );
      line.computeLineDistances();
      this.explodeGuideGroup.add(line);
    }
    this.explodeGuideGroup.visible = false;
  }

  /**
   * Authentic Eye-Level Tokyo Big Sight Landmarks for First-Person Walkthrough Reference:
   *  - Hall Entrance Portals / Archways (東1〜東8, 西1〜西4, 南1〜南4)
   *  - Overhead Japanese+Chinese Directional Gantry Signs at major concourse hubs
   *  - Real 3D Stepped Escalators with metallic handrails between 1F / 2F / 4F
   *  - Convenience Store / Info Counter / Restroom architectural reference kiosks
   */
  _buildEyeLevelLandmarks() {
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.65, roughness: 0.25 });
    const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.55, roughness: 0.35 });
    const stepMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.5, roughness: 0.45 });
    const escRailMat = new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.45 });

    const makeBoardMat = (mainText, subText, bg, accent) => {
      const tex = this._makeTextTexture(subText ? [mainText, subText] : [mainText], {
        bg,
        border: accent,
        color: '#ffffff',
        subColor: '#fde68a',
        fontSize: 38,
        subFontSize: 22,
        width: 512,
        height: 128,
        radius: 14,
      });
      return new THREE.MeshBasicMaterial({ map: tex });
    };

    // 1. Hall Entrance Portal Archways (walk straight underneath them in FPV!)
    const portals = [
      { floor: '1F', x: 280, z: 21, rotY: 0, w: 12, main: '東1ホール · 东1馆', sub: '1F 社团 ア01–39 / イ〜シ · 🏥救护室', bg: '#1e3a8a', accent: '#60a5fa' },
      { floor: '1F', x: 380, z: 21, rotY: 0, w: 12, main: '東2ホール · 东2馆', sub: '1F 社团 ア40–56 / ス〜ハ · ℹ️販・落し物', bg: '#1e3a8a', accent: '#60a5fa' },
      { floor: '1F', x: 480, z: 21, rotY: 0, w: 12, main: '東3ホール · 东3馆', sub: '1F 社团 ア57–95 / ヒ〜ユ', bg: '#1e3a8a', accent: '#60a5fa' },
      { floor: '1F', x: 585, z: -17, rotY: 0, w: 11, main: '東7ホール 西入口', sub: '1F W–N / M–B · 販 准备会贩售', bg: '#075985', accent: '#38bdf8' },
      { floor: '1F', x: 634, z: -17, rotY: 0, w: 12, main: '東7ホール 中央口', sub: '1F A壁 / W–N・M–B · ℹ️服务台/失物', bg: '#075985', accent: '#38bdf8' },
      { floor: '1F', x: 620, z: 17, rotY: 0, w: 11, main: '東8ホール · Cosplay', sub: '1F 室内/外 Cosplay (10:30–16:30)', bg: '#831843', accent: '#f472b6' },
      { floor: '1F', x: 38, z: 145, rotY: Math.PI / 2, w: 12, main: '西1ホール · 西1馆', sub: '1F 前排へ–む / 后排つ–ふ (壁め)', bg: '#115e59', accent: '#2dd4bf' },
      { floor: '1F', x: -22, z: 145, rotY: Math.PI / 2, w: 12, main: '西2ホール · 西2馆', sub: '1F 前排い–か / 后排き–ち (壁あ)', bg: '#115e59', accent: '#2dd4bf' },
      { floor: '4F', x: 38, z: 164, rotY: Math.PI / 2, w: 12, main: '西3ホール · 4F企业摊', sub: 'No.1111–1272 / 1911–1923 (40社)', bg: '#9a3412', accent: '#fbbf24' },
      { floor: '4F', x: -22, z: 164, rotY: Math.PI / 2, w: 12, main: '西4ホール · 4F企业摊', sub: 'No.1321–1461 / 1931–1943 (27社) · ℹ️販', bg: '#9a3412', accent: '#fbbf24' },
      { floor: '1F', x: -105, z: 198, rotY: Math.PI / 2, w: 11, main: '南1ホール · 南1馆', sub: '1F 社团 a33–54 / k〜t (2F救护室)', bg: '#312e81', accent: '#818cf8' },
      { floor: '1F', x: -105, z: 270, rotY: Math.PI / 2, w: 11, main: '南2ホール · 南2馆', sub: '1F 社团 a01–32 / b〜j · ℹ️販・落し物', bg: '#312e81', accent: '#818cf8' },
      { floor: '4F', x: -105, z: 190, rotY: Math.PI / 2, w: 11, main: '南3ホール · 4F企业摊', sub: 'No.2121–2345 / Girls Area (42社) · ℹ️', bg: '#881337', accent: '#fb7185' },
      { floor: '4F', x: -105, z: 262, rotY: Math.PI / 2, w: 11, main: '南4ホール · 4F企业摊', sub: 'No.2411–2641 holo/崩铁/绝区零/NIKKE', bg: '#881337', accent: '#fb7185' },
    ];

    for (const p of portals) {
      const parent = this.floorGroups[p.floor];
      const grp = new THREE.Group();
      grp.position.set(p.x, 0, p.z);
      grp.rotation.y = p.rotY;

      for (const side of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, 6.4, 0.65), pillarMat);
        col.position.set(side * (p.w / 2), 3.2, 0);
        grp.add(col);
      }
      const boardMat = makeBoardMat(p.main, p.sub, p.bg, p.accent);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.8, 2.3, 0.55), [
        darkMetalMat, darkMetalMat, darkMetalMat, darkMetalMat, boardMat, boardMat,
      ]);
      beam.position.set(0, 5.8, 0);
      grp.add(beam);
      parent.add(grp);
    }

    // 2. Overhead Directional Gantry Signs at Tokyo Big Sight major junctions
    const gantries = [
      { floor: '2F', x: 0, z: -26, rotY: 0, w: 16, main: '← 東展示棟 (東1–3・7)  |  西・南展示棟 ↓', sub: '中央入口大厅 · 灰大玉 (エントランスホール 2F)' },
      { floor: '2F', x: 130, z: 0, rotY: Math.PI / 2, w: 15, main: '東1–3・7ホール →  |  ← 会議棟・西・南', sub: '2F 北コンコース (動く歩道 / 自动步道)' },
      { floor: '2F', x: 256, z: 0, rotY: Math.PI / 2, w: 16, main: '東1–3 下扶梯 ↓  |  東7・8 直行 →', sub: '東ガレリア2F · 赤大玉 (東4–6 改修閉鎖)' },
      { floor: '2F', x: 8, z: 54, rotY: 0, w: 15, main: '西展示棟 (西1–4) ↓  |  屋上コスプレ 4F', sub: '2F 南コンコース · 西アトリウム方向' },
      { floor: '2F', x: -36, z: -66, rotY: -0.45, w: 13, main: '南展示棟 (南1–4ホール) 専用連絡通路 ↓', sub: 'エントランスプラザ 2F 西側天桥口' },
      { floor: '2F', x: -100, z: 162, rotY: 0, w: 14, main: '南1・2 社团 (1F ↓)  |  南3・4 企业 (4F ↑)', sub: '南展示棟 2F コンコース大厅' },
      { floor: '4F', x: -98, z: 224, rotY: 0, w: 13, main: '↑ 南3ホール  |  南4ホール (绝区零/holo) ↓', sub: '南展示棟 4F 企業ブース外廊' },
      { floor: '1F', x: 608, z: 0, rotY: Math.PI / 2, w: 14, main: '← 東7ホール (A–W)  |  東8 (Cosplay) →', sub: 'リンクスペース (Link Space 1F)' },
      { floor: '1F', x: 152, z: 78, rotY: Math.PI / 2, w: 13, main: '🚦 过马路 → 东1–3馆 (横断歩道)', sub: '西1外周 1F → 信号灯斑马线 → 東1西口' },
      { floor: '1F', x: 192, z: 78, rotY: Math.PI / 2, w: 13, main: '← 西1・西2馆  |  东1西口 →', sub: '1F 室外斑马线 (注意红绿灯与往来车辆)' },
    ];

    for (const g of gantries) {
      const parent = this.floorGroups[g.floor];
      const grp = new THREE.Group();
      grp.position.set(g.x, 0, g.z);
      grp.rotation.y = g.rotY;

      // Slim ceiling suspension rods
      for (const sx of [-g.w / 2 + 1.2, g.w / 2 - 1.2]) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 6), pillarMat);
        rod.position.set(sx, 7.6, 0);
        grp.add(rod);
      }
      const bMat = makeBoardMat(g.main, g.sub, '#0c4a6e', '#38bdf8');
      const sign = new THREE.Mesh(new THREE.BoxGeometry(g.w, 2.1, 0.4), [
        darkMetalMat, darkMetalMat, darkMetalMat, darkMetalMat, bMat, bMat,
      ]);
      sign.position.set(0, 5.9, 0);
      grp.add(sign);
      parent.add(grp);
    }

    // 3. Architecturally Accurate Stepped 3D Escalator Units (auto-synced 1:1 with NAV_EDGES!)
    // Strictly horizontal treads + yellow safety comb/nose stripes + glass balustrades + flush landings (zero floor clipping!)
    const landingPlateMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.65, roughness: 0.3 });
    const safetyYellowMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#ca8a04',
      emissiveIntensity: 0.25,
      roughness: 0.4,
    });
    const treadDarkMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.52, roughness: 0.48 });
    const trussSteelMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.55, roughness: 0.45 });
    const escGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      roughness: 0.12,
      metalness: 0.08,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const handrailMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.35, metalness: 0.25 });

    const escalators = [];
    for (const [uId, vId, mode] of NAV_EDGES) {
      if (mode !== 'escalator') continue;
      const u = NAV_NODES[uId];
      const v = NAV_NODES[vId];
      if (!u || !v) continue;
      escalators.push({
        from: { x: u.x, y: FLOOR_Y[u.floor] ?? 0, z: u.z },
        to: { x: v.x, y: FLOOR_Y[v.floor] ?? 0, z: v.z },
      });
    }

    for (const esc of escalators) {
      // Orient local +Z strictly downhill from higher landing (hi) to lower landing (lo)
      const hi = esc.from.y >= esc.to.y ? esc.from : esc.to;
      const lo = esc.from.y >= esc.to.y ? esc.to : esc.from;
      const dx = lo.x - hi.x;
      const dz = lo.z - hi.z;
      const horiz = Math.hypot(dx, dz);
      const dy = hi.y - lo.y;
      if (horiz < 4 || dy < 2) continue;

      const yaw = Math.atan2(dx, dz);
      const grp = new THREE.Group();
      grp.position.set(hi.x, hi.y, hi.z);
      grp.rotation.y = yaw;

      const treadW = 3.1;
      const totalW = 3.85;
      const railX = 1.78;
      const landingTrim = 0.7;
      const runLen = Math.max(2.0, horiz - landingTrim * 2);

      // 3a. Flush Horizontal Top & Bottom Landing Comb-Plates + Entry Newels (never poke above floor!)
      for (const end of [
        { zPlate: -0.65, yBase: 0, zComb: landingTrim - 0.15, zRail: -0.55 },
        { zPlate: horiz + 0.65, yBase: -dy, zComb: horiz - landingTrim + 0.15, zRail: horiz + 0.55 },
      ]) {
        const plate = new THREE.Mesh(new THREE.BoxGeometry(totalW, 0.14, 2.7), landingPlateMat);
        plate.position.set(0, end.yBase + 0.03, end.zPlate);
        grp.add(plate);

        const comb = new THREE.Mesh(new THREE.BoxGeometry(treadW, 0.16, 0.32), safetyYellowMat);
        comb.position.set(0, end.yBase + 0.04, end.zComb);
        grp.add(comb);

        for (const side of [-1, 1]) {
          const endGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.05, 2.4), escGlassMat);
          endGlass.position.set(side * railX, end.yBase + 0.58, end.zRail);
          grp.add(endGlass);
          const endCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 2.55), handrailMat);
          endCap.position.set(side * railX, end.yBase + 1.14, end.zRail);
          grp.add(endCap);
        }
      }

      // 3b. Real Strictly-Horizontal Stepped Escalator Treads + Yellow Safety Edge Stripes (InstancedMesh)
      const stepCount = Math.max(10, Math.min(44, Math.round(dy / 0.8)));
      const stepD = runLen / stepCount;
      const stepH = dy / stepCount;

      const stepGeo = new THREE.BoxGeometry(treadW, stepH + 0.18, stepD + 0.1);
      const noseGeo = new THREE.BoxGeometry(treadW - 0.12, 0.08, 0.16);
      const stepInst = new THREE.InstancedMesh(stepGeo, treadDarkMat, stepCount);
      const noseInst = new THREE.InstancedMesh(noseGeo, safetyYellowMat, stepCount);
      const mtx = new THREE.Matrix4();

      for (let i = 0; i < stepCount; i++) {
        const sz = landingTrim + (i + 0.5) * stepD;
        const topY = -((i + 0.5) * stepH);
        mtx.makeTranslation(0, topY - (stepH + 0.18) / 2, sz);
        stepInst.setMatrixAt(i, mtx);
        mtx.makeTranslation(0, topY + 0.02, sz + stepD * 0.42);
        noseInst.setMatrixAt(i, mtx);
      }
      stepInst.instanceMatrix.needsUpdate = true;
      noseInst.instanceMatrix.needsUpdate = true;
      grp.add(stepInst);
      grp.add(noseInst);

      // 3c. Recessed Structural Under-Truss Spine (shortened at ends so corners never pierce upper/lower floor!)
      const trussRun = Math.max(1.5, horiz - 2.0);
      const trussDy = Math.max(0.5, dy - 0.5);
      const trussLen = Math.hypot(trussRun, trussDy);
      const trussPitch = Math.atan2(trussDy, trussRun);
      const truss = new THREE.Mesh(new THREE.BoxGeometry(totalW - 0.2, 0.85, trussLen), trussSteelMat);
      truss.position.set(0, -dy / 2 - 0.72, horiz / 2);
      truss.rotation.x = trussPitch;
      grp.add(truss);

      // 3d. Sloped Tempered-Glass Balustrades, Moving Black Handrails & Glowing Cyan Guide Strips
      const slopeRun = Math.max(1.5, horiz - 1.1);
      const slopeLen = Math.hypot(slopeRun, dy);
      const slopePitch = Math.atan2(dy, slopeRun);
      for (const side of [-1, 1]) {
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, slopeLen), trussSteelMat);
        skirt.position.set(side * railX, -dy / 2 - 0.02, horiz / 2);
        skirt.rotation.x = slopePitch;
        grp.add(skirt);

        const glass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.96, slopeLen), escGlassMat);
        glass.position.set(side * railX, -dy / 2 + 0.62, horiz / 2);
        glass.rotation.x = slopePitch;
        grp.add(glass);

        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, slopeLen + 0.3), handrailMat);
        rail.position.set(side * railX, -dy / 2 + 1.14, horiz / 2);
        rail.rotation.x = slopePitch;
        grp.add(rail);

        const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, slopeLen), escRailMat);
        ledStrip.position.set(side * (railX - 0.14), -dy / 2 + 0.22, horiz / 2);
        ledStrip.rotation.x = slopePitch;
        grp.add(ledStrip);
      }

      this.escalatorGroup.add(grp);
    }

    // 4. Official Tokyo Big Sight C109 Reference Facilities (Strictly synced to C109CtlgNotes.pdf P12–16 & P32–34)
    const kiosks = [
      { floor: '2F', x: -34, z: -48, w: 12, d: 7, h: 4.0, main: '🏪 7-Eleven / Tully\'s', sub: '入口广场2F · 西南Early核验(8:00~)', bg: '#065f46', accent: '#34d399' },
      { floor: '2F', x: 28, z: -22, w: 11, d: 6, h: 3.6, main: '🏪 LAWSON / PRONTO · 🍼授乳', sub: '中央入口大厅2F · ATM / 商务中心', bg: '#1e40af', accent: '#93c5fd' },
      { floor: '2F', x: -14, z: 96, w: 9, d: 5, h: 3.4, main: '☕ カフェテラスロイヤル', sub: '西中庭2F 咖啡简餐 (10:00–16:00)', bg: '#78350f', accent: '#fbbf24' },
      { floor: '1F', x: 24, z: 10, w: 10, d: 6, h: 3.6, main: '🍽️ Eat iT! (422席) · 🏥救护', sub: '会议栋1F美食广场 / 北连廊星巴克', bg: '#0f766e', accent: '#5eead4' },
      { floor: '1F', x: 322, z: 16, w: 9, d: 5, h: 3.4, main: '🏥 东1救护室 (主催者事務室)', sub: '东区常设救护 7:30–18:00 (3日目16:00)', bg: '#991b1b', accent: '#fca5a5' },
      { floor: '1F', x: 405, z: 18, w: 10, d: 5, h: 3.4, main: 'ℹ️ 东2服务台 / 販 / Wacom', sub: '东区本部・失物・目录¥3000・纸袋¥300', bg: '#1e3a8a', accent: '#60a5fa' },
      { floor: '1F', x: 234, z: 16, w: 8, d: 5, h: 3.2, main: '📦 佐川急便 (无现金)', sub: '东1西口外 快递搬出 (午后–17:00)', bg: '#1e293b', accent: '#38bdf8' },
      { floor: '2F', x: 268, z: -12, w: 10, d: 4.5, h: 3.2, main: '⚠️ 东栋全家/Royal/C&C 休止', sub: '东4–6改修工事期间停止营业', bg: '#7f1d1d', accent: '#facc15' },
      { floor: '2F', x: 334, z: -12, w: 10, d: 4.5, h: 3.2, main: '🍜 东2F 源ちゃん/东京湾厨房', sub: '香港饮茶楼营业 (11:00–16:00/17:00)', bg: '#065f46', accent: '#6ee7b7' },
      { floor: '1F', x: 612, z: -14, w: 9, d: 4.5, h: 3.2, main: 'ℹ️ 东7服务台 / 販 / 🍼授乳室', sub: 'Link Space 授乳室・东7失物与贩售', bg: '#075985', accent: '#38bdf8' },
      { floor: '1F', x: 690, z: -104, w: 6, d: 4.0, h: 3.2, main: '📦 邮局ゆうパック (无现金)', sub: '东7东南角 快递搬出 (午后–17:00)', bg: '#991b1b', accent: '#fda4af' },
      { floor: '1F', x: 22, z: 166, w: 10, d: 5, h: 3.4, main: 'ℹ️ 西中庭 / 失物一斉返却', sub: '販・CELSYS・ヤマト纸箱 (16:30一斉返却)', bg: '#115e59', accent: '#2dd4bf' },
      { floor: '2F', x: -84, z: 176, w: 6, d: 8, h: 3.4, main: '🏥 南1 2F救护 / 🏪 LAWSON', sub: '南2F连廊 救护室・便利店・👶护理室', bg: '#991b1b', accent: '#fca5a5' },
      { floor: '1F', x: -101, z: 250, w: 5, d: 6, h: 3.2, main: 'ℹ️ 南2服务台 / 販 / 失物', sub: '南区服务台・准备会官方贩售', bg: '#312e81', accent: '#818cf8' },
      { floor: '4F', x: -18, z: 176, w: 7, d: 4.5, h: 3.2, main: 'ℹ️ 西4服务台 / 販 / 失物', sub: '西4F 企业区服务台与准备会贩售', bg: '#9a3412', accent: '#fbbf24' },
      { floor: '4F', x: -91, z: 238, w: 6, d: 8, h: 3.2, main: '🍔 FOOD SQUARE / 👶护理', sub: '南4F餐厅 (116席 11–16) · 南3仅咨询', bg: '#881337', accent: '#fb7185' },
    ];

    for (const k of kiosks) {
      const parent = this.floorGroups[k.floor];
      const mat = makeBoardMat(k.main, k.sub, k.bg, k.accent);
      const box = new THREE.Mesh(new THREE.BoxGeometry(k.w, k.h, k.d), [
        mat, mat, darkMetalMat, darkMetalMat, mat, mat,
      ]);
      box.position.set(k.x, k.h / 2, k.z);
      parent.add(box);
    }
  }

  /**
   * Build live user GPS / Simulated Location beacon with Google/Apple Maps style directional heading beam & arrow
   */
  _makeHeadingBeamTexture() {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const cx = size / 2;
    const cy = size / 2;
    const maxR = size / 2 - 2;

    // 70-degree directional cone pointing toward +X (0 rad in canvas coordinates)
    const halfArc = (35 * Math.PI) / 180;
    const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, maxR);
    grad.addColorStop(0.0, 'rgba(37, 99, 235, 0.92)');
    grad.addColorStop(0.32, 'rgba(56, 189, 248, 0.72)');
    grad.addColorStop(0.70, 'rgba(56, 189, 248, 0.28)');
    grad.addColorStop(1.0, 'rgba(56, 189, 248, 0.0)');

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, maxR, -halfArc, halfArc);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle crisp bright center ray line
    const rayGrad = ctx.createLinearGradient(cx + 12, cy, cx + maxR * 0.92, cy);
    rayGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    rayGrad.addColorStop(0.45, 'rgba(186, 230, 253, 0.65)');
    rayGrad.addColorStop(1, 'rgba(186, 230, 253, 0.0)');
    ctx.strokeStyle = rayGrad;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx + 14, cy);
    ctx.lineTo(cx + maxR * 0.88, cy);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _buildUserMarker() {
    // Vertical anchor stem connecting ground coordinate to elevated beacon (clears 5.2m tall 4F corporate booths!)
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.85, 6.2, 12),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.72 })
    );
    stem.position.y = 3.1;
    this.userGroup.add(stem);

    const coreMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      emissive: '#3b82f6',
      emissiveIntensity: 0.85,
      roughness: 0.2,
    });
    this.userOrb = new THREE.Mesh(new THREE.SphereGeometry(3.5, 20, 20), coreMat);
    this.userOrb.position.y = 6.8;
    this.userGroup.add(this.userOrb);

    // White halo ring (elevated to y=5.65 so it sits cleanly above BOTH 1F tables & 5.2m 4F corporate pavilions!)
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(3.9, 5.7, 32),
      new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 5.65;
    this.userGroup.add(halo);

    // Pulsing outer ring
    this.userPulse = new THREE.Mesh(
      new THREE.RingGeometry(5.9, 8.2, 32),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.74, depthWrite: false, side: THREE.DoubleSide })
    );
    this.userPulse.rotation.x = -Math.PI / 2;
    this.userPulse.position.y = 5.6;
    this.userGroup.add(this.userPulse);

    // Accuracy circle
    this.userAccCircle = new THREE.Mesh(
      new THREE.CircleGeometry(1, 36),
      new THREE.MeshBasicMaterial({ color: '#3b82f6', transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide })
    );
    this.userAccCircle.rotation.x = -Math.PI / 2;
    this.userAccCircle.position.y = 0.55;
    this.userGroup.add(this.userAccCircle);

    // Compass heading group (elevated to y=5.75 above all booths; rotated cleanly around Y by -heading, pointing along local +X)
    this.userHeadingGroup = new THREE.Group();
    this.userHeadingGroup.position.y = 5.75;

    // 1. Soft gradient view-cone fan (radius 29m, clearly visible even zoomed out!)
    const beamTex = this._makeHeadingBeamTexture();
    const beamMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(58, 58),
      new THREE.MeshBasicMaterial({
        map: beamTex,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    beamMesh.rotation.x = -Math.PI / 2;
    beamMesh.renderOrder = 22;
    this.userHeadingGroup.add(beamMesh);

    // 2. Crisp white-rimmed 3D directional pointer chevron right in front of the blue dot (+X)
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(12.6, 0);
    arrowShape.lineTo(5.8, 4.6);
    arrowShape.lineTo(7.6, 0);
    arrowShape.lineTo(5.8, -4.6);
    arrowShape.closePath();

    const arrowOuter = new THREE.Mesh(
      new THREE.ShapeGeometry(arrowShape),
      new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, depthWrite: false })
    );
    arrowOuter.rotation.x = -Math.PI / 2;
    arrowOuter.position.y = 0.35;
    arrowOuter.scale.set(1.12, 1.18, 1);
    arrowOuter.renderOrder = 23;
    this.userHeadingGroup.add(arrowOuter);

    const arrowInner = new THREE.Mesh(
      new THREE.ShapeGeometry(arrowShape),
      new THREE.MeshBasicMaterial({ color: '#0ea5e9', side: THREE.DoubleSide, depthWrite: false })
    );
    arrowInner.rotation.x = -Math.PI / 2;
    arrowInner.position.y = 0.48;
    arrowInner.renderOrder = 24;
    this.userHeadingGroup.add(arrowInner);

    this.userHeadingCone = this.userHeadingGroup;
    this.userGroup.add(this.userHeadingGroup);

    this.userLabel = this._makeLabelSprite(
      ['我的位置', '2F'],
      { bg: 'rgba(37, 99, 235, 0.94)', border: '#bfdbfe', fontSize: 30, subFontSize: 20, width: 280, height: 110 },
      24,
      9.5
    );
    this.userLabel.position.set(0, 16.8, 0);
    // Like the destination tag, the start tag shows through buildings: the conference tower hides the usual start
    this.userLabel.material.depthTest = false;
    this.userLabel.renderOrder = 44;
    this.userGroup.add(this.userLabel);
    this._addPlaque(this.userLabel, { text: '我的位置', bg: 'rgba(37, 99, 235, 0.95)', border: '#bfdbfe', rank: 0, px: 23, minFullPx: 150 });
    this._lastUserLabelKey = '';

    this.userGroup.visible = false;
  }

  _getCurrentFloorY(floor) {
    const base = FLOOR_Y[floor] ?? 0;
    const extra = (FLOOR_EXPLODE_DELTA[floor] ?? 0) * this.explodeProgress;
    return base + extra;
  }

  // ==================== PUBLIC CONTROLS API ====================

  applyDay(day) {
    this.currentDay = day;
    for (const entry of this.boothVisuals.values()) {
      const absent = entry.booth.absentDays && entry.booth.absentDays.includes(day);
      if (entry.group) entry.group.visible = !absent;
      else entry.mesh.visible = !absent;
      if (entry.pill) entry.pill.visible = !absent;
    }
    for (const entry of this.knownCircleVisuals) {
      entry.group.visible = entry.circle.day === day;
    }
  }

  setFloorFilter(floor) {
    this.floorFilter = floor;
    const showAll = floor === 'ALL';
    this.floorGroups['1F'].visible = showAll || floor === '1F';
    this.floorGroups['2F'].visible = showAll || floor === '2F' || floor === '1F';
    this.floorGroups['4F'].visible = showAll || floor === '4F';

    // When inspecting 1F specifically, make 2F subtle so 1F halls stand out crisply
    for (const shell of this.roofShells) {
      if (!shell.material) continue;
      if (floor === '1F') {
        shell.visible = false;
      } else {
        shell.visible = true;
        shell.material.opacity = this.xrayMode ? 0.14 : 0.45;
      }
    }

    // Highlight labels belonging to active floor
    for (const item of this.hallLabels) {
      item.sprite.visible = showAll || item.hall.floor === floor;
    }
    if (this.planData && this.planOverlayVisible) {
      this._rebuildPlanMeshes();
    }
  }

  setExploded(enabled) {
    this.exploded = !!enabled;
    this.explodeGuideGroup.visible = this.exploded;
    this.escalatorGroup.visible = !this.exploded;
  }

  setXRay(enabled) {
    this.xrayMode = !!enabled;
    for (const shell of this.roofShells) {
      if (!shell.material) continue;
      shell.material.opacity = this.xrayMode ? 0.14 : 0.45;
    }
  }

  setDarkMode(dark) {
    this.darkMode = !!dark;
    const bg = dark ? '#0b1220' : '#dce9f5';
    this.scene.background = new THREE.Color(bg);
    this.scene.fog = new THREE.Fog(bg, 850, 2200);
    this.landMat.color.set(dark ? '#172033' : '#e6edf4');
    this.ambientLight.intensity = dark ? 0.52 : 0.68;
    this.hemiLight.intensity = dark ? 0.62 : 0.85;
    this.sunLight.intensity = dark ? 0.82 : 0.95;
  }

  setPickLocationMode(active) {
    this.pickLocationMode = !!active;
    this.renderer.domElement.style.cursor = active ? 'crosshair' : 'grab';
  }

  /**
   * Zero-allocation fast heading rotation update (safe for 60Hz compass ticks!)
   */
  setUserHeading(headingRad) {
    if (headingRad === null || !Number.isFinite(headingRad)) return;
    this.userState.heading = headingRad;
    if (this.userHeadingGroup) {
      this.userHeadingGroup.rotation.y = -headingRad;
    }
    // A hand-held phone never reports the exact same heading twice: ignore turns too small to see
    if (this.userState.visible && Math.abs(headingRad - this._drawnHeading) > 0.03) this._headingDirty = true;
  }

  /**
   * Update live user marker position & exact location badge
   */
  setUserPosition({ x, z, floor = '2F', label = '我的位置', accuracy = 8, heading = null, visible = true }) {
    this.userState.x = x;
    this.userState.z = z;
    this.userState.floor = floor;
    this.userState.label = label || '我的位置';
    this.userState.accuracy = Math.max(4, Math.min(accuracy || 8, 55));
    if (heading !== null && Number.isFinite(heading)) {
      this.userState.heading = heading;
    }
    this.userState.visible = visible;
    this.userGroup.visible = visible;

    const y = this._getCurrentFloorY(floor);
    this.userGroup.position.set(x, y, z);
    this.userAccCircle.scale.set(this.userState.accuracy, this.userState.accuracy, 1);
    if (this.userHeadingGroup) {
      this.userHeadingGroup.rotation.y = -this.userState.heading;
    }

    // Refresh exact start location & floor tag on badge ONLY when text changes (avoids 60Hz texture churn!)
    const shortLabel = this.userState.label.length > 16
      ? `${this.userState.label.slice(0, 15)}…`
      : this.userState.label;
    const labelKey = `${shortLabel}|${floor}`;
    if (labelKey !== this._lastUserLabelKey) {
      this._lastUserLabelKey = labelKey;
      const tex = this._makeTextTexture([`起点 · ${shortLabel}`, floor], {
        bg: 'rgba(37, 99, 235, 0.95)',
        border: '#bfdbfe',
        fontSize: 30,
        subFontSize: 23,
        width: 400,
        height: 112,
      });
      this.userLabel.scale.set(28, 7.8, 1);
      Object.assign(this.userLabel.userData.plaque.full, { w: 28, h: 7.8 });
      this._setPlaqueContent(this.userLabel, tex, {
        text: `起点 · ${this.userState.label.replace(/\s*[(（].*$/, '').slice(0, 12)}`,
        bg: 'rgba(37, 99, 235, 0.95)',
        border: '#bfdbfe',
      });
    }

    if (this.userState.followCamera && visible) {
      this.controls.target.lerp(new THREE.Vector3(x, y + 3, z), 0.16);
    }
  }

  setFollowCamera(enabled) {
    this.userState.followCamera = !!enabled;
  }

  /**
   * Drop an animated glowing target pin on an exact booth/space coordinate!
   */
  showTargetPin({ x, z, floor = '1F', title = '目标摊位', subtitle = '' }) {
    this.clearTargetPin();
    this.targetPinData = { x, z, floor };
    this._pinHallId =
      HALLS.find((h) => h.floor === floor && Math.abs(x - h.x) <= h.w / 2 && Math.abs(z - h.z) <= h.d / 2)?.id || null;

    const y = this._getCurrentFloorY(floor);
    const pinMeshGroup = new THREE.Group();
    pinMeshGroup.position.set(x, y, z);

    // Compact glowing vertical beam (never clips behind header when zoomed in!)
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 1.0, 9.5, 16),
      new THREE.MeshBasicMaterial({ color: '#f43f5e', transparent: true, opacity: 0.72 })
    );
    beam.position.y = 4.75;
    pinMeshGroup.add(beam);

    // Floating diamond marker
    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(2.2, 0),
      new THREE.MeshStandardMaterial({ color: '#f43f5e', emissive: '#e11d48', emissiveIntensity: 0.75, roughness: 0.2 })
    );
    diamond.position.y = 10.8;
    diamond.name = 'pinDiamond';
    pinMeshGroup.add(diamond);

    // Ground target ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.4, 3.8, 32),
      new THREE.MeshBasicMaterial({ color: '#f43f5e', side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 2.6;
    pinMeshGroup.add(ring);

    const lbl = this._makeLabelSprite(
      subtitle ? [title, subtitle] : [title],
      { bg: 'rgba(190, 18, 60, 0.95)', border: '#fda4af', fontSize: 32, subFontSize: 23, width: 420, height: 116 },
      24,
      6.6,
      true
    );
    lbl.position.set(0, 16.2, 0);
    pinMeshGroup.add(lbl);
    this._addPlaque(lbl, {
      text: title.length > 18 ? `${title.slice(0, 17)}…` : title,
      bg: 'rgba(190, 18, 60, 0.95)',
      border: '#fda4af',
      rank: 0,
      px: 25,
      minFullPx: 150,
    });

    this.pinGroup.add(pinMeshGroup);
    this.activePinGroup = pinMeshGroup;
  }

  clearTargetPin() {
    while (this.pinGroup.children.length > 0) {
      this.pinGroup.remove(this.pinGroup.children[0]);
    }
    this.activePinGroup = null;
    this.targetPinData = null;
  }

  /**
   * Highlight a selected booth block in 3D
   */
  highlightBooth(boothId) {
    // Restore previous
    if (this.selectedBoothId && this.boothVisuals.has(this.selectedBoothId)) {
      const prev = this.boothVisuals.get(this.selectedBoothId);
      const fb = prev.booth?.boothType === 'corporate' ? CORP_FREEBIE_BY_CODE[prev.booth.code] : null;
      const st = fb && this.freebieStatusMap ? this.freebieStatusMap[prev.booth.code] || 'todo' : 'todo';
      const tierMatch =
        this.freebieHighlightMode !== 'off' &&
        !!fb &&
        (this.freebieHighlightMode === 'all' || fb.tier === this.freebieHighlightMode);
      const statusMatch =
        this.freebieStatusFilter === 'ALL' || this.freebieStatusFilter === 'pending'
          ? st !== 'done'
          : st === this.freebieStatusFilter;
      for (const m of prev.highlightMats || []) {
        if (tierMatch && statusMatch) {
          m.emissive.set(st === 'skip' ? '#eab308' : st === 'done' ? '#10b981' : '#f97316');
          m.emissiveIntensity = 0.4;
        } else if (tierMatch && st === 'done') {
          m.emissive.set('#10b981');
          m.emissiveIntensity = 0.14;
        } else {
          m.emissive.set('#000000');
          m.emissiveIntensity = 0;
        }
      }
    }
    this.selectedBoothId = boothId;
    if (boothId && this.boothVisuals.has(boothId)) {
      const cur = this.boothVisuals.get(boothId);
      for (const m of cur.highlightMats || []) {
        m.emissive.set('#e11d48');
        m.emissiveIntensity = 0.45;
      }
    }
  }

  /**
   * Render a 3D multi-floor navigation path with glowing tube & streaming direction beads!
   */
  renderRoute(route) {
    this.clearRoute();
    this.activeRoute = route;
    if (!route || !route.points || route.points.length < 2) return;
    this._rebuildRouteMeshes();
  }

  _makeRouteXRayTexture(repeatCount = 24) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 16;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 16);
    // Crisp glowing dashed X-Ray stripe so occluded behind-wall route segments are instantly legible!
    ctx.fillStyle = 'rgba(56, 189, 248, 0.95)';
    ctx.fillRect(0, 0, 78, 16);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.42)';
    ctx.fillRect(78, 0, 50, 16);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(Math.max(8, repeatCount), 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _rebuildRouteMeshes() {
    while (this.routeGroup.children.length > 0) {
      const c = this.routeGroup.children[0];
      if (c.geometry) c.geometry.dispose();
      this.routeGroup.remove(c);
    }
    if (this.routeXRayTex) {
      this.routeXRayTex.dispose();
      this.routeXRayTex = null;
    }
    this.routeBeads = [];
    this.routeChevrons = [];
    if (!this.activeRoute) return;

    const isFpv = this.fpv.active;
    const pathLift = isFpv ? 0.45 : 2.2;
    const vecs = this.activeRoute.points.map((p) => {
      const y = this._getCurrentFloorY(p.floor) + pathLift;
      return new THREE.Vector3(p.x, y, p.z);
    });

    // Build smooth polyline curve
    const curvePath = new THREE.CurvePath();
    for (let i = 0; i < vecs.length - 1; i++) {
      if (vecs[i].distanceTo(vecs[i + 1]) > 0.1) {
        curvePath.add(new THREE.LineCurve3(vecs[i], vecs[i + 1]));
      }
    }
    if (curvePath.curves.length === 0) return;
    this.routeCurve = curvePath;

    const totalLen = curvePath.getLength();
    const tubeSegments = Math.max(40, Math.min(400, Math.round(totalLen * 0.7)));
    const tubeRadius = isFpv ? 0.36 : 1.35;
    const tubeGeo = new THREE.TubeGeometry(curvePath, tubeSegments, tubeRadius, 10, false);
    const tubeMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#059669',
      emissiveIntensity: isFpv ? 0.95 : 0.7,
      roughness: 0.25,
    });
    const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
    this.routeGroup.add(tubeMesh);

    // Outer translucent glow sleeve (visible unoccluded segments)
    const glowGeo = new THREE.TubeGeometry(curvePath, tubeSegments, isFpv ? 0.85 : 2.35, 8, false);
    const glowMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: isFpv ? 0.34 : 0.28,
      depthWrite: false,
    });
    const glowMesh = new THREE.Mesh(glowGeo, glowMat);
    glowMesh.renderOrder = 4;
    this.routeGroup.add(glowMesh);

    // X-Ray Ghost Pass (GreaterDepth): renders ONLY where route is occluded behind Conference Tower / 4F slabs!
    if (!isFpv) {
      const xrayTex = this._makeRouteXRayTexture(Math.round(totalLen / 9));
      this.routeXRayTex = xrayTex;
      const xrayTubeGeo = new THREE.TubeGeometry(curvePath, tubeSegments, tubeRadius + 0.05, 10, false);
      const xrayTubeMat = new THREE.MeshBasicMaterial({
        map: xrayTex,
        color: '#e0f2fe',
        transparent: true,
        opacity: 0.76,
        depthTest: true,
        depthFunc: THREE.GreaterDepth,
        depthWrite: false,
        side: THREE.FrontSide,
      });
      const xrayTubeMesh = new THREE.Mesh(xrayTubeGeo, xrayTubeMat);
      xrayTubeMesh.renderOrder = 22;
      this.routeGroup.add(xrayTubeMesh);
    }

    // AR-Style 3D Glowing Floor Chevron Arrows along the route (especially vivid in First-Person mode!)
    if (isFpv) {
      const chevShape = new THREE.Shape();
      chevShape.moveTo(0, 1.45);
      chevShape.lineTo(1.35, -0.35);
      chevShape.lineTo(0.75, -0.85);
      chevShape.lineTo(0, 0.25);
      chevShape.lineTo(-0.75, -0.85);
      chevShape.lineTo(-1.35, -0.35);
      chevShape.closePath();
      const chevGeo = new THREE.ShapeGeometry(chevShape);
      chevGeo.rotateX(-Math.PI / 2); // lie flat on floor, tip pointing -Z (we orient with lookAt)
      chevGeo.rotateY(Math.PI);      // tip pointing +Z so Object3D.lookAt aligns tip forward!

      const spacing = 7.5;
      const count = Math.max(4, Math.min(140, Math.floor(totalLen / spacing)));
      for (let i = 1; i <= count; i++) {
        const u = Math.min(0.992, (i * spacing) / totalLen);
        const uAhead = Math.min(0.999, u + 0.004);
        const pt = curvePath.getPointAt(u);
        const ahead = curvePath.getPointAt(uAhead);
        const mat = new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(chevGeo, mat);
        mesh.position.set(pt.x, pt.y + 0.18, pt.z);
        mesh.lookAt(ahead.x, ahead.y + 0.18, ahead.z);
        mesh.renderOrder = 12;
        this.routeGroup.add(mesh);
        this.routeChevrons.push({ mesh, mat, phase: i * 0.45 });
      }
    }

    // Floor transition vertical beacons on escalator points (always readable in 3D overview!)
    for (let i = 1; i < this.activeRoute.points.length; i++) {
      const a = this.activeRoute.points[i - 1];
      const b = this.activeRoute.points[i];
      if (a.floor !== b.floor) {
        const mid = vecs[i - 1].clone().lerp(vecs[i], 0.5);
        const tag = this._makeLabelSprite(
          [`${a.floor} → ${b.floor}`],
          { bg: 'rgba(5, 150, 105, 0.95)', border: '#6ee7b7', fontSize: 34, width: 220, height: 80, radius: 18 },
          isFpv ? 7.5 : 18,
          isFpv ? 2.7 : 6.5,
          !isFpv
        );
        tag.position.set(mid.x, mid.y + (isFpv ? 4.2 : 7), mid.z);
        this.routeGroup.add(tag);
        if (!isFpv) {
          this._addPlaque(tag, {
            text: `${a.floor} → ${b.floor}`,
            bg: 'rgba(5, 150, 105, 0.95)',
            border: '#6ee7b7',
            rank: 2,
            px: 20,
            minFullPx: 70,
          });
        }
      }
    }

    // Animated streaming directional beads (with GreaterDepth X-Ray twin so dots flow visibly through buildings!)
    const beadCount = Math.max(6, Math.min(36, Math.floor(totalLen / 26)));
    const beadRadius = isFpv ? 0.55 : 1.85;
    const beadGeo = new THREE.SphereGeometry(beadRadius, 12, 12);
    const beadMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    const xrayBeadGeo = !isFpv ? new THREE.SphereGeometry(beadRadius + 0.08, 10, 10) : null;
    const xrayBeadMat = !isFpv
      ? new THREE.MeshBasicMaterial({
          color: '#fef08a',
          transparent: true,
          opacity: 0.86,
          depthTest: true,
          depthFunc: THREE.GreaterDepth,
          depthWrite: false,
        })
      : null;
    for (let i = 0; i < beadCount; i++) {
      const bead = new THREE.Mesh(beadGeo, beadMat);
      this.routeGroup.add(bead);
      let xrayMesh = null;
      if (!isFpv) {
        xrayMesh = new THREE.Mesh(xrayBeadGeo, xrayBeadMat);
        xrayMesh.renderOrder = 23;
        this.routeGroup.add(xrayMesh);
      }
      this.routeBeads.push({ mesh: bead, xrayMesh, offset: i / beadCount });
    }
  }

  clearRoute() {
    if (this.fpv.active) this.exitFPV(false);
    this.activeRoute = null;
    this.routeCurve = null;
    if (this.routeXRayTex) {
      this.routeXRayTex.dispose();
      this.routeXRayTex = null;
    }
    this.routeBeads = [];
    this.routeChevrons = [];
    while (this.routeGroup.children.length > 0) {
      this.routeGroup.remove(this.routeGroup.children[0]);
    }
  }

  // ==================== MULTI-STAGE DAY PLAN 3D OVERLAY ====================

  renderPlanOverlay(planRenderData) {
    this.planData = planRenderData;
    this.planOverlayVisible = !!planRenderData;
    this._rebuildPlanMeshes();
  }

  clearPlanOverlay() {
    this.planData = null;
    this.planOverlayVisible = false;
    this._disposePlanGroup();
  }

  _disposePlanGroup() {
    this.planHitMeshes = [];
    for (const tx of this.planXRayTexList) {
      if (tx) tx.dispose();
    }
    this.planXRayTexList = [];
    while (this.planGroup.children.length > 0) {
      const child = this.planGroup.children[0];
      child.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (obj.material.map) obj.material.map.dispose();
          obj.material.dispose();
        }
      });
      this.planGroup.remove(child);
    }
  }

  _makePlanBadgeTexture(badgeText, bgColor, isDone = false, isOptional = false, isSoldOut = false) {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 192;
    const ctx = c.getContext('2d');
    ctx.scale(2, 2);

    // Drop shadow pill
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.45)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = isDone ? '#10b981' : isSoldOut ? '#991b1b' : isOptional ? '#64748b' : bgColor;
    this._roundRect(ctx, 14, 12, 132, 68, 34);
    ctx.fill();
    ctx.restore();

    ctx.lineWidth = 5;
    ctx.strokeStyle = isDone ? '#d1fae5' : isSoldOut ? '#fecaca' : isOptional ? '#cbd5e1' : '#ffffff';
    if (isOptional && !isDone && !isSoldOut) ctx.setLineDash([10, 6]);
    this._roundRect(ctx, 14, 12, 132, 68, 34);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = isDone ? `✓${badgeText}` : isSoldOut ? `✕${badgeText}` : `${badgeText}`;
    ctx.font = `900 ${label.length >= 3 ? 34 : 40}px "Segoe UI", "Microsoft YaHei", sans-serif`;
    ctx.fillText(label, 80, 47);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _rebuildPlanMeshes() {
    this._disposePlanGroup();
    if (!this.planData || !this.planOverlayVisible) {
      this.planGroup.visible = false;
      return;
    }

    const { stops = [], legs = [], completedIds = new Set(), activePhaseId = 'ALL', phaseColorMap = new Map() } = this.planData;
    const floorFilter = this.floorFilter;
    const pathLift = 1.9;

    // 1. Render obstacle-avoiding multi-leg phase ribbons
    for (const leg of legs) {
      if (!leg.points || leg.points.length < 2) continue;
      if (floorFilter !== 'ALL') {
        const touchesFloor = leg.points.some((p) => p.floor === floorFilter);
        if (!touchesFloor) continue;
      }

      const vecs = leg.points.map((p) => new THREE.Vector3(p.x, this._getCurrentFloorY(p.floor) + pathLift, p.z));
      const curvePath = new THREE.CurvePath();
      for (let i = 0; i < vecs.length - 1; i++) {
        if (vecs[i].distanceTo(vecs[i + 1]) > 0.1) {
          curvePath.add(new THREE.LineCurve3(vecs[i], vecs[i + 1]));
        }
      }
      if (curvePath.curves.length === 0) continue;

      const totalLen = curvePath.getLength();
      const segs = Math.max(16, Math.min(180, Math.round(totalLen * 0.5)));
      const color = leg.color || '#2563eb';

      const tubeGeo = new THREE.TubeGeometry(curvePath, segs, 1.0, 8, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.5,
        roughness: 0.3,
        transparent: true,
        opacity: 0.92,
      });
      this.planGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

      // Subtle translucent glow halo
      const haloGeo = new THREE.TubeGeometry(curvePath, segs, 1.85, 6, false);
      const haloMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      });
      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      haloMesh.renderOrder = 3;
      this.planGroup.add(haloMesh);

      // GreaterDepth X-Ray ghost pass so path remains readable beneath 4F slabs
      const xTex = this._makeRouteXRayTexture(Math.max(4, Math.round(totalLen / 11)));
      this.planXRayTexList.push(xTex);
      const xrayGeo = new THREE.TubeGeometry(curvePath, segs, 1.05, 8, false);
      const xrayMat = new THREE.MeshBasicMaterial({
        map: xTex,
        color,
        transparent: true,
        opacity: 0.58,
        depthTest: true,
        depthFunc: THREE.GreaterDepth,
        depthWrite: false,
      });
      const xrayMesh = new THREE.Mesh(xrayGeo, xrayMat);
      xrayMesh.renderOrder = 19;
      this.planGroup.add(xrayMesh);

      // Midpoint directional cone(s) along each leg so travel direction is unmistakable
      const coneCount = totalLen > 120 ? 3 : totalLen > 32 ? 2 : totalLen > 14 ? 1 : 0;
      for (let ci = 1; ci <= coneCount; ci++) {
        const u = ci / (coneCount + 1);
        const u2 = Math.min(0.995, u + 0.015);
        const p1 = curvePath.getPointAt(u);
        const p2 = curvePath.getPointAt(u2);
        const coneGeo = new THREE.ConeGeometry(1.75, 4.2, 8);
        coneGeo.rotateX(Math.PI / 2);
        const coneMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.copy(p1).add(new THREE.Vector3(0, 0.35, 0));
        cone.lookAt(p2.x, p2.y + 0.35, p2.z);
        cone.renderOrder = 11;
        this.planGroup.add(cone);
      }
    }

    // 2. Render compact numbered 3D waypoint markers on each stop
    const coordCount = new Map();
    for (const stop of stops) {
      if (activePhaseId !== 'ALL' && stop.phaseId !== activePhaseId) continue;
      if (floorFilter !== 'ALL' && stop.floor !== floorFilter) continue;
      if (typeof stop.x !== 'number' || typeof stop.z !== 'number') continue;

      const isDone = completedIds.has(stop.id);
      const isSoldOut = !!stop.soldOut;
      const baseColor = phaseColorMap.get(stop.phaseId) || '#2563eb';
      const floorY = this._getCurrentFloorY(stop.floor);

      // Disambiguate stacked stops at the exact same booth (e.g. MIRESI scout vs 14:15 Enako)
      const coordKey = `${stop.floor}_${Math.round(stop.x)}_${Math.round(stop.z)}`;
      const dupIdx = coordCount.get(coordKey) || 0;
      coordCount.set(coordKey, dupIdx + 1);
      const offX = dupIdx === 0 ? 0 : dupIdx * 6.5;
      const offZ = dupIdx === 0 ? 0 : -dupIdx * 4.5;

      const gx = stop.x + offX;
      const gz = stop.z + offZ;
      const anchorY = stop.floor === '4F' ? 4.4 : stop.isWall ? 3.0 : 2.3;
      const badgeY = anchorY + (stop.kind === 'event' ? 9.5 : 7.2);

      const grp = new THREE.Group();
      grp.position.set(gx, floorY, gz);

      // Glowing base ring on the booth/table
      const ringGeo = new THREE.RingGeometry(1.4, 2.5, 20);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: isDone ? '#10b981' : isSoldOut ? '#dc2626' : stop.optional ? '#94a3b8' : baseColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: isDone || isSoldOut ? 0.55 : 0.9,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = anchorY;
      grp.add(ring);

      // Slender pin stem
      const stemH = badgeY - anchorY - 1.6;
      const stemGeo = new THREE.CylinderGeometry(0.18, 0.18, Math.max(1, stemH), 8);
      const stemMat = new THREE.MeshBasicMaterial({
        color: isDone ? '#6ee7b7' : '#f8fafc',
        transparent: true,
        opacity: isDone ? 0.65 : 0.95,
      });
      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.y = anchorY + stemH / 2;
      grp.add(stem);

      // Crisp numbered badge sprite (depth-tested so no ugly z-fight)
      const tex = this._makePlanBadgeTexture(stop.badge, baseColor, isDone, !!stop.optional, isSoldOut);
      const spMat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: isDone ? 0.72 : isSoldOut ? 0.8 : 1.0,
        depthTest: true,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(spMat);
      sp.scale.set(11.5, 6.9, 1);
      sp.position.y = badgeY;
      sp.renderOrder = 16;
      grp.add(sp);

      // Click/hover hit sphere
      const hitGeo = new THREE.SphereGeometry(4.8, 8, 8);
      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.y = badgeY;
      hit.userData = { kind: 'plan_stop', stop };
      grp.add(hit);
      this.planHitMeshes.push(hit);

      this.planGroup.add(grp);
    }

    this.planGroup.visible = this.planOverlayVisible && !this.fpv.active;
  }

  // ==================== FIRST-PERSON VIEW (FPV) GUIDANCE ====================

  enterFPV(initialPose) {
    if (!this.fpv.active) {
      this.fpv.savedCamPos = this.camera.position.clone();
      this.fpv.savedTarget = this.controls.target.clone();
      this.fpv.savedExploded = this.exploded;
      this.fpv.savedFloorFilter = this.floorFilter;
    }

    this.fpv.active = true;
    this.camAnim = null;
    this.controls.enabled = false;

    // Collapse exploded view & show all floors cleanly so corridors/escalators connect naturally
    if (this.exploded) {
      this.exploded = false;
      this.explodeProgress = 0;
      this.explodeGuideGroup.visible = false;
      this.floorGroups['1F'].position.y = FLOOR_Y['1F'];
      this.floorGroups['2F'].position.y = FLOOR_Y['2F'];
      this.floorGroups['4F'].position.y = FLOOR_Y['4F'];
    }
    this.escalatorGroup.visible = true;
    this.setFloorFilter('ALL');
    this.camera.near = 0.5;
    this.camera.updateProjectionMatrix();

    // Hide user marker right beneath camera lens & shrink booth pills into sleek overhead hanging signs!
    this.userGroup.visible = false;
    this._updateBoothPillsForMode(true);

    // Rebuild route at floor-level with AR floor chevrons!
    if (this.activeRoute) this._rebuildRouteMeshes();

    // Snap initial FPV camera pose immediately
    this.fpv.lookYawOffset = 0;
    this.fpv.lookPitchOffset = 0;
    if (initialPose) {
      const eyeY = (FLOOR_Y[initialPose.floor] ?? 0) + (initialPose.yOffset ?? 3.4);
      this.fpv.pos.set(initialPose.x, eyeY, initialPose.z);
      this.fpv.targetPos.copy(this.fpv.pos);
      this.fpv.heading = initialPose.heading ?? 0;
      this.fpv.targetHeading = this.fpv.heading;
      this.fpv.pitch = initialPose.pitch ?? -0.07;
      this.fpv.targetPitch = this.fpv.pitch;
      this._applyFPVCameraImmediate();
    }
  }

  updateFPVPose({ x, y = null, z, floor = '1F', heading = null, pitch = null, instant = false }) {
    if (!this.fpv.active) return;
    const eyeY = y !== null ? y + 3.4 : (FLOOR_Y[floor] ?? 0) + 3.4;
    this.fpv.targetPos.set(x, eyeY, z);
    if (heading !== null && Number.isFinite(heading)) {
      this.fpv.targetHeading = heading;
    }
    if (pitch !== null && Number.isFinite(pitch)) {
      this.fpv.targetPitch = pitch;
    }

    if (instant) {
      this.fpv.pos.copy(this.fpv.targetPos);
      if (heading !== null && Number.isFinite(heading)) {
        this.fpv.heading = heading;
      }
      if (pitch !== null && Number.isFinite(pitch)) {
        this.fpv.pitch = pitch;
      }
      this._applyFPVCameraImmediate();
    }
  }

  resetFPVLook() {
    this.fpv.lookYawOffset = 0;
    this.fpv.lookPitchOffset = 0;
  }

  getFPVLookHeading() {
    return this.fpv.heading + this.fpv.lookYawOffset;
  }

  exitFPV(restoreCamera = true) {
    if (!this.fpv.active) return;
    this.fpv.active = false;
    this.fpv.dragging = false;
    this.controls.enabled = !this._pageZoomed;
    this.camera.near = 1;
    this.camera.fov = 42;
    this.camera.updateProjectionMatrix();

    // Restore user marker, booth pill scales & bird's-eye route ribbon
    this.userGroup.visible = this.userState.visible;
    this._updateBoothPillsForMode(false);
    if (this.activeRoute) this._rebuildRouteMeshes();

    if (restoreCamera && this.fpv.savedCamPos && this.fpv.savedTarget) {
      this.flyTo(
        { x: this.fpv.savedTarget.x, y: this.fpv.savedTarget.y, z: this.fpv.savedTarget.z },
        {
          x: this.fpv.savedCamPos.x - this.fpv.savedTarget.x,
          y: this.fpv.savedCamPos.y - this.fpv.savedTarget.y,
          z: this.fpv.savedCamPos.z - this.fpv.savedTarget.z,
        },
        700
      );
    }
  }

  _updateBoothPillsForMode(isFpv) {
    if (this.activePinGroup) {
      this.activePinGroup.scale.setScalar(isFpv ? 0.55 : 1.0);
    }
    for (const entry of this.knownCircleVisuals) {
      entry.group.scale.setScalar(isFpv ? 0.55 : 1.0);
    }
  }

  _applyFPVCameraImmediate() {
    const yaw = this.fpv.heading + this.fpv.lookYawOffset;
    const pitch = Math.max(-0.72, Math.min(0.62, this.fpv.pitch + this.fpv.lookPitchOffset));
    const cosP = Math.cos(pitch);
    const lookX = this.fpv.pos.x + Math.cos(yaw) * cosP * 20;
    const lookY = this.fpv.pos.y + Math.sin(pitch) * 20;
    const lookZ = this.fpv.pos.z + Math.sin(yaw) * cosP * 20;
    this.camera.position.copy(this.fpv.pos);
    this.camera.lookAt(lookX, lookY, lookZ);
  }

  // ==================== CAMERA PRESETS & FLY-TO ====================

  flyTo(targetPos, camOffset, duration = 750) {
    const startTarget = this.controls.target.clone();
    const startCam = this.camera.position.clone();
    const endTarget = new THREE.Vector3(targetPos.x, targetPos.y, targetPos.z);
    const endCam = endTarget.clone().add(new THREE.Vector3(camOffset.x, camOffset.y, camOffset.z));

    this.camAnim = {
      startTime: performance.now(),
      duration,
      startTarget,
      endTarget,
      startCam,
      endCam,
    };
  }

  _getSidebarShiftX(dist = 400) {
    // On desktop viewports (>920px), shift camera target slightly left so the 3D scene centers cleanly in the right ~70% beside the sidebar!
    return window.innerWidth > 920 ? -Math.min(130, dist * 0.22) : 0;
  }

  resetOverview(animate = true) {
    const sx = this._getSidebarShiftX(780);
    const t = { x: 185 + sx, y: 12, z: 105 };
    const off = { x: -20, y: 660, z: 780 };
    if (animate) {
      this.flyTo(t, off, 850);
    } else {
      this.controls.target.set(t.x, t.y, t.z);
      this.camera.position.set(t.x + off.x, t.y + off.y, t.z + off.z);
      this.controls.update();
    }
  }

  /**
   * Fly to a view that shows all points inside the free part of the screen.
   * @param points [{ x, z, floor }]
   * @param insets { top, right, bottom, left } in px: areas covered by panels
   */
  fitPoints(points, insets, { minDist = 95, animate = true } = {}) {
    if (!points || points.length === 0) return;
    const w = this.renderer.domElement.clientWidth || 1;
    const h = this.renderer.domElement.clientHeight || 1;
    const free = {
      x0: insets.left,
      x1: Math.max(insets.left + 60, w - insets.right),
      y0: insets.top,
      y1: Math.max(insets.top + 60, h - insets.bottom),
    };
    const world = [];
    for (const p of points) {
      const y = this._getCurrentFloorY(p.floor || '1F');
      world.push(new THREE.Vector3(p.x, y, p.z));
    }
    // Start / target carry a name tag: about 26 units wide, 20 above the floor, always facing the camera
    const tags = points.filter((p) => p.tag).map((p) => new THREE.Vector3(p.x, this._getCurrentFloorY(p.floor || '1F') + 20, p.z));
    const cam = this.camera.clone();
    const v = new THREE.Vector3();

    const solve = (azimuth) => {
      const dir = new THREE.Vector3(Math.sin(azimuth) * 0.7, 0.72, Math.cos(azimuth) * 0.7).normalize();
      const right = new THREE.Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
      const ahead = new THREE.Vector3(-Math.sin(azimuth), 0, -Math.cos(azimuth));
      const all = [...world];
      for (const tag of tags) all.push(tag.clone().addScaledVector(right, 13), tag.clone().addScaledVector(right, -13));
      const target = new THREE.Vector3();
      for (const p of all) target.add(p);
      target.divideScalar(all.length);
      let dist = 400;
      for (let i = 0; i < 40; i++) {
        cam.position.copy(target).addScaledVector(dir, dist);
        cam.lookAt(target);
        cam.updateMatrixWorld();
        let x0 = Infinity;
        let x1 = -Infinity;
        let y0 = Infinity;
        let y1 = -Infinity;
        for (const p of all) {
          v.copy(p).project(cam);
          const px = ((v.x + 1) / 2) * w;
          const py = ((1 - v.y) / 2) * h;
          x0 = Math.min(x0, px);
          x1 = Math.max(x1, px);
          y0 = Math.min(y0, py);
          y1 = Math.max(y1, py);
        }
        const unitsPerPx = (2 * dist * Math.tan((cam.fov * Math.PI) / 360)) / h;
        target.addScaledVector(right, ((x0 + x1) / 2 - (free.x0 + free.x1) / 2) * unitsPerPx);
        target.addScaledVector(ahead, -(((y0 + y1) / 2 - (free.y0 + free.y1) / 2) * unitsPerPx) / 0.72);
        const ratio = Math.max((x1 - x0) / (free.x1 - free.x0), (y1 - y0) / (free.y1 - free.y0));
        dist = Math.max(minDist, Math.min(1800, dist * Math.max(0.5, Math.min(2, ratio))));
      }
      return { target, dist, dir };
    };

    // Usual orientation first. A long east-west route does not fit an upright phone that way: turn it to run up the screen
    let best = solve(0);
    if (best.dist > 620 && h > w) {
      const from = points[0];
      const to = points[points.length - 1];
      const turned = solve(Math.atan2(from.x - to.x, from.z - to.z));
      if (turned.dist < best.dist * (best.dist > 1350 ? 1 : 0.8)) best = turned;
    }
    this.controls.maxDistance = Math.max(1350, best.dist * 1.05);
    const offset = best.dir.multiplyScalar(best.dist);
    if (animate) {
      this.flyTo(best.target, offset);
    } else {
      this.camAnim = null;
      this.controls.target.copy(best.target);
      this.camera.position.copy(best.target).add(offset);
      this.controls.update();
    }
  }

  focusWing(wing) {
    const sx = this._getSidebarShiftX(240);
    if (wing === 'east') {
      this.flyTo({ x: 380 + sx, y: 8, z: 35 }, { x: 0, y: 215, z: 220 });
    } else if (wing === 'east_new') {
      this.flyTo({ x: 632 + sx * 0.7, y: 4, z: -25 }, { x: 35, y: 155, z: 165 });
    } else if (wing === 'west') {
      this.flyTo({ x: 8 + sx * 0.7, y: 15, z: 155 }, { x: 0, y: 195, z: 205 });
    } else if (wing === 'south') {
      this.flyTo({ x: -140 + sx * 0.7, y: 14, z: 236 }, { x: -25, y: 190, z: 190 });
    } else if (wing === 'conference') {
      this.flyTo({ x: 0 + sx * 0.5, y: 18, z: -20 }, { x: -55, y: 135, z: -155 });
    } else {
      this.resetOverview(true);
    }
  }

  focusHall(hallId) {
    const hall = HALL_BY_ID[hallId];
    if (!hall) return;
    const y = this._getCurrentFloorY(hall.floor);
    const sx = this._getSidebarShiftX(120);
    this.flyTo({ x: hall.x + sx * 0.45, y: y + 4, z: hall.z }, { x: 0, y: 112, z: 96 });
  }

  focusPoint(x, z, floor = '1F', dist = 62) {
    const y = this._getCurrentFloorY(floor);
    const sx = this._getSidebarShiftX(dist);
    this.flyTo({ x: x + sx * 0.35, y: y + 2, z }, { x: 0, y: dist * 1.15, z: dist * 0.95 });
  }

  /**
   * Return current camera azimuth in radians (for HUD Compass rotation)
   */
  getCameraAzimuth() {
    if (this.fpv.active) {
      const yaw = this.fpv.heading + this.fpv.lookYawOffset;
      return Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
    }
    const dx = this.camera.position.x - this.controls.target.x;
    const dz = this.camera.position.z - this.controls.target.z;
    return Math.atan2(dx, dz);
  }

  // ==================== POINTER EVENTS & RAYCASTING ====================

  _bindEvents() {
    const dom = this.renderer.domElement;

    // 2-finger twist rotation state (supplements OrbitControls' TWO: DOLLY_ROTATE
    // so both two-finger twist spin AND two-finger drag orbit/tilt + pinch zoom work seamlessly)
    const activeTouches = new Map();
    const twistAxis = new THREE.Vector3(0, 1, 0);
    const twistOffset = new THREE.Vector3();
    let lastTwistAngle = null;
    let hadMultiTouch = false;

    const getTwoTouchAngle = () => {
      if (activeTouches.size !== 2) return null;
      const ids = Array.from(activeTouches.keys()).sort((a, b) => a - b);
      const p1 = activeTouches.get(ids[0]);
      const p2 = activeTouches.get(ids[1]);
      return Math.atan2(p2.y - p1.y, p2.x - p1.x);
    };

    dom.addEventListener('pointerdown', (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.camAnim = null; // user drag overrides camera tween immediately
      this._wake();

      if (e.pointerType === 'touch') {
        activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activeTouches.size >= 2) {
          hadMultiTouch = true;
          lastTwistAngle = getTwoTouchAngle();
        } else {
          hadMultiTouch = false;
          lastTwistAngle = null;
        }
      }

      if (this.fpv.active && !this._pageZoomed && (e.pointerType !== 'touch' || activeTouches.size === 1)) {
        this.fpv.dragging = true;
        this.fpv.lastDragX = e.clientX;
        this.fpv.lastDragY = e.clientY;
        dom.style.cursor = 'grabbing';
      }
    });

    dom.addEventListener('wheel', () => this._wake(), { passive: true });

    dom.addEventListener('pointermove', (e) => {
      if (e.buttons) this._wake();
      if (e.pointerType === 'touch' && activeTouches.has(e.pointerId)) {
        activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (!this.fpv.active && !this._pageZoomed && activeTouches.size === 2) {
          const angle = getTwoTouchAngle();
          if (lastTwistAngle !== null && angle !== null) {
            let dAngle = angle - lastTwistAngle;
            if (dAngle > Math.PI) dAngle -= Math.PI * 2;
            else if (dAngle < -Math.PI) dAngle += Math.PI * 2;
            if (Math.abs(dAngle) < 0.8) {
              twistOffset.copy(this.camera.position).sub(this.controls.target);
              twistOffset.applyAxisAngle(twistAxis, dAngle);
              this.camera.position.copy(this.controls.target).add(twistOffset);
              this.camera.lookAt(this.controls.target);
            }
          }
          lastTwistAngle = angle;
          return;
        }
      }

      if (this.fpv.active) {
        if (this.fpv.dragging) {
          const dx = e.clientX - this.fpv.lastDragX;
          const dy = e.clientY - this.fpv.lastDragY;
          this.fpv.lastDragX = e.clientX;
          this.fpv.lastDragY = e.clientY;
          this.fpv.lookYawOffset -= dx * 0.0045;
          this.fpv.lookPitchOffset = Math.max(-0.55, Math.min(0.55, this.fpv.lookPitchOffset + dy * 0.0035));
        }
        return;
      }

      if (e.pointerType === 'touch') return; // skip desktop hover raycasting while panning on touchscreens

      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (this.pickLocationMode) return;
      this._handleHover(e.clientX, e.clientY);
    });

    const cleanupTouch = (e) => {
      if (e.pointerType === 'touch') {
        activeTouches.delete(e.pointerId);
        if (activeTouches.size < 2) lastTwistAngle = null;
        if (activeTouches.size === 0) hadMultiTouch = false;
      }
      if (this.fpv.dragging && (e.pointerType !== 'touch' || activeTouches.size === 0)) {
        this.fpv.dragging = false;
        dom.style.cursor = 'grab';
      }
    };

    window.addEventListener('pointerup', cleanupTouch);
    window.addEventListener('pointercancel', cleanupTouch);

    dom.addEventListener('dblclick', () => {
      if (this.fpv.active) this.resetFPVLook();
    });

    dom.addEventListener('pointerup', (e) => {
      const wasMultiTouch = hadMultiTouch;
      if (e.pointerType === 'touch') {
        activeTouches.delete(e.pointerId);
        if (activeTouches.size < 2) lastTwistAngle = null;
        if (activeTouches.size === 0) hadMultiTouch = false;
      }
      if (this.fpv.active) return;
      if (wasMultiTouch) return; // ignore finger lift at end of 2-finger pinch/rotate
      if (e.pointerType === 'mouse' && e.button !== 0) return; // ignore right-click rotate release
      const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (moved > 6) return; // was a pan/orbit drag, not a click!

      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);

      if (this.pickLocationMode) {
        // First check if user clicked directly on a visible 3D circle, booth, landmark, or hall floor!
        // Respect nearest raycast depth so tapping a 4F hall/booth never pierces down to a 1F circle underneath!
        const visibleMeshes = this.interactableMeshes.filter((m) => this._isObjectVisibleInTree(m));
        const objHits = this.raycaster.intersectObjects(visibleMeshes, false);
        const nearDist = objHits.length > 0 ? objHits[0].distance + 14 : Infinity;
        const nearHits = objHits.filter((h) => h.distance <= nearDist);
        const circleHit = nearHits.find((h) => h.object.userData.kind === 'circle');
        const boothHit = nearHits.find((h) => h.object.userData.kind === 'booth');
        const lmHit = nearHits.find((h) => h.object.userData.kind === 'landmark');
        const hallHit = nearHits.find((h) => h.object.userData.kind === 'hall' && HALL_BY_ID[h.object.userData.hallId]?.status === 'active');

        if (circleHit && this.callbacks.onPickLocation) {
          const c = circleHit.object.userData.circle;
          this.callbacks.onPickLocation({
            x: c.x,
            z: c.z,
            floor: c.floor,
            circle: c,
            hallId: c.hallId,
          });
          return;
        }
        if (boothHit && this.callbacks.onPickLocation) {
          const b = boothHit.object.userData.booth;
          this.callbacks.onPickLocation({
            x: boothHit.point.x,
            z: boothHit.point.z,
            floor: b.floor,
            booth: b,
            hallId: b.hallId,
          });
          return;
        }
        if (lmHit && this.callbacks.onPickLocation) {
          const lm = lmHit.object.userData.landmark;
          this.callbacks.onPickLocation({
            x: lm.x,
            z: lm.z,
            floor: lm.floor,
            landmark: lm,
          });
          return;
        }
        if (hallHit && this.callbacks.onPickLocation) {
          const h = HALL_BY_ID[hallHit.object.userData.hallId];
          this.callbacks.onPickLocation({
            x: hallHit.point.x,
            z: hallHit.point.z,
            floor: h.floor,
            hallId: h.id,
          });
          return;
        }

        // Fallback: intersect current floor's ground plane (for concourses, walkways, plazas)
        // When viewing ALL floors, let app.js infer unambiguous floor (e.g. East 1F / Plaza 2F) instead of clinging to old floor!
        const floor = this.floorFilter === 'ALL' ? this.userState.floor : this.floorFilter;
        const targetPlane = this.groundPickPlanes.find((p) => p.userData.floor === floor) || this.groundPickPlanes[0];
        const hits = this.raycaster.intersectObject(targetPlane);
        if (hits.length > 0 && this.callbacks.onPickLocation) {
          const pt = hits[0].point;
          this.callbacks.onPickLocation({
            x: pt.x,
            z: pt.z,
            floor,
            inferredFromGround: this.floorFilter === 'ALL',
          });
        }
        return;
      }

      const visibleMeshes = [
        ...(this.planGroup.visible ? this.planHitMeshes : []),
        ...this.interactableMeshes,
      ].filter((m) => this._isObjectVisibleInTree(m));
      const hits = this.raycaster.intersectObjects(visibleMeshes, false);
      if (hits.length > 0) {
        // Prioritize plan waypoints, gates, known circle pins, booths & landmarks over hall floor slabs!
        const planHit = hits.find((h) => h.object.userData.kind === 'plan_stop');
        const gateHit = hits.find((h) => h.object.userData.kind === 'gate');
        const circleHit = hits.find((h) => h.object.userData.kind === 'circle');
        const boothHit = hits.find((h) => h.object.userData.kind === 'booth');
        const lmHit = hits.find((h) => h.object.userData.kind === 'landmark');
        const chosen = planHit || gateHit || circleHit || boothHit || lmHit || hits[0];
        const ud = chosen.object.userData;
        if (ud.kind === 'plan_stop' && this.callbacks.onSelectPlanStop) {
          this.callbacks.onSelectPlanStop(ud.stop);
        } else if (ud.kind === 'gate' && this.callbacks.onSelectGate) {
          this.callbacks.onSelectGate(ud.gate);
        } else if (ud.kind === 'circle' && this.callbacks.onSelectCircle) {
          this.callbacks.onSelectCircle(ud.circle);
        } else if (ud.kind === 'booth' && this.callbacks.onSelectBooth) {
          this.callbacks.onSelectBooth(ud.booth);
        } else if (ud.kind === 'landmark' && this.callbacks.onSelectLandmark) {
          this.callbacks.onSelectLandmark(ud.landmark);
        } else if (ud.kind === 'hall' && this.callbacks.onSelectHall) {
          this.callbacks.onSelectHall(HALL_BY_ID[ud.hallId]);
        }
      }
    });

    window.addEventListener('resize', () => this.resize());
  }

  _isObjectVisibleInTree(obj) {
    let cur = obj;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  }

  _handleHover(clientX, clientY) {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const visibleMeshes = [
      ...(this.planGroup.visible ? this.planHitMeshes : []),
      ...this.interactableMeshes,
    ].filter((m) => this._isObjectVisibleInTree(m));
    const hits = this.raycaster.intersectObjects(visibleMeshes, false);

    if (hits.length > 0) {
      const chosen = hits.find((h) => h.object.userData.kind === 'plan_stop')
        || hits.find((h) => h.object.userData.kind === 'gate')
        || hits.find((h) => h.object.userData.kind === 'circle')
        || hits.find((h) => h.object.userData.kind === 'booth')
        || hits.find((h) => h.object.userData.kind === 'landmark')
        || hits[0];
      const ud = chosen.object.userData;
      this.renderer.domElement.style.cursor = 'pointer';
      if (this.callbacks.onHover) {
        this.callbacks.onHover({ ...ud, clientX, clientY });
      }
    } else {
      this.renderer.domElement.style.cursor = 'grab';
      if (this.callbacks.onHover) this.callbacks.onHover(null);
    }
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  // ==================== ANIMATION LOOP ====================

  _animate() {
    requestAnimationFrame(() => this._animate());
    const dt = Math.min(0.1, this.clock.getDelta());
    const now = performance.now();

    // OrbitControls glides on after the finger is lifted: it reports whether the camera still moves
    if (!this.fpv.active && !this.camAnim && this.controls.update()) this._wake(400);
    const moving =
      this.fpv.active ||
      !!this.camAnim ||
      now < this._awakeUntil ||
      Math.abs(this.explodeProgress - (this.exploded ? 1 : 0)) > 0.002;
    const idleFor = now - this._lastRenderAt;
    // The once-a-second frame repairs a canvas the browser dropped in the background
    if (!moving && !this._dirty && !(this._headingDirty && idleFor > 100) && idleFor < 1000) return;
    if (moving) this._animTime += dt; // decorations stand still together with the map
    const t = this._animTime;
    this._dirty = false;
    this._headingDirty = false;
    this._drawnHeading = this.userState.heading;
    this._lastRenderAt = now;
    this.camera.updateMatrixWorld();

    // 1. Smoothly animate Exploded Vertical View
    const targetExplode = this.exploded ? 1 : 0;
    if (Math.abs(this.explodeProgress - targetExplode) > 0.002) {
      this.explodeProgress += (targetExplode - this.explodeProgress) * 0.12;
      this.floorGroups['1F'].position.y = this._getCurrentFloorY('1F');
      this.floorGroups['2F'].position.y = this._getCurrentFloorY('2F');
      this.floorGroups['4F'].position.y = this._getCurrentFloorY('4F');

      if (this.userState.visible) {
        this.userGroup.position.y = this._getCurrentFloorY(this.userState.floor);
      }
      if (this.activePinGroup && this.targetPinData) {
        this.activePinGroup.position.y = this._getCurrentFloorY(this.targetPinData.floor);
      }
      if (this.activeRoute) {
        this._rebuildRouteMeshes();
      }
      if (this.planData && this.planOverlayVisible) {
        this._rebuildPlanMeshes();
      }
    }
    this.planGroup.visible = this.planOverlayVisible && !this.fpv.active;

    // 2. Camera update: First-Person Mode vs OrbitControls Fly-To
    if (this.fpv.active) {
      // Smooth wide-angle FPV FOV (64°)
      if (Math.abs(this.camera.fov - 64) > 0.1) {
        this.camera.fov += (64 - this.camera.fov) * 0.14;
        this.camera.updateProjectionMatrix();
      }
      // Smoothly interpolate FPV eye position, heading (shortest angle), and pitch!
      this.fpv.pos.lerp(this.fpv.targetPos, 0.22);
      let dYaw = this.fpv.targetHeading - this.fpv.heading;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      this.fpv.heading += dYaw * 0.14;
      this.fpv.pitch += (this.fpv.targetPitch - this.fpv.pitch) * 0.14;
      this._applyFPVCameraImmediate();
    } else if (this.camAnim) {
      const p = Math.min(1, (performance.now() - this.camAnim.startTime) / this.camAnim.duration);
      const ease = 1 - Math.pow(1 - p, 3);
      this.controls.target.lerpVectors(this.camAnim.startTarget, this.camAnim.endTarget, ease);
      this.camera.position.lerpVectors(this.camAnim.startCam, this.camAnim.endCam, ease);
      this.controls.update();
      if (p >= 1) {
        this.camAnim = null;
        this._wake();
      }
    }

    // 3. Distance-adaptive visibility for Macro Hall Signs (Booth signage is physically printed/mounted on 3D models!)
    const camDist = this.fpv.active ? 75 : this.camera.position.distanceTo(this.controls.target);
    // Thin floor layers flicker through each other when the depth range is too wide for the distance
    const near = Math.min(20, Math.max(1, camDist * 0.05));
    if (!this.fpv.active && Math.abs(this.camera.near - near) > near * 0.1) {
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }

    const showAllFloors = this.floorFilter === 'ALL';
    const hasRoute = !!this.activeRoute;
    const baseHallOpacity = this.fpv.active ? 0.0 : camDist < 220 ? Math.max(0.0, (camDist - 125) / 95) : 1.0;
    const hallLabelOpacity = hasRoute ? baseHallOpacity * 0.78 : baseHallOpacity;
    for (const { sprite, hall } of this.hallLabels) {
      // Zoomed in on one floor, the name of the hall above or below it would be misleading
      const otherFloor = camDist < 240 && Math.abs(this._getCurrentFloorY(hall.floor) - this.controls.target.y) > 12;
      const floorAllowed = (showAllFloors || hall.floor === this.floorFilter) && !otherFloor;
      sprite.visible = !this.fpv.active && floorAllowed && hallLabelOpacity > 0.12;
      sprite.material.opacity = hallLabelOpacity;
      // Close to the booths, or under the pin's own plaque, a wide plaque would cover what it names
      const underPin = !!this.targetPinData && hall.id === this._pinHallId;
      sprite.userData.plaque.tagOnly = camDist < 240 || underPin;
    }

    // Dim/hide Conference Tower & macro queue labels when zoomed in or viewing an active route so they never block paths
    const macroOpacity = this.fpv.active
      ? 0.0
      : hasRoute
        ? (camDist < 340 ? Math.max(0.0, (camDist - 230) / 110) * 0.42 : 0.55)
        : (camDist < 210 ? Math.max(0.0, (camDist - 120) / 90) : 1.0);
    for (const sp of this.macroLabels) {
      sp.visible = macroOpacity > 0.1;
      sp.material.opacity = macroOpacity;
    }

    // Area plaques (yards, stations, cosplay areas): never wider than part of the screen, and gone at booth distance -
    // unless the camera is centred on that very place
    const viewH = this.renderer.domElement.clientHeight || 1;
    const viewW = this.renderer.domElement.clientWidth || 1;
    const pxPerUnit = viewH / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    const maxPlaquePx = Math.min(viewW * 0.55, 300);
    const plaqueOpacity = this.fpv.active ? 1 : Math.max(0, Math.min(1, (camDist - 90) / 40));
    for (const item of this.landmarkLabels) {
      const { sprite, landmark, baseScale } = item;
      const centred =
        Math.abs(landmark.x - this.controls.target.x) < 12 && Math.abs(landmark.z - this.controls.target.z) < 12;
      const opacity = centred ? 1 : plaqueOpacity;
      sprite.visible = opacity > 0.1;
      sprite.material.opacity = opacity;
      if (!sprite.visible) continue;
      const dist = Math.max(1, sprite.getWorldPosition(this._tmpLabelPos).distanceTo(this.camera.position));
      const shrink = this.fpv.active ? 1 : Math.min(1, maxPlaquePx / ((baseScale.x * pxPerUnit) / dist));
      sprite.scale.set(baseScale.x * shrink, baseScale.y * shrink, 1);
    }

    // 3b. Distance-adaptive & FPV scaling for 3D Access Gate pills (always depth-tested!)
    for (const entry of this.gateVisuals.values()) {
      if (!entry.group.visible) continue;
      if (this.fpv.active) {
        entry.group.getWorldPosition(this._tmpGatePos);
        const d = this._tmpGatePos.distanceTo(this.camera.position);
        entry.pill.visible = d > 10 && d < 110;
        entry.pill.scale.set(9.5, 2.7, 1);
        entry.pill.position.y = 5.4;
        entry.pillMat.depthTest = true;
      } else {
        entry.pill.visible = entry.status !== 'open' ? camDist < 720 : camDist < 360;
        entry.pill.scale.set(17, 4.8, 1);
        entry.pill.position.y = 7.6;
        entry.pillMat.depthTest = true;
      }
      if (entry.arrowGroup.visible) {
        entry.arrowGroup.position.y = 1.55 + Math.sin(t * 4.2) * 0.25;
      }
    }

    // 3c. Signs too small to read become short tags that keep clear of each other
    this._layoutPlaques(pxPerUnit, viewW, viewH);

    // 4. Animate Target Pin & Known Circle Tabletop Gems
    if (this.activePinGroup) {
      const d = this.activePinGroup.getObjectByName('pinDiamond');
      if (d) {
        d.rotation.y = t * 2.2;
        d.position.y = 10.8 + Math.sin(t * 3.5) * 1.1;
      }
    }
    if (this.knownCircleVisuals.length > 0) {
      for (const entry of this.knownCircleVisuals) {
        if (!entry.group.visible) continue;
        entry.gem.rotation.y = t * 1.6 + entry.phase;
        entry.gem.position.y = 1.45 + Math.sin(t * 2.6 + entry.phase) * 0.16;
      }
    }

    // 5. Animate User GPS Pulse Ring
    if (this.userState.visible && !this.fpv.active) {
      const pulse = 1 + ((t * 0.9) % 1) * 1.4;
      this.userPulse.scale.set(pulse, pulse, 1);
      this.userPulse.material.opacity = Math.max(0, 0.72 * (1 - ((t * 0.9) % 1)));
    }

    // 6. Animate Navigation Route Streaming Beads, X-Ray Dashed Flow & FPV AR Floor Chevrons
    if (this.routeXRayTex && !this.fpv.active) {
      this.routeXRayTex.offset.x = -(t * 1.15) % 1;
    }
    if (this.routeCurve && this.routeBeads.length > 0) {
      const speed = 0.085;
      for (const b of this.routeBeads) {
        const u = (b.offset + t * speed) % 1;
        const pos = this.routeCurve.getPointAt(u);
        b.mesh.position.copy(pos);
        if (b.xrayMesh) b.xrayMesh.position.copy(pos);
      }
    }
    if (this.fpv.active && this.routeChevrons.length > 0) {
      for (const ch of this.routeChevrons) {
        const wave = 0.4 + 0.6 * Math.max(0, Math.sin(t * 5.2 - ch.phase));
        ch.mat.opacity = 0.35 + wave * 0.65;
        ch.mesh.scale.setScalar(0.9 + wave * 0.25);
      }
    }

    // 7. Notify compass HUD
    if (this.callbacks.onCameraUpdate) {
      this.callbacks.onCameraUpdate(this.getCameraAzimuth(), camDist);
    }

    this._updatePixelRatio(now, idleFor);
    this.renderer.render(this.scene, this.camera);
  }
}
