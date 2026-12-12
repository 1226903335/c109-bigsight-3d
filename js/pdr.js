/**
 * Indoor Pedestrian Dead Reckoning (PDR) Engine for Tokyo Big Sight
 * Combines:
 *  - DeviceMotionEvent accelerometer step detection (low-pass gravity removal + peak/trough + refractory window)
 *  - DeviceOrientationEvent compass heading (iOS webkitCompassHeading + Android absolute alpha + circular smoothing)
 *  - Exact conversion from True North azimuth to Tokyo Big Sight 3D scene angle (+X = azimuth 56.5°)
 *  - Accumulating drift accuracy estimation + manual step/heading test controls for desktop or sensorless fallback
 */

const SCENE_X_AZIMUTH_DEG = 56.5; // Scene +X axis points NE along East Galleria (azimuth 56.5°)

export class IndoorPDREngine {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;

    this.active = false;
    this.hasMotionSensor = false;
    this.hasCompassSensor = false;
    this.hasPitchSensor = false;
    this._gotAbsoluteOrient = false;

    // Heading in degrees clockwise from True North (0 = N, 90 = E, 180 = S, 270 = W)
    this.rawHeadingDeg = 56.5; // default facing NE along East Galleria
    this.smoothedSin = Math.sin((56.5 * Math.PI) / 180);
    this.smoothedCos = Math.cos((56.5 * Math.PI) / 180);
    this.compassOffsetDeg = 0; // manual calibration offset for steel-building magnetic bias
    this.smoothedPitchRad = -0.06; // subtle downward eye pitch when walking

    // Step parameters
    this.strideLength = 0.65; // meters per step (adjustable 0.45..0.85m)
    this.snapToRoute = true;
    this.stepsSinceCalib = 0;
    this.distSinceCalib = 0;

    // Accelerometer step detector internal state
    this._gravityMag = 9.81;
    this._peakArmed = false;
    this._lastStepTs = 0;
    this._peakThreshold = 1.35; // m/s^2 dynamic bounce above gravity
    this._troughThreshold = -0.45;
    this._minStepIntervalMs = 320;

