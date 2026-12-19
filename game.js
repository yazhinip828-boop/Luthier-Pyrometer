(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const levelPillsEl = document.getElementById("levelPills");
  const restartBtn = document.getElementById("restartBtn");
  const muteBtn = document.getElementById("muteBtn");

  // --- Audio Synthesizer (Web Audio API) ---
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.lastHeatBeep = 0;
      this.lastMatchChime = 0;
    }

    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playPluck(normValue) {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(170 + normValue * 260, now);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    }

    playMatchChime() {
      const nowMs = performance.now();
      if (nowMs - this.lastMatchChime < 650) return;
      this.lastMatchChime = nowMs;
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      [523.25, 659.25].forEach((freq, idx) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.05);
        gain.gain.setValueAtTime(0.06, now + idx * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.28);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now + idx * 0.05);
        osc.stop(now + idx * 0.05 + 0.3);
      });
    }

    playHeatWarning() {
      const nowMs = performance.now();
      if (nowMs - this.lastHeatBeep < 900) return;
      this.lastHeatBeep = nowMs;
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.linearRampToValueAtTime(110, now + 0.18);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.21);
    }

    playDissonance() {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      [220, 233].forEach((freq) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now);
        osc.stop(now + 0.23);
      });
    }

    playOutcome(won) {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime;
      const notes = won ? [392, 493.88, 587.33, 783.99] : [261.63, 246.94, 196];
      notes.forEach((freq, i) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = won ? "triangle" : "sawtooth";
        osc.frequency.setValueAtTime(freq, now + i * 0.09);
        gain.gain.setValueAtTime(0.08, now + i * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.45);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now + i * 0.09);
        osc.stop(now + i * 0.09 + 0.46);
      });
    }
  }

  const sound = new SoundEngine();

  // --- Level Definitions ---
  const LEVELS = [
    {
      id: 1,
      name: "Quiet Bench",
      subtitle: "Learn to match the filament color and keep the core safe.",
      timeLimit: 50,
      goalSeconds: 14,
      ambientSpeed: 0.22,
      ambientStrength: 6,
      tensionEnabled: false,
      zones: [
        { label: "Bench I", lane: 0, target: 52, start: 34, sensitivity: 0.8 }
      ]
    },
    {
      id: 2,
      name: "Split-Tone Pair",
      subtitle: "Two lanes, two targets, and cycling expansion & contraction.",
      timeLimit: 60,
      goalSeconds: 18,
      ambientSpeed: 0.42,
      ambientStrength: 12,
      tensionEnabled: false,
      zones: [
        { label: "Left Lane", lane: 0, target: 42, start: 60, sensitivity: 1.0 },
        { label: "Right Lane", lane: 1, target: 68, start: 44, sensitivity: 1.0 }
      ]
    },
    {
      id: 3,
      name: "The Tension Crossing",
      subtitle: "Dissonant strings periodically block the crossing between zones.",
      timeLimit: 68,
      goalSeconds: 20,
      ambientSpeed: 0.48,
      ambientStrength: 14,
      tensionEnabled: true,
      tensionSpeed: 0.55,
      zones: [
        { label: "West Kiln", lane: 0, target: 36, start: 54, sensitivity: 1.0 },
        { label: "East Kiln", lane: 1, target: 72, start: 48, sensitivity: 1.1 }
      ]
    },
    {
      id: 4,
      name: "Furnace Counterpoint",
      subtitle: "Three zones react differently to the same ambient cycle.",
      timeLimit: 75,
      goalSeconds: 22,
      ambientSpeed: 0.58,
      ambientStrength: 16,
      tensionEnabled: true,
      tensionSpeed: 0.45,
      zones: [
        { label: "Quick-Heat", lane: 0, target: 46, start: 58, sensitivity: 1.45, bias: "heat" },
        { label: "Deep-Cool", lane: 1, target: 64, start: 42, sensitivity: 1.45, bias: "cool" },
        { label: "Steady Core", lane: 2, target: 55, start: 55, sensitivity: 0.65, bias: "neutral" }
      ]
    },
    {
      id: 5,
      name: "The Unmaking Chord",
      subtitle: "Rapid cycles, shifting string locks, and three fragile cores.",
      timeLimit: 80,
      goalSeconds: 24,
      ambientSpeed: 0.78,
      ambientStrength: 20,
      tensionEnabled: true,
      tensionSpeed: 0.72,
      zones: [
        { label: "Bass Kiln", lane: 0, target: 34, start: 56, sensitivity: 1.3, bias: "cool" },
        { label: "Tenor Kiln", lane: 1, target: 58, start: 38, sensitivity: 1.2, bias: "neutral" },
        { label: "Treble Kiln", lane: 2, target: 76, start: 52, sensitivity: 1.4, bias: "heat" }
      ]
    }
  ];

  // --- Game State ---
  let unlockedLevel = 1;
  let currentLevelIdx = 0;
  let state = null;
  let lastTime = performance.now();
  const keysHeld = new Set();
  let draggingSlider = false;

  // --- Color & Utility Helpers ---
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  // Maps temperature 0..100 to filament RGB color (cool indigo -> amber -> white-hot crimson)
  function tempToFilamentColor(temp) {
    const t = clamp(temp, 0, 100) / 100;
    let r, g, b;
    if (t < 0.35) {
      const k = t / 0.35;
      r = Math.round(45 + k * 145);
      g = Math.round(70 + k * 70);
      b = Math.round(210 - k * 130);
    } else if (t < 0.7) {
      const k = (t - 0.35) / 0.35;
      r = Math.round(190 + k * 65);
      g = Math.round(140 + k * 75);
      b = Math.round(80 - k * 40);
    } else {
      const k = (t - 0.7) / 0.3;
      r = 255;
      g = Math.round(215 - k * 145);
      b = Math.round(40 + k * 120);
    }
    return `rgb(${r}, ${g}, ${b})`;
  }

  function pointInRect(px, py, rect) {
    return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
  }

  function initLevel(idx) {
    currentLevelIdx = idx;
    const def = LEVELS[idx];
    const zoneCount = def.zones.length;
    const totalWidth = zoneCount * 260 + (zoneCount - 1) * 44;
    const startX = (canvas.width - totalWidth) / 2;

    const zones = def.zones.map((z, i) => ({
      index: i,
      label: z.label,
      targetTemp: z.target,
      currentTemp: z.start,
      fretPos: z.start, // 0..100 controlled by player
      coreIntegrity: 100, // 0..100, melts at 0
      sensitivity: z.sensitivity,
      bias: z.bias || "neutral",
      inTune: false,
      blocked: false,
      rect: {
        x: startX + i * (260 + 44),
        y: 132,
        w: 260,
        h: 310
      }
    }));

    state = {
      level: def,
      zones,
      selectedIndex: 0,
      timeRemaining: def.timeLimit,
      regulationProgress: 0, // seconds all zones held in tune
      ambientPhase: 0, // radians
      ambientValue: 0, // -1..1
      tensionPhase: 0,
      tensionLevel: 0, // 0..1
      blockedCrossing: -1, // index of crossing blocked, or -1
      statusMessage: def.subtitle,
      statusTone: "info",
      outcome: null, // "win" | "lose" | null
      outcomeReason: "",
      uiRects: {
        sliderTrack: { x: 240, y: 525, w: 544, h: 16 },
        minusBtn: { x: 165, y: 513, w: 54, h: 40 },
        plusBtn: { x: 805, y: 513, w: 54, h: 40 },
        overlayRestart: { x: 352, y: 365, w: 150, h: 44 },
        overlayNext: { x: 522, y: 365, w: 150, h: 44 }
      }
    };

    renderLevelPills();
  }

  function renderLevelPills() {
    levelPillsEl.innerHTML = "";
    LEVELS.forEach((lvl, i) => {
      const btn = document.createElement("button");
      btn.className = "level-pill" + (i === currentLevelIdx ? " active" : "");
      btn.textContent = `L${lvl.id}: ${lvl.name}`;
      btn.disabled = lvl.id > unlockedLevel;
      btn.addEventListener("click", () => initLevel(i));
      levelPillsEl.appendChild(btn);
    });
  }

  // --- Input Handling ---
  function adjustSelectedFret(delta) {
    if (!state || state.outcome) return;
    const zone = state.zones[state.selectedIndex];
    if (!zone || zone.blocked) return;
    const prev = zone.fretPos;
    zone.fretPos = clamp(zone.fretPos + delta, 0, 100);
    if (Math.abs(zone.fretPos - prev) > 0.05) {
      sound.playPluck(zone.fretPos / 100);
    }
  }

  function selectZone(index) {
    if (!state || state.outcome) return;
    if (index < 0 || index >= state.zones.length) return;
    const targetZone = state.zones[index];
    if (targetZone.blocked) {
      state.statusMessage = "Dissonant string tension blocks that crossing! Wait for it to clear.";
      state.statusTone = "warn";
      sound.playDissonance();
      return;
    }
    state.selectedIndex = index;
    sound.playPluck(targetZone.fretPos / 100);
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === "r" || e.key === "R") {
      initLevel(currentLevelIdx);
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      if (!state || state.outcome) return;
      const next = (state.selectedIndex + 1) % state.zones.length;
      selectZone(next);
      return;
    }
    if (e.key >= "1" && e.key <= "3") {
      const idx = parseInt(e.key, 10) - 1;
      selectZone(idx);
      return;
    }
    keysHeld.add(e.key);
  });

  window.addEventListener("keyup", (e) => {
    keysHeld.delete(e.key);
  });

  function getCanvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  function updateSliderFromMouse(x) {
    if (!state || state.outcome) return;
    const track = state.uiRects.sliderTrack;
    const norm = clamp((x - track.x) / track.w, 0, 1);
    const zone = state.zones[state.selectedIndex];
    if (zone && !zone.blocked) {
      zone.fretPos = norm * 100;
    }
  }

  canvas.addEventListener("mousedown", (e) => {
    const pos = getCanvasCoords(e);
    if (!state) return;

    if (state.outcome) {
      if (pointInRect(pos.x, pos.y, state.uiRects.overlayRestart)) {
        initLevel(currentLevelIdx);
        return;
      }
      if (
        state.outcome === "win" &&
        currentLevelIdx < LEVELS.length - 1 &&
        pointInRect(pos.x, pos.y, state.uiRects.overlayNext)
      ) {
        initLevel(currentLevelIdx + 1);
        return;
      }
      return;
    }

    // Check zone sprite collisions
    for (let i = 0; i < state.zones.length; i++) {
      if (pointInRect(pos.x, pos.y, state.zones[i].rect)) {
        selectZone(i);
        return;
      }
    }

    // Check on-screen fret controls
    if (pointInRect(pos.x, pos.y, state.uiRects.minusBtn)) {
      adjustSelectedFret(-4);
      return;
    }
    if (pointInRect(pos.x, pos.y, state.uiRects.plusBtn)) {
      adjustSelectedFret(4);
      return;
    }
    const expandedTrack = {
      x: state.uiRects.sliderTrack.x - 10,
      y: state.uiRects.sliderTrack.y - 14,
      w: state.uiRects.sliderTrack.w + 20,
      h: state.uiRects.sliderTrack.h + 28
    };
    if (pointInRect(pos.x, pos.y, expandedTrack)) {
      draggingSlider = true;
      updateSliderFromMouse(pos.x);
      sound.playPluck(state.zones[state.selectedIndex].fretPos / 100);
    }
  });

  window.addEventListener("mousemove", (e) => {
    if (!draggingSlider) return;
    const pos = getCanvasCoords(e);
    updateSliderFromMouse(pos.x);
  });

  window.addEventListener("mouseup", () => {
    draggingSlider = false;
  });

  restartBtn.addEventListener("click", () => initLevel(currentLevelIdx));
  muteBtn.addEventListener("click", () => {
    sound.muted = !sound.muted;
    muteBtn.textContent = sound.muted ? "Sound: Off" : "Sound: On";
  });

  // --- Simulation Update ---
  function update(dt) {
    if (!state || state.outcome) return;

    // Continuous keyboard fret adjustment
    const fretSpeed = 42 * dt;
    if (keysHeld.has("ArrowLeft") || keysHeld.has("a") || keysHeld.has("A")) {
      adjustSelectedFret(-fretSpeed);
    }
    if (keysHeld.has("ArrowRight") || keysHeld.has("d") || keysHeld.has("D")) {
      adjustSelectedFret(fretSpeed);
    }

    // Timer
    state.timeRemaining = Math.max(0, state.timeRemaining - dt);
    if (state.timeRemaining <= 0) {
      triggerOutcome("lose", "Time expired before all kilns were stabilized.");
      return;
    }

    // Ambient expansion & contraction cycle
    state.ambientPhase += dt * state.level.ambientSpeed;
    state.ambientValue = Math.sin(state.ambientPhase); // -1 (contraction) to +1 (expansion)

    // Dissonant string tension cycle
    if (state.level.tensionEnabled && state.zones.length > 1) {
      state.tensionPhase += dt * state.level.tensionSpeed;
      state.tensionLevel = (Math.sin(state.tensionPhase) + 1) / 2; // 0..1
      const crossingCount = state.zones.length - 1;
      if (state.tensionLevel > 0.72) {
        const cycleIdx = Math.floor(state.tensionPhase / (Math.PI * 2)) % crossingCount;
        state.blockedCrossing = cycleIdx;
      } else {
        state.blockedCrossing = -1;
      }
    } else {
      state.tensionLevel = 0;
      state.blockedCrossing = -1;
    }

    // Update zone blocked states based on which crossing is blocked relative to selectedIndex
    state.zones.forEach((z, i) => {
      if (state.blockedCrossing === -1) {
        z.blocked = false;
      } else {
        // Crossing c sits between zone c and c+1
        const c = state.blockedCrossing;
        const crossesBlocked =
          (state.selectedIndex <= c && i > c) || (state.selectedIndex > c && i <= c);
        z.blocked = crossesBlocked;
      }
    });

    // Update each kiln's temperature and core integrity
    let allInTune = true;
    let anyDanger = false;

    for (const z of state.zones) {
      let ambientShift = state.ambientValue * state.level.ambientStrength * z.sensitivity;
      if (z.bias === "heat" && state.ambientValue > 0) ambientShift *= 1.35;
      if (z.bias === "cool" && state.ambientValue < 0) ambientShift *= 1.35;

      const desiredTemp = clamp(z.fretPos + ambientShift, 0, 100);
      z.currentTemp += (desiredTemp - z.currentTemp) * Math.min(1, dt * 3.8);

      const diff = Math.abs(z.currentTemp - z.targetTemp);
      z.inTune = diff <= 6.5;
      if (!z.inTune) allInTune = false;

      // Core melts if too hot (> 84) or drifts far out of tune (> 24)
      if (z.currentTemp > 84) {
        z.coreIntegrity -= (z.currentTemp - 82) * 1.15 * dt;
        anyDanger = true;
      } else if (diff > 22) {
        z.coreIntegrity -= (diff - 20) * 0.55 * dt;
        anyDanger = true;
      } else if (z.inTune) {
        z.coreIntegrity = Math.min(100, z.coreIntegrity + 2.5 * dt);
      }

      if (z.coreIntegrity <= 0) {
        z.coreIntegrity = 0;
        triggerOutcome("lose", `${z.label}'s fragile core melted!`);
        return;
      }
    }

    if (anyDanger) {
      sound.playHeatWarning();
      state.statusMessage = "Warning: Core temperature critical! Re-tune immediately.";
      state.statusTone = "danger";
    } else if (allInTune) {
      state.regulationProgress += dt;
      sound.playMatchChime();
      state.statusMessage = "In tune! Hold all kilns steady to complete regulation.";
      state.statusTone = "good";
    } else {
      state.statusMessage = state.level.subtitle;
      state.statusTone = "info";
    }

    if (state.regulationProgress >= state.level.goalSeconds) {
      triggerOutcome("win", `Workshop stabilized! ${state.level.name} complete.`);
    }
  }

  function triggerOutcome(outcome, reason) {
    state.outcome = outcome;
    state.outcomeReason = reason;
    sound.playOutcome(outcome === "win");
    if (outcome === "win" && state.level.id >= unlockedLevel && unlockedLevel < LEVELS.length) {
      unlockedLevel = state.level.id + 1;
      renderLevelPills();
    }
  }

  // --- Rendering ---
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Workshop background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    bgGrad.addColorStop(0, "#1d130d");
    bgGrad.addColorStop(0.7, "#140d09");
    bgGrad.addColorStop(1, "#0d0805");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle acoustic wood grain lines
    ctx.strokeStyle = "rgba(130, 86, 48, 0.08)";
    ctx.lineWidth = 1;
    for (let y = 90; y < 500; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    drawHUD();
    drawCrossings();
    state.zones.forEach((z, i) => drawKilnZone(z, i === state.selectedIndex));
    drawFretConsole();

    if (state.outcome) {
      drawOutcomeOverlay();
    }
  }

  function drawHUD() {
    // Top HUD bar
    ctx.fillStyle = "rgba(32, 21, 15, 0.92)";
    ctx.fillRect(18, 14, canvas.width - 36, 92);
    ctx.strokeStyle = "#5a3c28";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(18, 14, canvas.width - 36, 92);

    // Level title & status
    ctx.fillStyle = "#f7c97e";
    ctx.font = "bold 18px Georgia, serif";
    ctx.fillText(`Level ${state.level.id}: ${state.level.name}`, 34, 42);

    const toneColors = {
      info: "#cbb49a",
      good: "#7de39c",
      warn: "#f5b851",
      danger: "#ff6b6b"
    };
    ctx.fillStyle = toneColors[state.statusTone] || "#cbb49a";
    ctx.font = "13px Georgia, serif";
    ctx.fillText(state.statusMessage, 34, 66);

    // Ambient Phase Indicator
    const phaseLabel =
      state.ambientValue > 0.15
        ? "Expansion (+Heat)"
        : state.ambientValue < -0.15
        ? "Contraction (-Heat)"
        : "Balanced";
    const phaseColor =
      state.ambientValue > 0.15
        ? "#ff9b54"
        : state.ambientValue < -0.15
        ? "#6ec6ff"
        : "#d7c3aa";

    ctx.fillStyle = "#a88f76";
    ctx.font = "12px Georgia, serif";
    ctx.fillText("AMBIENT PHASE", 520, 38);
    ctx.fillStyle = phaseColor;
    ctx.font = "bold 15px Georgia, serif";
    ctx.fillText(phaseLabel, 520, 60);

    // Regulation Progress Bar
    const progRatio = clamp(state.regulationProgress / state.level.goalSeconds, 0, 1);
    ctx.fillStyle = "#a88f76";
    ctx.font = "12px Georgia, serif";
    ctx.fillText("REGULATION GOAL", 700, 38);
    ctx.fillStyle = "#2b1c14";
    ctx.fillRect(700, 48, 170, 16);
    ctx.fillStyle = progRatio >= 1 ? "#7de39c" : "#e5a952";
    ctx.fillRect(700, 48, 170 * progRatio, 16);
    ctx.strokeStyle = "#6b4932";
    ctx.strokeRect(700, 48, 170, 16);
    ctx.fillStyle = "#f3e6d3";
    ctx.font = "bold 11px monospace";
    ctx.fillText(`${Math.floor(progRatio * 100)}%`, 772, 60);

    // Timer
    ctx.fillStyle = state.timeRemaining < 10 ? "#ff6b6b" : "#f7c97e";
    ctx.font = "bold 22px monospace";
    ctx.fillText(`${Math.ceil(state.timeRemaining)}s`, 915, 58);

    // Bottom status line in HUD
    ctx.fillStyle = "#9b836b";
    ctx.font = "12px Georgia, serif";
    ctx.fillText(
      `Selected: ${state.zones[state.selectedIndex].label}  |  Match the inner filament to the outer target ring`,
      34,
      92
    );
  }

  function drawCrossings() {
    if (state.zones.length < 2) return;
    for (let i = 0; i < state.zones.length - 1; i++) {
      const a = state.zones[i].rect;
      const b = state.zones[i + 1].rect;
      const x1 = a.x + a.w;
      const x2 = b.x;
      const midY = a.y + a.h / 2;
      const isBlocked = state.blockedCrossing === i;
      const vib = state.level.tensionEnabled ? Math.sin(performance.now() * 0.04) * (isBlocked ? 5 : 1.5) : 0;

      ctx.strokeStyle = isBlocked ? "#ff5c5c" : state.tensionLevel > 0.45 ? "#e5a952" : "#5a3c28";
      ctx.lineWidth = isBlocked ? 3.5 : 2;

      for (let s = -1; s <= 1; s++) {
        ctx.beginPath();
        ctx.moveTo(x1, midY + s * 18);
        ctx.quadraticCurveTo((x1 + x2) / 2, midY + s * 18 + vib, x2, midY + s * 18);
        ctx.stroke();
      }

      if (isBlocked) {
        ctx.fillStyle = "#ff5c5c";
        ctx.font = "bold 11px monospace";
        ctx.fillText("LOCKED", (x1 + x2) / 2 - 20, midY - 28);
      }
    }
  }

  function drawKilnZone(zone, isSelected) {
    const { x, y, w, h } = zone.rect;

    // Bench card
    ctx.fillStyle = isSelected ? "#2a1c14" : "#1e140e";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = zone.blocked
      ? "#ff5c5c"
      : isSelected
      ? "#f7c97e"
      : zone.inTune
      ? "#7de39c"
      : "#5a3c28";
    ctx.lineWidth = isSelected ? 3 : 1.5;
    ctx.strokeRect(x, y, w, h);

    // Zone header
    ctx.fillStyle = isSelected ? "#f7c97e" : "#d7c3aa";
    ctx.font = "bold 15px Georgia, serif";
    ctx.fillText(`${zone.index + 1}. ${zone.label}`, x + 14, y + 26);

    if (zone.inTune) {
      ctx.fillStyle = "#7de39c";
      ctx.font = "bold 11px monospace";
      ctx.fillText("IN TUNE", x + w - 64, y + 26);
    } else if (zone.blocked) {
      ctx.fillStyle = "#ff6b6b";
      ctx.font = "bold 11px monospace";
      ctx.fillText("BLOCKED", x + w - 64, y + 26);
    }

    // Target Filament Ring (outer) & Current Filament Core (inner)
    const cx = x + w / 2;
    const cy = y + 120;

    // Outer target ring
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.fillStyle = tempToFilamentColor(zone.targetTemp);
    ctx.fill();
    ctx.strokeStyle = "#120c09";
    ctx.lineWidth = 4;
    ctx.stroke();

    // Inner current filament
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fillStyle = tempToFilamentColor(zone.currentTemp);
    ctx.fill();
    ctx.strokeStyle = zone.inTune ? "#7de39c" : "#f3e6d3";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Labels for target vs current
    ctx.fillStyle = "#cbb49a";
    ctx.font = "12px monospace";
    ctx.fillText(`Target: ${Math.round(zone.targetTemp)}°`, x + 18, y + 206);
    ctx.fillText(`Current: ${Math.round(zone.currentTemp)}°`, x + w - 102, y + 206);

    // Core Integrity Bar
    const integrityRatio = clamp(zone.coreIntegrity / 100, 0, 1);
    ctx.fillStyle = "#a88f76";
    ctx.font = "11px Georgia, serif";
    ctx.fillText("FRAGILE CORE", x + 18, y + 236);

    ctx.fillStyle = "#120c09";
    ctx.fillRect(x + 18, y + 244, w - 36, 14);
    ctx.fillStyle =
      integrityRatio > 0.55 ? "#7de39c" : integrityRatio > 0.25 ? "#f5b851" : "#ff5c5c";
    ctx.fillRect(x + 18, y + 244, (w - 36) * integrityRatio, 14);
    ctx.strokeStyle = "#5a3c28";
    ctx.strokeRect(x + 18, y + 244, w - 36, 14);

    // Sensitivity tag
    ctx.fillStyle = "#9b836b";
    ctx.font = "11px Georgia, serif";
    ctx.fillText(`Thermal Bias: ${zone.bias}`, x + 18, y + 284);
  }

  function drawFretConsole() {
    const zone = state.zones[state.selectedIndex];
    const { sliderTrack, minusBtn, plusBtn } = state.uiRects;

    ctx.fillStyle = "rgba(32, 21, 15, 0.94)";
    ctx.fillRect(18, 466, canvas.width - 36, 134);
    ctx.strokeStyle = "#5a3c28";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(18, 466, canvas.width - 36, 134);

    ctx.fillStyle = "#f7c97e";
    ctx.font = "bold 15px Georgia, serif";
    ctx.fillText(`Soundboard-Fret Pyrometer — ${zone.label}`, 36, 494);

    // Minus / Plus buttons
    [
      { rect: minusBtn, label: "−" },
      { rect: plusBtn, label: "+" }
    ].forEach((b) => {
      ctx.fillStyle = "#3a261b";
      ctx.fillRect(b.rect.x, b.rect.y, b.rect.w, b.rect.h);
      ctx.strokeStyle = "#b88a5a";
      ctx.strokeRect(b.rect.x, b.rect.y, b.rect.w, b.rect.h);
      ctx.fillStyle = "#fff2dc";
      ctx.font = "bold 22px monospace";
      ctx.fillText(b.label, b.rect.x + 20, b.rect.y + 27);
    });

    // Fretboard slider track
    const grad = ctx.createLinearGradient(sliderTrack.x, 0, sliderTrack.x + sliderTrack.w, 0);
    grad.addColorStop(0, tempToFilamentColor(0));
    grad.addColorStop(0.5, tempToFilamentColor(50));
    grad.addColorStop(1, tempToFilamentColor(100));
    ctx.fillStyle = grad;
    ctx.fillRect(sliderTrack.x, sliderTrack.y, sliderTrack.w, sliderTrack.h);
    ctx.strokeStyle = "#6b4932";
    ctx.strokeRect(sliderTrack.x, sliderTrack.y, sliderTrack.w, sliderTrack.h);

    // Fret markers
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    for (let f = 1; f < 10; f++) {
      const fx = sliderTrack.x + (sliderTrack.w * f) / 10;
      ctx.beginPath();
      ctx.moveTo(fx, sliderTrack.y);
      ctx.lineTo(fx, sliderTrack.y + sliderTrack.h);
      ctx.stroke();
    }

    // Slider knob
    const knobX = sliderTrack.x + (zone.fretPos / 100) * sliderTrack.w;
    ctx.beginPath();
    ctx.arc(knobX, sliderTrack.y + sliderTrack.h / 2, 13, 0, Math.PI * 2);
    ctx.fillStyle = "#f7c97e";
    ctx.fill();
    ctx.strokeStyle = "#120c09";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = "#cbb49a";
    ctx.font = "12px monospace";
    ctx.fillText(`Fret Setting: ${Math.round(zone.fretPos)}°`, 452, 578);
  }

  function drawOutcomeOverlay() {
    ctx.fillStyle = "rgba(10, 6, 4, 0.78)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#241811";
    ctx.fillRect(262, 190, 500, 250);
    ctx.strokeStyle = state.outcome === "win" ? "#7de39c" : "#ff6b6b";
    ctx.lineWidth = 3;
    ctx.strokeRect(262, 190, 500, 250);

    ctx.fillStyle = state.outcome === "win" ? "#7de39c" : "#ff6b6b";
    ctx.font = "bold 28px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(
      state.outcome === "win" ? "Workshop Stabilized!" : "Core Melted / Unstable",
      canvas.width / 2,
      250
    );

    ctx.fillStyle = "#e6d5c1";
    ctx.font = "15px Georgia, serif";
    ctx.fillText(state.outcomeReason, canvas.width / 2, 295);

    const { overlayRestart, overlayNext } = state.uiRects;

    // Restart button
    ctx.fillStyle = "#7b4922";
    ctx.fillRect(overlayRestart.x, overlayRestart.y, overlayRestart.w, overlayRestart.h);
    ctx.strokeStyle = "#f7c97e";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(overlayRestart.x, overlayRestart.y, overlayRestart.w, overlayRestart.h);
    ctx.fillStyle = "#fff6e6";
    ctx.font = "bold 15px Georgia, serif";
    ctx.fillText("Restart (R)", overlayRestart.x + overlayRestart.w / 2, overlayRestart.y + 27);

    // Next level button
    if (state.outcome === "win" && currentLevelIdx < LEVELS.length - 1) {
      ctx.fillStyle = "#2f6b45";
      ctx.fillRect(overlayNext.x, overlayNext.y, overlayNext.w, overlayNext.h);
      ctx.strokeStyle = "#7de39c";
      ctx.strokeRect(overlayNext.x, overlayNext.y, overlayNext.w, overlayNext.h);
      ctx.fillStyle = "#eafff1";
      ctx.fillText("Next Level →", overlayNext.x + overlayNext.w / 2, overlayNext.y + 27);
    }

    ctx.textAlign = "left";
  }

  // --- Main Loop ---
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  initLevel(0);
  requestAnimationFrame(loop);
})();
