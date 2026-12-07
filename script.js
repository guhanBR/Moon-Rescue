
(() => {
  "use strict";

  const WIDTH = 960;
  const HEIGHT = 540;
  const canvas = document.querySelector("#game");
  const context = canvas.getContext("2d");
  const state = {
    gameStatus: "title",
    elapsed: 0,
    lastFrame: 0
  };

  function resizeCanvas() {
    const ratio = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.round(WIDTH * ratio);
    canvas.height = Math.round(HEIGHT * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function update(dt) {
    state.elapsed += dt;
  }

  function draw() {
    const sky = context.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, "#0b1425");
    sky.addColorStop(1, "#171c2b");
    context.fillStyle = sky;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.fillStyle = "#dce8f8";
    context.font = "700 36px Trebuchet MS, sans-serif";
    context.textAlign = "center";
    context.fillText("MOON RESCUE", WIDTH / 2, HEIGHT / 2 - 12);
    context.fillStyle = "#91a4c0";
    context.font = "16px Trebuchet MS, sans-serif";
    context.fillText("Preparing your lunar mission…", WIDTH / 2, HEIGHT / 2 + 22);
  }

  function frame(timestamp) {
    const dt = state.lastFrame ? Math.min((timestamp - state.lastFrame) / 1000, 0.05) : 0;
    state.lastFrame = timestamp;
    update(dt);
    draw();
    window.requestAnimationFrame(frame);
  }

  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
  window.requestAnimationFrame(frame);
})();