    this._onMotion = this._handleMotion.bind(this);
    this._onOrientAbs = (e) => this._handleOrientation(e, true);
    this._onOrientRel = (e) => this._handleOrientation(e, false);
  }

  /**
   * Request iOS 13+ sensor permissions (must be invoked from a direct user click gesture!)
   * and attach accelerometer + compass listeners.
   */
  async start() {
    if (this.active) return { ok: true, mode: 'already_active' };

    const permissionErrors = [];

    try {
      if (
        typeof DeviceMotionEvent !== 'undefined' &&
        typeof DeviceMotionEvent.requestPermission === 'function'
      ) {
        const res = await DeviceMotionEvent.requestPermission();
        if (res !== 'granted') permissionErrors.push('加速度计权限被拒绝');
      }
    } catch (err) {
      permissionErrors.push(`加速度计权限异常: ${err.message}`);
    }

    try {
      if (
        typeof DeviceOrientationEvent !== 'undefined' &&
        typeof DeviceOrientationEvent.requestPermission === 'function'
      ) {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') permissionErrors.push('电子罗盘权限被拒绝');
      }
    } catch (err) {
      permissionErrors.push(`罗盘权限异常: ${err.message}`);
    }

    this.active = true;
    this.hasMotionSensor = false;
    this.hasCompassSensor = false;
    this.hasPitchSensor = false;
    this._gotAbsoluteOrient = false;

    window.addEventListener('devicemotion', this._onMotion, true);
    if ('ondeviceorientationabsolute' in window) {
      window.addEventListener('deviceorientationabsolute', this._onOrientAbs, true);
    }
    window.addEventListener('deviceorientation', this._onOrientRel, true);

    return {
      ok: permissionErrors.length === 0,
      warnings: permissionErrors,
    };
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    window.removeEventListener('devicemotion', this._onMotion, true);
    window.removeEventListener('deviceorientationabsolute', this._onOrientAbs, true);
    window.removeEventListener('deviceorientation', this._onOrientRel, true);
  }

  /**
   * Call whenever user anchors/recalibrates at a known booth, landmark, or clean GPS fix!
   */
  resetDrift() {
    this.stepsSinceCalib = 0;
    this.distSinceCalib = 0;
  }

  setStrideLength(meters) {
    this.strideLength = Math.max(0.35, Math.min(1.0, Number(meters) || 0.65));
  }

  setCompassOffset(deg) {
    this.compassOffsetDeg = Number(deg) || 0;
    this._emitHeading();
  }

  /**
   * Calibrate compass offset so the sensor's current heading matches a visually confirmed 3D scene yaw (rad)!
   * Essential inside Tokyo Big Sight's steel halls where magnetometers often have ±20°–45° iron bias.
   */
  calibrateHeadingToSceneRad(targetSceneRad) {
    const targetCompassDeg = (((targetSceneRad * 180) / Math.PI + SCENE_X_AZIMUTH_DEG) % 360 + 360) % 360;
    if (this.hasCompassSensor) {
      const base = ((Math.atan2(this.smoothedSin, this.smoothedCos) * 180) / Math.PI + 360) % 360;
      let diff = targetCompassDeg - base;
      while (diff > 180) diff -= 360;
      while (diff < -180) diff += 360;
      this.compassOffsetDeg = diff;
      this._emitHeading();
    } else {
      this.compassOffsetDeg = 0;
      this.setManualHeadingDeg(targetCompassDeg);
    }
    return targetCompassDeg;
  }

  getPitchRad() {
    return this.smoothedPitchRad;
  }

  /**
   * Manually set heading in degrees clockwise from True North (useful on desktop or compass-free devices)
   */
  setManualHeadingDeg(deg) {
    const norm = ((Number(deg) % 360) + 360) % 360;
    this.rawHeadingDeg = norm;
    const rad = (norm * Math.PI) / 180;
    this.smoothedSin = Math.sin(rad);
    this.smoothedCos = Math.cos(rad);
    this._emitHeading();
  }

  /**
   * Effective calibrated azimuth in degrees clockwise from True North
   */
  getEffectiveHeadingDeg() {
    const base = (Math.atan2(this.smoothedSin, this.smoothedCos) * 180) / Math.PI;
    return ((base + this.compassOffsetDeg) % 360 + 360) % 360;
  }

  /**
   * Convert effective compass heading into Tokyo Big Sight 3D scene yaw angle (radians):
   *   dx = cos(sceneRad), dz = sin(sceneRad)
   */
  getSceneHeadingRad() {
    const deg = this.getEffectiveHeadingDeg();
    return ((deg - SCENE_X_AZIMUTH_DEG) * Math.PI) / 180;
  }

  /**
   * Estimated position error radius in meters (grows ~14% per walked meter since last calibration)
   */
  getEstimatedDriftRadius() {
    return Math.min(45, Math.round(4 + this.distSinceCalib * 0.14));
  }

  /**
   * Trigger a single step (either detected from phone accelerometer OR triggered via manual test/walk button)
   */
  triggerStep(stepMultiplier = 1, overrideSceneRad = null) {
    const len = this.strideLength * stepMultiplier;
    const sceneRad = overrideSceneRad !== null && Number.isFinite(overrideSceneRad)
      ? overrideSceneRad
      : this.getSceneHeadingRad();
    const dx = Math.cos(sceneRad) * len;
    const dz = Math.sin(sceneRad) * len;

    this.stepsSinceCalib += 1;
    this.distSinceCalib += len;

    if (this.callbacks.onStep) {
      this.callbacks.onStep({
        dx,
        dz,
        stepLen: len,
        sceneHeadingRad: sceneRad,
        compassDeg: (((sceneRad * 180) / Math.PI + SCENE_X_AZIMUTH_DEG) % 360 + 360) % 360,
        stepsSinceCalib: this.stepsSinceCalib,
        distSinceCalib: this.distSinceCalib,
        estimatedAccuracy: this.getEstimatedDriftRadius(),
      });
    }
  }

  // ==================== SENSOR HANDLERS ====================

  _handleOrientation(e, isAbsoluteEvent = false) {
    // On Android Chrome, prefer deviceorientationabsolute over relative deviceorientation to avoid North jumps
    if (isAbsoluteEvent && typeof e.alpha === 'number' && !Number.isNaN(e.alpha)) {
      this._gotAbsoluteOrient = true;
    } else if (!isAbsoluteEvent && this._gotAbsoluteOrient && typeof e.webkitCompassHeading !== 'number') {
      return;
    }

    const screenAngle =
      (window.screen?.orientation && typeof window.screen.orientation.angle === 'number')
        ? window.screen.orientation.angle
        : (typeof window.orientation === 'number' ? window.orientation : 0);

    let headingDeg = null;
    // iOS Safari provides direct true/magnetic heading in degrees clockwise from North
    if (typeof e.webkitCompassHeading === 'number' && !Number.isNaN(e.webkitCompassHeading)) {
      headingDeg = e.webkitCompassHeading;
    } else if (typeof e.alpha === 'number' && !Number.isNaN(e.alpha)) {
      // Standard W3C alpha is counter-clockwise from North; compensate screen rotation
      headingDeg = (360 - e.alpha + screenAngle) % 360;
    }

    // Read device tilt pitch (portrait handheld ~72° = level eye horizon; tilting phone up looks up!)
    if (typeof e.beta === 'number' && !Number.isNaN(e.beta)) {
      let tiltDeg = e.beta - 72;
      if (screenAngle === 90 && typeof e.gamma === 'number') {
        tiltDeg = -e.gamma - 72;
      } else if ((screenAngle === -90 || screenAngle === 270) && typeof e.gamma === 'number') {
        tiltDeg = e.gamma - 72;
      }
      const clampedRad = Math.max(-0.55, Math.min(0.55, (tiltDeg * Math.PI) / 180));
      this.smoothedPitchRad = this.smoothedPitchRad * 0.82 + clampedRad * 0.18;
      this.hasPitchSensor = true;
    }

    if (headingDeg === null) return;
    this.hasCompassSensor = true;
    this.rawHeadingDeg = ((headingDeg % 360) + 360) % 360;

    // Circular exponential smoothing avoids 359° <-> 0° wraparound glitches
    const rad = (this.rawHeadingDeg * Math.PI) / 180;
    const alpha = 0.22;
    this.smoothedSin = this.smoothedSin * (1 - alpha) + Math.sin(rad) * alpha;
    this.smoothedCos = this.smoothedCos * (1 - alpha) + Math.cos(rad) * alpha;

    this._emitHeading();
  }

  _handleMotion(e) {
    const acc = e.accelerationIncludingGravity;
    if (!acc || (acc.x === null && acc.y === null && acc.z === null)) return;
    const ax = acc.x || 0;
    const ay = acc.y || 0;
    const az = acc.z || 0;
    const mag = Math.hypot(ax, ay, az);
    if (mag < 0.1) return;

    this.hasMotionSensor = true;

    // Slow low-pass filter tracks local gravity magnitude (~9.81 m/s^2)
    this._gravityMag = this._gravityMag * 0.94 + mag * 0.06;
    const dyn = mag - this._gravityMag;
    const now = performance.now();

    if (!this._peakArmed && dyn > this._peakThreshold) {
      this._peakArmed = true;
    } else if (this._peakArmed && dyn < this._troughThreshold) {
      this._peakArmed = false;
      if (now - this._lastStepTs >= this._minStepIntervalMs) {
        this._lastStepTs = now;
        this.triggerStep(1);
      }
    }
  }

  _emitHeading() {
    if (this.callbacks.onHeading) {
      this.callbacks.onHeading({
        compassDeg: this.getEffectiveHeadingDeg(),
        sceneHeadingRad: this.getSceneHeadingRad(),
        pitchRad: this.smoothedPitchRad,
        hasCompassSensor: this.hasCompassSensor,
        hasMotionSensor: this.hasMotionSensor,
        hasPitchSensor: this.hasPitchSensor,
      });
    }
  }
}
