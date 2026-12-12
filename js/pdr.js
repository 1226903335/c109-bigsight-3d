/**
 * Indoor Pedestrian Dead Reckoning (PDR) Engine for Tokyo Big Sight
 * Combines:
 *  - DeviceMotionEvent accelerometer step detection (low-pass gravity removal + peak/trough + refractory window)
 *  - DeviceOrientationEvent compass heading (iOS webkitCompassHeading + Android absolute alpha + circular smoothing)
 *  - Exact conversion from True North azimuth to Tokyo Big Sight 3D scene angle (+X = azimuth 56.5°)
 *  - Accumulating drift accuracy estimation + manual step/heading test controls for desktop or sensorless fallback
 */

const SCENE_X_AZIMUTH_DEG = 56.5; // Scene +X axis points NE along East Galleria (azimuth 56.5°)

/**
 * Compute singularity-free True-North compass azimuth (0..360° CW from N) and eye pitch (rad)
 * directly from the full W3C Z-X'-Y'' 3D rotation matrix R = Rz(alpha) * Rx(beta) * Ry(gamma).
 *
 * Why this is essential:
 *   Naive `360 - e.alpha` suffers severe Euler gimbal lock whenever the phone is held upright
 *   (beta ≈ 70°–110°): a tiny 5° wrist roll swings `alpha` by 60°+, and tilting across vertical
 *   (beta = 90°) flips `alpha` by ~180°! Projecting the physical back-camera axis (-Z) into
 *   Earth ENU space eliminates gimbal lock completely across all handheld angles & screen rotations.
 */
export function computeCompassAndPitchFromEvent(e) {
  const screenAngle =
    (window.screen?.orientation && typeof window.screen.orientation.angle === 'number')
      ? window.screen.orientation.angle
      : (typeof window.orientation === 'number' ? window.orientation : 0);

  const hasAlpha = typeof e.alpha === 'number' && !Number.isNaN(e.alpha);
  const hasBeta = typeof e.beta === 'number' && !Number.isNaN(e.beta);
  const hasGamma = typeof e.gamma === 'number' && !Number.isNaN(e.gamma);
  const rad = Math.PI / 180;

  let headingDeg = null;
  let pitchRad = null;

  if (hasBeta && hasGamma) {
    const b = e.beta * rad;
    const g = e.gamma * rad;
    const cB = Math.cos(b);
    const sB = Math.sin(b);
    const cG = Math.cos(g);
    const sG = Math.sin(g);

    // Physical back-of-phone (-z) vertical elevation in Earth ENU: smooth across beta=90° & landscape!
    const frontUp = cB * cG; // Z_z
    const backUp = -frontUp;
    const elevRad = Math.asin(Math.max(-1, Math.min(1, backUp)));
    // +14° comfort offset: holding the phone naturally (~76° portrait) looks straight level ahead
    pitchRad = Math.max(-0.45, Math.min(0.48, elevRad + 14 * rad));

    if (typeof e.webkitCompassHeading === 'number' && !Number.isNaN(e.webkitCompassHeading)) {
      // iOS CoreMotion already applies 3D tilt compensation to webkitCompassHeading
      headingDeg = ((e.webkitCompassHeading % 360) + 360) % 360;
    } else if (hasAlpha) {
      const a = e.alpha * rad;
      const cA = Math.cos(a);
      const sA = Math.sin(a);

      // Device -z (back camera / look direction) projected onto Earth horizontal (East, North) plane
      const backEast = -(cA * sG + sA * sB * cG);
      const backNorth = -(sA * sG - cA * sB * cG);
      const backHoriz = Math.hypot(backEast, backNorth);

      // Device screen-top vector projected onto Earth horizontal plane (fallback when flat face-up)
      const sRad = screenAngle * rad;
      const sSin = Math.sin(sRad);
      const sCos = Math.cos(sRad);
      const xEast = cA * cG - sA * sB * sG;
      const xNorth = sA * cG + cA * sB * sG;
      const yEast = -sA * cB;
      const yNorth = cA * cB;
      const topEast = xEast * sSin + yEast * sCos;
      const topNorth = xNorth * sSin + yNorth * sCos;
      const topHoriz = Math.hypot(topEast, topNorth);

      // Pure back-camera (-z) for all handheld/upright poses (tilt >39° from flat, frontUp <= 0.78);
      // smooth blend to screen-top only when phone lies nearly flat face-up (frontUp 0.78 -> 0.94).
      const flatWeight = frontUp > 0.78 ? Math.min(1, (frontUp - 0.78) / 0.16) : 0;

      let dirEast = 0;
      let dirNorth = 0;
      if (backHoriz > 1e-4 && flatWeight < 1) {
        dirEast += (backEast / backHoriz) * (1 - flatWeight);
        dirNorth += (backNorth / backHoriz) * (1 - flatWeight);
      }
      if (topHoriz > 1e-4 && flatWeight > 0) {
        dirEast += (topEast / topHoriz) * flatWeight;
        dirNorth += (topNorth / topHoriz) * flatWeight;
      }

      if (Math.hypot(dirEast, dirNorth) > 1e-4) {
        headingDeg = ((Math.atan2(dirEast, dirNorth) * 180) / Math.PI + 360) % 360;
      }
    }
  } else if (typeof e.webkitCompassHeading === 'number' && !Number.isNaN(e.webkitCompassHeading)) {
    headingDeg = ((e.webkitCompassHeading % 360) + 360) % 360;
  } else if (hasAlpha) {
    headingDeg = (((360 - e.alpha + screenAngle) % 360) + 360) % 360;
  }

  return { headingDeg, pitchRad };
}

