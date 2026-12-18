import { createFlight, ease } from "./scene.js";
let closeCurrent;
export function playIntro() {
  const box = document.getElementById("fn-flight");
  if (!box) return;
  closeCurrent?.();
  const app = document.getElementById("root");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches) {
    box.hidden = true;
    return;
  }
  const trigger = document.activeElement;
  const wasInert = app.inert;
  const skip = box.querySelector(".fn-skip"),
    name = box.querySelector(".fn-name"),
    bar = box.querySelector(".fn-rail b");
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  let stage,
    raf,
    deadline,
    startTime,
    closed = false;
  const release = () => {
    if (closed) return;
    closed = true;
    closeCurrent = null;
    cancelAnimationFrame(raf);
    clearTimeout(deadline);
    skip.removeEventListener("click", release);
    removeEventListener("keydown", key, true);
    removeEventListener("resize", resize);
    removeEventListener("pointermove", move);
    removeEventListener("pagehide", release);
    canvas.removeEventListener("webglcontextlost", release);
    reduced.removeEventListener("change", release);
    document.removeEventListener("visibilitychange", visibility);
    box.hidden = true;
    app.inert = wasInert;
    canvas.remove();
    if (trigger && trigger !== document.body && trigger.isConnected)
      trigger.focus({ preventScroll: true });
    stage?.dispose();
  };
  function resize() {
    stage?.resize();
  }
  function move(e) {
    stage?.position(e);
  }
  function key(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      release();
    }
  }
  function visibility() {
    if (document.hidden) release();
  }
  closeCurrent = release;
  box.hidden = false;
  box.style.opacity = "1";
  box.classList.remove("no-gpu");
  box.prepend(canvas);
  app.inert = true;
  name.style.opacity = "0";
  bar.style.transform = "scaleX(0)";
  skip.addEventListener("click", release);
  addEventListener("keydown", key, true);
  addEventListener("pagehide", release);
  addEventListener("resize", resize);
  addEventListener("pointermove", move, { passive: true });
  canvas.addEventListener("webglcontextlost", release);
  document.addEventListener("visibilitychange", visibility);
  reduced.addEventListener("change", release);
  // A stalled render loop must never lock the editor.
  deadline = setTimeout(release, 4600);
  try {
    stage = createFlight(canvas);
  } catch {
    stage = null;
  }
  if (!stage) box.classList.add("no-gpu");
  const duration = stage ? 3.8 : 1.2;
  function tick(ms) {
    if (closed) return;
    startTime ??= ms;
    const t = Math.max(0, (ms - startTime) / 1000);
    if (t >= duration) {
      release();
      return;
    }
    const intro = ease(stage ? 0.48 : 0, stage ? 1.39 : 0.32, t);
    const out = ease(duration - (stage ? 0.6 : 0.27), duration, t);
    name.style.opacity = String(intro * (1 - out));
    name.style.transform = "translateY(" + ((1 - intro) * 14 - out * 6) + "px)";
    name.style.filter = "blur(" + (1 - intro) * 6 + "px)";
    const p = Math.min(1, t / (duration * 0.885));
    bar.style.transform =
      "scaleX(" + (p * 0.65 + ease(0.01, 0.9, p) * 0.35) + ")";
    box.style.opacity = String(
      1 - ease(duration - (stage ? 0.43 : 0.22), duration, t),
    );
    try {
      stage?.render(t);
    } catch {
      release();
      return;
    }
    raf = requestAnimationFrame(tick);
  }
  raf = requestAnimationFrame(tick);
}
