
(() => {
  "use strict";

  const WIDTH = 960;
  const HEIGHT = 540;
  const canvas = document.querySelector("#game");
  const context = canvas.getContext("2d");
  const keys = new Set();
  const controlButtons = document.querySelectorAll("[data-control]");
  const savedRecords = loadRecords();
  let audioContext = null;
  let muted = false;
  const state = {
    gameStatus: "title",
    elapsed: 0,
    lastFrame: 0,
    player: { x: WIDTH / 2, y: 170, vx: 0, vy: 0, width: 28, height: 34, landed: false },
    terrain: [
      { x: 0, y: 430 }, { x: 65, y: 414 }, { x: 145, y: 414 }, { x: 190, y: 437 }, { x: 255, y: 446 },
      { x: 340, y: 421 }, { x: 420, y: 450 }, { x: 540, y: 450 }, { x: 625, y: 426 },
      { x: 715, y: 445 }, { x: 760, y: 425 }, { x: 840, y: 425 }, { x: 890, y: 438 }, { x: 960, y: 423 }
    ],
    homePad: { x: 420, width: 120 },
    pads: [
      { x: 65, width: 80, name: "NORTH OUTPOST" },
      { x: 420, width: 120, name: "HOME AIRLOCK" },
      { x: 760, width: 80, name: "EAST OUTPOST" }
    ],
    touchdown: null,
    oxygen: 100,
    lowOxygenTimer: 0,
    lowOxygenWarned: false,
    hull: 100,
    wave: 1,
    maxWaves: 3,
    screenShake: 0,
    hitCooldown: 0,
    rescued: 0,
    score: 0,
    bestScore: savedRecords.bestScore,
    highestWave: savedRecords.highestWave,
    combo: 0,
    particles: [],
    callouts: [],
    debug: false,
    stars: Array.from({ length: 110 }, (_, index) => ({
      x: (index * 127 + 41) % WIDTH,
      y: (index * 71 + 19) % 375,
      size: index % 9 === 0 ? 2 : 1,
      phase: index * 0.73,
      depth: 0.3 + (index % 7) * 0.1
    })),
    carried: 0,
    maxCarry: 3,
    astronauts: createCrew(1),
    canisters: createCanisters(),
    supplyPods: [],
    nextSupplyDrop: 18,
    meteors: [],
    nextMeteor: 14,
    vents: [{ x: 280, timer: 0 }, { x: 680, timer: 7 }]
  };

  function resizeCanvas() {
    const ratio = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.round(WIDTH * ratio);
    canvas.height = Math.round(HEIGHT * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function playTone(frequency, duration, type, volume) {
    if (muted) return;
    if (!window.AudioContext) {
      console.warn("Moon Rescue sound is unavailable in this browser.");
      return;
    }
    if (!audioContext) audioContext = new window.AudioContext();
    if (audioContext.state === "suspended") {
      audioContext.resume().catch(error => console.warn("Moon Rescue audio could not resume.", error));
    }
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }

  function addCallout(x, y, text, color) {
    state.callouts.push({ x, y, text, color, life: 1.4 });
    if (state.callouts.length > 20) state.callouts.shift();
  }

  function drawCallouts() {
    for (const callout of state.callouts) {
      context.globalAlpha = Math.min(1, callout.life);
      context.fillStyle = callout.color;
      context.font = "bold 13px Trebuchet MS, sans-serif";
      context.textAlign = "center";
      context.fillText(callout.text, callout.x, callout.y);
    }
    context.globalAlpha = 1;
  }

  function update(dt) {
    state.elapsed += dt;
    if (state.gameStatus !== "playing") return;
    state.screenShake = Math.max(0, state.screenShake - dt);
    state.hitCooldown = Math.max(0, state.hitCooldown - dt);
    const player = state.player;
    const thrust = 190;
    const mass = 1 + state.carried * 0.18;
    const thrusting = keys.has("ArrowLeft") || keys.has("a") || keys.has("ArrowRight") ||
      keys.has("d") || keys.has("ArrowUp") || keys.has("w");
    state.oxygen = Math.max(0, state.oxygen - (0.32 + state.carried * 0.11 + (thrusting ? 0.22 : 0)) * dt);
    if (state.oxygen === 0) {
      state.gameStatus = "gameover";
      playTone(74, 0.45, "sawtooth", 0.06);
    }
    if (state.oxygen < 25) {
      state.lowOxygenTimer += dt;
      if (!state.lowOxygenWarned) {
        state.lowOxygenWarned = true;
        addCallout(player.x, player.y - 28, "LOW O2", "#ff687b");
      }
      if (state.lowOxygenTimer >= 1.2) {
        state.lowOxygenTimer = 0;
        playTone(620, 0.12, "sine", 0.025);
      }
    } else if (state.oxygen > 30) {
      state.lowOxygenWarned = false;
      state.lowOxygenTimer = 0;
    }
    if (player.landed && (keys.has("ArrowUp") || keys.has("w"))) player.landed = false;
    if (player.landed) {
      player.vx = 0;
      player.vy = 0;
    } else {
      player.vy += 34 * dt;
      if (keys.has("ArrowLeft") || keys.has("a")) player.vx -= thrust / mass * dt;
      if (keys.has("ArrowRight") || keys.has("d")) player.vx += thrust / mass * dt;
      if (keys.has("ArrowUp") || keys.has("w")) player.vy -= thrust / mass * dt;
      player.vx *= Math.pow(0.985, dt * 60);
      player.vy *= Math.pow(0.995, dt * 60);
      player.x = Math.max(player.width / 2, Math.min(WIDTH - player.width / 2, player.x + player.vx * dt));
      player.y = Math.max(player.height / 2, Math.min(HEIGHT - player.height / 2, player.y + player.vy * dt));
    }
    const feet = [player.x - player.width * 0.42, player.x, player.x + player.width * 0.42];
    const contactY = Math.min(...feet.map(getTerrainY));
    if (!player.landed && player.y + player.height / 2 >= contactY) {
      const impactSpeed = Math.hypot(player.vx, player.vy);
      const onPad = state.pads.some(pad => feet[0] >= pad.x && feet[2] <= pad.x + pad.width);
      const levelSurface = Math.max(...feet.map(getTerrainY)) - contactY <= 5;
      state.touchdown = { impactSpeed, safe: onPad && levelSurface && Math.abs(player.vx) <= 24 && Math.abs(player.vy) <= 32 };
      for (let i = 0; i < 10; i += 1) {
        emitParticle(player.x, contactY - 2, (Math.random() - 0.5) * 70, -Math.random() * 28, "#c8b99a", 0.55);
      }
      player.y = contactY - player.height / 2;
      player.vx = 0;
      if (state.touchdown.safe) {
        player.vy = 0;
        player.landed = true;
      } else {
        state.combo = 0;
        addCallout(player.x, player.y - 30, "SLOW DOWN!", "#ffb36b");
        state.hull = Math.max(0, state.hull - Math.max(20, impactSpeed * 0.9));
        state.screenShake = 0.28;
        player.vy = -28;
        if (state.hull === 0) state.gameStatus = "gameover";
      }
      if (state.touchdown.safe && state.carried > 0) {
        state.combo += 1;
        const multiplier = 1 + Math.min(state.combo - 1, 4) * 0.25;
        const rescuedNow = state.carried;
        addCallout(player.x, player.y - 28, `+${rescuedNow} RESCUED`, "#8be3c2");
        state.rescued += state.carried;
        state.score += Math.floor(state.carried * 250 * multiplier);
        if (impactSpeed < 10) state.score += 100;
        playTone(500, 0.13, "sine", 0.045);
        playTone(680, 0.2, "sine", 0.04);
        updateRecords();
        state.carried = 0;
        state.oxygen = Math.min(100, state.oxygen + 12);
        if (state.astronauts.every(astronaut => astronaut.rescued)) {
          state.score += Math.floor(state.oxygen * 10);
          updateRecords();
          if (state.wave >= state.maxWaves) {
            state.gameStatus = "victory";
          } else {
            state.wave += 1;
            state.astronauts = createCrew(state.wave);
            state.oxygen = Math.min(state.oxygen, 100 - state.wave * 7);
            state.player.landed = false;
            state.player.y -= 8;
            state.nextMeteor = state.elapsed + Math.max(8, 20 - state.wave * 2);
            updateRecords();
          }
        }
      }
    }
    for (const astronaut of state.astronauts) {
      const astronautY = getTerrainY(astronaut.x) - 18;
      if (!astronaut.rescued && state.carried < state.maxCarry &&
          Math.hypot(player.x - astronaut.x, player.y - astronautY) < 27) {
        astronaut.rescued = true;
        state.carried += 1;
      }
    }
    for (const canister of state.canisters) {
      const canisterY = getTerrainY(canister.x) - 14;
      if (!canister.collected && Math.hypot(player.x - canister.x, player.y - canisterY) < 24) {
        canister.collected = true;
        state.oxygen = Math.min(100, state.oxygen + 35);
        addCallout(canister.x, canisterY - 18, "+35% O2", "#8de2ef");
        playTone(760, 0.2, "sine", 0.05);
      }
    }
    if (state.elapsed >= state.nextSupplyDrop) {
      state.supplyPods.push({ x: 230 + Math.random() * 500, y: 70 });
      state.nextSupplyDrop = state.elapsed + 42;
    }
    for (let i = state.supplyPods.length - 1; i >= 0; i -= 1) {
      const pod = state.supplyPods[i];
      const surfaceY = getTerrainY(pod.x) - 18;
      pod.y = Math.min(surfaceY, pod.y + 24 * dt);
      if (Math.hypot(player.x - pod.x, player.y - pod.y) < 30 || pod.y >= surfaceY) {
        state.canisters.push({ x: pod.x, y: surfaceY - 10, collected: false });
        state.supplyPods.splice(i, 1);
      }
    }
    if (state.elapsed >= state.nextMeteor) {
      state.meteors.push({ x: Math.random() * WIDTH, y: -12, vx: (Math.random() - 0.5) * 55, vy: 90 });
      state.nextMeteor = state.elapsed + 20;
    }
    for (let i = state.meteors.length - 1; i >= 0; i -= 1) {
      const meteor = state.meteors[i];
      meteor.x += meteor.vx * dt;
      meteor.y += meteor.vy * dt;
      if (Math.hypot(player.x - meteor.x, player.y - meteor.y) < 24) {
        if (state.hitCooldown === 0) {
          state.hull = Math.max(0, state.hull - 30);
          state.hitCooldown = 0.8;
          state.screenShake = 0.3;
          playTone(110, 0.3, "triangle", 0.06);
          if (state.hull === 0) state.gameStatus = "gameover";
        }
        state.meteors.splice(i, 1);
      } else if (meteor.y > HEIGHT) {
        state.meteors.splice(i, 1);
      }
    }
    for (const vent of state.vents) {
      vent.timer += dt;
      const phase = Math.floor(vent.timer / 6) % 3;
      if (phase === 2 && Math.abs(player.x - vent.x) < 52 &&
          player.y > getTerrainY(vent.x) - 100 && player.y < getTerrainY(vent.x)) {
        player.vx += Math.sign(player.x - vent.x || 1) * 55 * dt;
        player.vy -= 35 * dt;
        if (state.hitCooldown === 0) {
          state.hull = Math.max(0, state.hull - 12 * dt);
          state.screenShake = Math.max(state.screenShake, 0.08);
          if (state.hull === 0) state.gameStatus = "gameover";
        }
      }
    }
    if (thrusting) {
      const direction = keys.has("ArrowUp") || keys.has("w") ? "up" :
        keys.has("ArrowLeft") || keys.has("a") ? "left" : "right";
      if (direction === "up") emitParticle(player.x, player.y + 15, (Math.random() - 0.5) * 28, 55 + Math.random() * 45, "#ffbd68", 0.35);
      else emitParticle(player.x + (direction === "left" ? 14 : -14), player.y, direction === "left" ? 65 : -65, (Math.random() - 0.5) * 28, "#ffbd68", 0.3);
    }
    if (player.y + player.height / 2 > contactY - 24 && Math.abs(player.vx) > 12) {
      emitParticle(player.x, contactY - 2, -player.vx * 0.2, -4 - Math.random() * 8, "#c8b99a", 0.7);
    }
    for (const particle of state.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.life -= dt;
    }
    state.particles = state.particles.filter(particle => particle.life > 0);
    for (const callout of state.callouts) {
      callout.y -= 24 * dt;
      callout.life -= dt;
    }
    state.callouts = state.callouts.filter(callout => callout.life > 0);
  }

  function getTerrainY(x) {
    const points = state.terrain;
    for (let i = 1; i < points.length; i += 1) {
      if (x <= points[i].x) {
        const left = points[i - 1];
        const right = points[i];
        const t = (x - left.x) / (right.x - left.x);
        return left.y + (right.y - left.y) * t;
      }
    }
    return points[points.length - 1].y;
  }

  function draw() {
    const sky = context.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, "#0b1425");
    sky.addColorStop(1, "#171c2b");
    context.fillStyle = sky;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    drawSky();
    context.save();
    if (state.screenShake > 0) {
      const intensity = state.screenShake * 14;
      context.translate((Math.random() - 0.5) * intensity, (Math.random() - 0.5) * intensity);
    }
    drawMeteors();
    drawVents();
    drawTerrain();
    drawAstronauts();
    drawCanisters();
    drawSupplyPods();
    drawParticles();
    drawCallouts();
    drawLander();
    context.restore();
    drawHud();
    if (state.debug) drawDebug();
    drawOverlay();
  }

  function drawSky() {
    for (const star of state.stars) {
      const alpha = 0.35 + (Math.sin(state.elapsed * 1.8 + star.phase) + 1) * 0.28;
      context.globalAlpha = alpha;
      context.fillStyle = "#dce9ff";
      const x = (star.x - state.player.x * 0.015 * star.depth + WIDTH) % WIDTH;
      context.fillRect(x, star.y, star.size, star.size);
    }
    context.globalAlpha = 1;
    const earth = context.createRadialGradient(776, 113, 8, 790, 128, 57);
    earth.addColorStop(0, "#83d7ea");
    earth.addColorStop(0.55, "#377fae");
    earth.addColorStop(1, "#17365e");
    context.fillStyle = earth;
    context.beginPath();
    context.arc(790, 128, 53, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "rgba(201, 237, 232, .66)";
    context.beginPath();
    context.ellipse(778, 112, 16, 8, -0.5, 0, Math.PI * 2);
    context.ellipse(802, 143, 12, 6, 0.6, 0, Math.PI * 2);
    context.fill();
  }

  function drawMeteors() {
    for (const meteor of state.meteors) {
      context.strokeStyle = "rgba(255, 124, 112, .35)";
      context.setLineDash([5, 6]);
      context.beginPath();
      context.moveTo(meteor.x, meteor.y);
      context.lineTo(meteor.x + meteor.vx * 1.2, meteor.y + 110);
      context.stroke();
      context.setLineDash([]);
      if (meteor.y < 55) {
        context.fillStyle = "rgba(255, 104, 120, .72)";
        context.beginPath();
        context.moveTo(meteor.x + meteor.vx, 74);
        context.lineTo(meteor.x + meteor.vx - 7, 85);
        context.lineTo(meteor.x + meteor.vx + 7, 85);
        context.closePath();
        context.fill();
      }
      context.fillStyle = "#ffb17a";
      context.beginPath();
      context.arc(meteor.x, meteor.y, 6, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawVents() {
    for (const vent of state.vents) {
      const phase = Math.floor(vent.timer / 6) % 3;
      const surfaceY = getTerrainY(vent.x);
      if (phase === 0) continue;
      context.strokeStyle = phase === 1 ? "#e8a65d" : "#b9dbe8";
      context.lineWidth = phase === 1 ? 2 : 5;
      context.globalAlpha = phase === 1 ? 0.65 : 0.45 + Math.sin(state.elapsed * 16) * 0.15;
      context.beginPath();
      context.moveTo(vent.x, surfaceY);
      context.quadraticCurveTo(vent.x - 18, surfaceY - 38, vent.x, surfaceY - 72);
      context.quadraticCurveTo(vent.x + 18, surfaceY - 38, vent.x, surfaceY);
      context.stroke();
      context.globalAlpha = 1;
    }
  }

  function drawAstronauts() {
    for (const astronaut of state.astronauts) {
      if (astronaut.rescued) continue;
      const y = getTerrainY(astronaut.x) - 18;
      context.fillStyle = "#f4d18a";
      context.beginPath();
      context.arc(astronaut.x, y - 7, 5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#dce8f8";
      context.fillRect(astronaut.x - 4, y - 2, 8, 10);
      context.strokeStyle = "#dce8f8";
      context.lineWidth = 2;
      const wave = Math.sin(state.elapsed * 4 + astronaut.x) * 5;
      context.beginPath();
      context.moveTo(astronaut.x - 4, y + 8); context.lineTo(astronaut.x - 7, y + 12);
      context.moveTo(astronaut.x + 4, y + 8); context.lineTo(astronaut.x + 7, y + 12);
      context.moveTo(astronaut.x + 4, y); context.lineTo(astronaut.x + 9, y - 6 - wave);
      context.stroke();
      const beacon = 0.35 + (Math.sin(state.elapsed * 5 + astronaut.x) + 1) * 0.3;
      context.globalAlpha = beacon;
      context.fillStyle = "#ff667a";
      context.beginPath();
      context.arc(astronaut.x + 8, y - 12, 3, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 1;
    }
  }

  function drawCanisters() {
    for (const canister of state.canisters) {
      if (canister.collected) continue;
      const y = getTerrainY(canister.x) - 10;
      context.globalAlpha = 0.18 + (Math.sin(state.elapsed * 3 + canister.x) + 1) * 0.12;
      context.fillStyle = "#69e5f6";
      context.beginPath();
      context.arc(canister.x, y - 1, 16 + Math.sin(state.elapsed * 3 + canister.x) * 2, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 1;
      context.fillStyle = "#8de2ef";
      context.fillRect(canister.x - 7, y - 10, 14, 19);
      context.fillStyle = "#41788c";
      context.fillRect(canister.x - 5, y - 8, 10, 15);
      context.fillStyle = "#d9f9ff";
      context.fillRect(canister.x - 4, y - 6, 8, 3);
      context.fillStyle = "#8de2ef";
      context.fillRect(canister.x - 3, y - 14, 6, 4);
    }
  }

  function drawSupplyPods() {
    for (const pod of state.supplyPods) {
      context.strokeStyle = "rgba(235, 239, 255, .8)";
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(pod.x - 14, pod.y - 22); context.lineTo(pod.x - 4, pod.y - 3);
      context.moveTo(pod.x + 14, pod.y - 22); context.lineTo(pod.x + 4, pod.y - 3);
      context.stroke();
      context.fillStyle = "#dfe9ff";
      context.beginPath();
      context.arc(pod.x, pod.y - 23, 16, Math.PI, 0);
      context.fill();
      context.fillStyle = "#f0ac62";
      context.fillRect(pod.x - 7, pod.y - 8, 14, 14);
    }
  }

  function emitParticle(x, y, vx, vy, color, life) {
    if (state.particles.length >= 180) state.particles.shift();
    state.particles.push({ x, y, vx, vy, color, life, maxLife: life, size: 2 + Math.random() * 2 });
  }

  function drawParticles() {
    for (const particle of state.particles) {
      context.globalAlpha = particle.life / particle.maxLife;
      context.fillStyle = particle.color;
      context.beginPath();
      context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawHud() {
    const oxygen = state.oxygen;
    const low = oxygen < 25;
    const barX = 28;
    const barY = 26;
    const barWidth = 190;
    context.fillStyle = "rgba(8, 13, 25, .78)";
    context.fillRect(16, 12, WIDTH - 32, 54);
    context.fillStyle = "#324055";
    context.fillRect(barX, barY, barWidth, 14);
    context.fillStyle = low && Math.sin(state.elapsed * 8) > 0 ? "#ff586b" : low ? "#c33c52" : "#79dfbf";
    context.fillRect(barX, barY, barWidth * oxygen / 100, 14);
    context.fillStyle = "#edf4ff";
    context.font = "12px Trebuchet MS, sans-serif";
    context.textAlign = "left";
    context.fillText(`O₂ ${Math.ceil(oxygen)}%`, barX, 56);
    context.fillText(`CARRIED ${state.carried}`, 270, 42);
    context.fillText(`RESCUED ${state.rescued}`, 430, 42);
    context.fillText(`SCORE ${state.score}`, 620, 42);
    context.fillText(`WAVE ${state.wave}/${state.maxWaves}`, 690, 42);
    if (state.combo > 1) context.fillText(`COMBO x${(1 + Math.min(state.combo - 1, 4) * 0.25).toFixed(2)}`, 690, 57);
    context.fillStyle = "#324055";
    context.fillRect(770, 28, 140, 10);
    context.fillStyle = state.hull < 30 ? "#ff586b" : "#71a6e8";
    context.fillRect(770, 28, 140 * state.hull / 100, 10);
    context.fillStyle = "#edf4ff";
    context.fillText(`HULL ${Math.ceil(state.hull)}%`, 770, 56);
    context.fillText(`BEST ${state.bestScore}`, 852, 56);
    context.fillText(muted ? "MUTED" : "M SOUND", 842, 42);
  }

  function drawDebug() {
    const player = state.player;
    context.strokeStyle = "#ff6378";
    context.lineWidth = 1;
    context.strokeRect(player.x - player.width / 2, player.y - player.height / 2, player.width, player.height);
    context.beginPath();
    context.moveTo(player.x, player.y);
    context.lineTo(player.x + player.vx * 0.4, player.y + player.vy * 0.4);
    context.stroke();
    context.strokeStyle = "#f4d18a";
    for (const astronaut of state.astronauts) {
      if (!astronaut.rescued) {
        context.beginPath();
        context.arc(astronaut.x, getTerrainY(astronaut.x) - 18, 27, 0, Math.PI * 2);
        context.stroke();
      }
    }
    context.strokeStyle = "#8de2ef";
    for (const canister of state.canisters) {
      if (!canister.collected) {
        context.beginPath();
        context.arc(canister.x, getTerrainY(canister.x) - 14, 24, 0, Math.PI * 2);
        context.stroke();
      }
    }
  }

  function drawOverlay() {
    if (state.gameStatus === "playing") return;
    context.fillStyle = "rgba(5, 9, 17, .72)";
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.textAlign = "center";
    context.fillStyle = "#eff5ff";
    context.font = "700 36px Trebuchet MS, sans-serif";
    const title = state.gameStatus === "title" ? "MOON RESCUE" :
      state.gameStatus === "paused" ? "MISSION PAUSED" : "MISSION LOST";
    const overlayTitle = state.gameStatus === "victory" ? "MISSION COMPLETE!" : title;
    context.fillText(overlayTitle, WIDTH / 2, 218);
    context.fillStyle = "#9fb2ca";
    context.font = "16px Trebuchet MS, sans-serif";
    const prompt = state.gameStatus === "title" ? "Press ENTER / SPACE or tap to launch" :
      state.gameStatus === "paused" ? "Press P to resume · R to restart" :
      state.gameStatus === "victory" ? "All crews are home · Press R to fly again" : "Press R to launch again";
    context.fillText(prompt, WIDTH / 2, 254);
    context.font = "13px Trebuchet MS, sans-serif";
    context.fillText("THRUST  WASD / ARROWS     ·     PAUSE  P     ·     RESTART  R", WIDTH / 2, 294);
    context.fillText(`BEST SCORE ${state.bestScore}     ·     HIGHEST WAVE ${state.highestWave}`, WIDTH / 2, 320);
  }

  function loadRecords() {
    try {
      return {
        bestScore: Math.max(0, Number(window.localStorage.getItem("moonRescue.bestScore")) || 0),
        highestWave: Math.max(1, Number(window.localStorage.getItem("moonRescue.highestWave")) || 1)
      };
    } catch (error) {
      console.warn("Moon Rescue could not read saved records.", error);
      return { bestScore: 0, highestWave: 1 };
    }
  }

  function updateRecords() {
    state.bestScore = Math.max(state.bestScore, state.score);
    state.highestWave = Math.max(state.highestWave, state.wave);
    try {
      window.localStorage.setItem("moonRescue.bestScore", String(state.bestScore));
      window.localStorage.setItem("moonRescue.highestWave", String(state.highestWave));
    } catch (error) {
      console.warn("Moon Rescue could not save records.", error);
    }
  }

  function resetRun() {
    state.gameStatus = "playing";
    state.player = { x: WIDTH / 2, y: 170, vx: 0, vy: 0, width: 28, height: 34, landed: false };
    state.oxygen = 100;
    state.lowOxygenTimer = 0;
    state.hull = 100;
    state.wave = 1;
    state.screenShake = 0;
    state.hitCooldown = 0;
    state.carried = 0;
    state.rescued = 0;
    state.score = 0;
    state.combo = 0;
    state.touchdown = null;
    state.particles.length = 0;
    state.callouts.length = 0;
    state.supplyPods.length = 0;
    state.nextSupplyDrop = state.elapsed + 18;
    state.meteors.length = 0;
    state.nextMeteor = state.elapsed + 14;
    state.vents.forEach((vent, index) => { vent.timer = index * 7; });
    state.astronauts = createCrew(1);
    state.canisters = createCanisters();
    keys.clear();
  }

  function createCrew(wave) {
    const crewByWave = [
      [180, 720, 840],
      [150, 300, 700, 860],
      [125, 280, 650, 790, 890]
    ];
    return crewByWave[wave - 1].map(x => ({ x, y: 0, rescued: false }));
  }

  function createCanisters() {
    return [{ x: 320, y: 430, collected: false }, { x: 630, y: 430, collected: false }];
  }

  function drawTerrain() {
    context.fillStyle = "#5b6070";
    context.beginPath();
    context.moveTo(0, HEIGHT);
    context.lineTo(0, getTerrainY(0));
    for (const point of state.terrain) context.lineTo(point.x, point.y);
    context.lineTo(WIDTH, HEIGHT);
    context.closePath();
    context.fill();
    for (const pad of state.pads) {
      const padY = getTerrainY(pad.x + pad.width / 2);
      context.fillStyle = "#c8d0d9";
      context.fillRect(pad.x, padY - 5, pad.width, 5);
      const nearPad = Math.abs(state.player.x - (pad.x + pad.width / 2)) < pad.width / 2 + 28;
      const safe = nearPad && Math.abs(state.player.vx) < 24 && Math.abs(state.player.vy) < 32;
      const beaconColor = safe ? "#7ce6b2" : state.carried > 0 && Math.sin(state.elapsed * 6) > 0 ? "#ffc66d" : "#6f8ca9";
      context.fillStyle = beaconColor;
      context.beginPath();
      context.arc(pad.x + pad.width / 2, padY - 13, 4, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = "#818a9a";
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(pad.x + 12, padY - 4);
      context.lineTo(pad.x + 22, padY - 15);
      context.moveTo(pad.x + pad.width - 12, padY - 4);
      context.lineTo(pad.x + pad.width - 22, padY - 15);
      context.stroke();
      context.fillStyle = "#9aa9bd";
      context.font = "8px Trebuchet MS, sans-serif";
      context.textAlign = "center";
      context.fillText(pad.name, pad.x + pad.width / 2, padY - 21);
    }
  }

  function drawLander() {
    const { x, y } = state.player;
    const flicker = 8 + Math.sin(state.elapsed * 34) * 3;
    if (keys.has("ArrowUp") || keys.has("w")) drawFlame(x, y + 10, x - 5, y + flicker + 10, x + 5, y + flicker + 10);
    if (keys.has("ArrowLeft") || keys.has("a")) drawFlame(x + 13, y, x + flicker + 13, y - 4, x + flicker + 13, y + 4);
    if (keys.has("ArrowRight") || keys.has("d")) drawFlame(x - 13, y, x - flicker - 13, y - 4, x - flicker - 13, y + 4);
    context.fillStyle = "#d9e3ed";
    context.beginPath();
    context.moveTo(x - 12, y - 8); context.lineTo(x - 8, y - 15);
    context.lineTo(x + 8, y - 15); context.lineTo(x + 12, y - 8);
    context.lineTo(x + 10, y + 9); context.lineTo(x - 10, y + 9);
    context.closePath();
    context.fill();
    context.fillStyle = "#244b68";
    context.beginPath();
    context.ellipse(x, y - 6, 6, 5, 0, Math.PI, Math.PI * 2);
    context.fill();
    context.strokeStyle = "#d9e3ed";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x - 8, y + 8); context.lineTo(x - 15, y + 17);
    context.moveTo(x + 8, y + 8); context.lineTo(x + 15, y + 17);
    context.moveTo(x - 18, y + 17); context.lineTo(x - 12, y + 17);
    context.moveTo(x + 12, y + 17); context.lineTo(x + 18, y + 17);
    context.stroke();
    context.fillStyle = "#ffe69a";
    context.fillRect(x - 15, y + 1, 3, 3);
    context.fillRect(x + 12, y + 1, 3, 3);
    if (state.carried > 0) {
      context.fillStyle = "#162b3b";
      context.fillRect(x - 5, y, 10, 7);
      context.fillStyle = "#9ce5d2";
      context.font = "bold 7px Trebuchet MS, sans-serif";
      context.textAlign = "center";
      context.fillText(String(state.carried), x, y + 6);
      context.strokeStyle = "rgba(141, 226, 239, .7)";
      context.beginPath();
      context.moveTo(x, y - 15);
      context.lineTo(x + 12, y - 20);
      context.stroke();
    }
  }

  function drawFlame(tipX, tipY, baseLeftX, baseLeftY, baseRightX, baseRightY) {
    context.fillStyle = "#ffb65c";
    context.strokeStyle = "#d9e3ed";
    context.beginPath();
    context.moveTo(baseLeftX, baseLeftY);
    context.lineTo(tipX, tipY);
    context.lineTo(baseRightX, baseRightY);
    context.closePath();
    context.fill();
  }

  function frame(timestamp) {
    const dt = state.lastFrame ? Math.min((timestamp - state.lastFrame) / 1000, 0.05) : 0;
    state.lastFrame = timestamp;
    update(dt);
    draw();
    window.requestAnimationFrame(frame);
  }

  window.addEventListener("keydown", event => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (key === " " || key.startsWith("Arrow")) event.preventDefault();
    if (event.repeat) return;
    if (key === "r") { resetRun(); return; }
    if (key === "m") { muted = !muted; return; }
    if (key === "h") { state.debug = !state.debug; return; }
    if (key === "p" && (state.gameStatus === "playing" || state.gameStatus === "paused")) {
      state.gameStatus = state.gameStatus === "paused" ? "playing" : "paused";
      keys.clear();
      return;
    }
    if ((key === "Enter" || key === " ") && state.gameStatus === "title") resetRun();
    else if (state.gameStatus === "playing") {
      if (!keys.has(key) && ["ArrowUp", "w", "ArrowLeft", "a", "ArrowRight", "d"].includes(key)) {
        playTone(82, 0.12, "sawtooth", 0.018);
      }
      keys.add(key);
    }
  });
  window.addEventListener("keyup", event => keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key));
  for (const button of controlButtons) {
    const key = button.dataset.control;
    button.addEventListener("pointerdown", event => {
      event.preventDefault();
      if (state.gameStatus !== "playing") return;
      button.setPointerCapture(event.pointerId);
      keys.add(key);
      playTone(82, 0.12, "sawtooth", 0.018);
    });
    const release = () => keys.delete(key);
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
  }
  canvas.addEventListener("pointerdown", () => {
    if (state.gameStatus === "title") resetRun();
  });
  window.addEventListener("blur", () => keys.clear());
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
  window.requestAnimationFrame(frame);
})();