export class IndoorPDREngine {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;

    this.active = false;
    this.hasMotionSensor = false;
    this.hasCompassSensor = false;
    this.hasPitchSensor = false;
    this.hasGyroSensor = false;
    this._gotAbsoluteOrient = false;
    this._lastOmega = 0;
    this._lastGyroTs = 0;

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
    this.hasGyroSensor = false;
    this._gotAbsoluteOrient = false;
    this._lastOmega = 0;
    this._lastGyroTs = 0;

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
    const isOverrideHeading = overrideSceneRad !== null && Number.isFinite(overrideSceneRad);
    const sceneRad = isOverrideHeading ? overrideSceneRad : this.getSceneHeadingRad();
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
        isOverrideHeading,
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

    const { headingDeg, pitchRad } = computeCompassAndPitchFromEvent(e);

    if (pitchRad !== null) {
      if (!this.hasPitchSensor) {
        this.smoothedPitchRad = pitchRad;
        this.hasPitchSensor = true;
      } else if (Math.abs(pitchRad - this.smoothedPitchRad) > 0.008) {
        this.smoothedPitchRad = this.smoothedPitchRad * 0.84 + pitchRad * 0.16;
      }
    }

    if (headingDeg === null) return;
    this.rawHeadingDeg = headingDeg;

    if (!this.hasCompassSensor) {
      // Snap cleanly on the very first real compass sample
      this.hasCompassSensor = true;
      const rad = (headingDeg * Math.PI) / 180;
      this.smoothedSin = Math.sin(rad);
      this.smoothedCos = Math.cos(rad);
      this._emitHeading();
      return;
    }

    // Shortest signed angular delta in [-180°, +180°]
    const curDeg = ((Math.atan2(this.smoothedSin, this.smoothedCos) * 180) / Math.PI + 360) % 360;
    const diffDeg = ((headingDeg - curDeg + 540) % 360) - 180;

    // Gyro-gated stationary stabilization: suppresses indoor magnetometer spikes/jitter when phone isn't rotating!
    const gyroFresh = this.hasGyroSensor && (performance.now() - this._lastGyroTs < 400);
    const isStill = gyroFresh && this._lastOmega < 4.5;

    let stepDeg = 0;
    if (isStill) {
      if (Math.abs(diffDeg) > 35) {
        // Sudden magnetometer spike while phone is stationary -> ignore wild jump!
        return;
      }
      if (Math.abs(diffDeg) < 2.0) {
        // Sub-2° magnetic tremor while holding still -> keep camera rock-steady
        this._emitHeading();
        return;
      }
      stepDeg = diffDeg * 0.035;
    } else {
      if (Math.abs(diffDeg) < 0.7) {
        this._emitHeading();
        return;
      }
      // Clamp single-event magnetic glitches while still supporting smooth, fast human turns
      const clamped = Math.max(-28, Math.min(28, diffDeg));
      stepDeg = clamped * 0.2;
    }

    const nextDeg = (curDeg + stepDeg + 360) % 360;
    const nextRad = (nextDeg * Math.PI) / 180;
    this.smoothedSin = Math.sin(nextRad);
    this.smoothedCos = Math.cos(nextRad);

    this._emitHeading();
  }

  _handleMotion(e) {
    // Track gyroscope angular velocity magnitude (deg/s per W3C spec, sign-invariant!) for stillness gating
    const rr = e.rotationRate;
    if (rr && (rr.alpha !== null || rr.beta !== null || rr.gamma !== null)) {
      const omega = Math.hypot(rr.alpha || 0, rr.beta || 0, rr.gamma || 0);
      this._lastOmega = this._lastOmega * 0.55 + omega * 0.45;
      this._lastGyroTs = performance.now();
      this.hasGyroSensor = true;
    }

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
