(function () {
  "use strict";

  const FOCUS_DURATION = 25 * 60; // seconds
  const MAX_CURSOR_PARTICLES = 80;
  const STORAGE_KEY = "universe-study-state-v1";

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const courses = [
    { id: "math",    name: "Math",    color: "#75adff", vibe: "Cold blue precision and calm logic." },
    { id: "art",     name: "Art",     color: "#ff9f62", vibe: "Warm orange creativity and expressive energy." },
    { id: "cs",      name: "CS",      color: "#8d7fff", vibe: "Neon violet systems and clean architecture." },
    { id: "physics", name: "Physics", color: "#79ffd9", vibe: "Mint glow for waves, motion, and fields." }
  ];

  const state = {
    currentCourse: null,
    notes: {},
    focusSeconds: FOCUS_DURATION,
    miniSeconds: FOCUS_DURATION,
    focusInterval: null,
    miniInterval: null,
    focusPaused: false,
    focusMinutesDone: 0,
    embers: 0,
    stars: [],
    cursorParticles: [],
    planets: []
  };

  const $ = (id) => document.getElementById(id);

  /* ---------- persistence ---------- */

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      state.notes = saved.notes || {};
      state.focusMinutesDone = saved.focusMinutesDone || 0;
      state.embers = saved.embers || 0;
    } catch (err) {
      console.warn("Could not load saved state:", err);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        notes: state.notes,
        focusMinutesDone: state.focusMinutesDone,
        embers: state.embers
      }));
    } catch (err) {
      console.warn("Could not save state:", err);
    }
  }

  /* ---------- navigation ---------- */

  function setupNav() {
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => showScreen(btn.dataset.screen));
    });
  }

  function showScreen(screenId) {
    document.querySelectorAll(".screen").forEach((screen) => {
      const isActive = screen.id === screenId;
      screen.classList.toggle("active", isActive);
      if (isActive) {
        screen.removeAttribute("hidden");
      } else {
        screen.setAttribute("hidden", "");
      }
    });
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      const isActive = btn.dataset.screen === screenId;
      btn.classList.toggle("active", isActive);
      if (isActive) {
        btn.setAttribute("aria-current", "page");
      } else {
        btn.removeAttribute("aria-current");
      }
    });
  }

  /* ---------- orbit system ---------- */

  function buildOrbitSystem() {
    const orbitField = $("orbit-field");
    const sun = $("sun-core");
    orbitField.innerHTML = "";
    if (sun) orbitField.appendChild(sun);
    state.planets = [];

    courses.forEach((course, index) => {
      const ring = document.createElement("div");
      ring.className = "orbit-ring";
      orbitField.appendChild(ring);

      const planet = document.createElement("button");
      planet.type = "button";
      planet.className = "planet";
      planet.dataset.name = course.name;
      planet.style.background = `radial-gradient(circle at 35% 30%, #f6f8ff 0%, ${course.color} 50%, #1d2342 100%)`;
      planet.style.boxShadow = `0 0 16px ${course.color}, 0 0 36px ${course.color}`;
      planet.setAttribute("aria-label", `Enter ${course.name} course world`);
      planet.addEventListener("click", () => selectCourse(course.id));
      orbitField.appendChild(planet);

      state.planets.push({
        el: planet,
        ring,
        radiusFactor: 0.38 + index * 0.16,
        speed: 0.00007 + index * 0.0000018, // rad/ms
        angle: index * (Math.PI / 2.4)
      });
    });

    layoutOrbitSystem();
  }

  function layoutOrbitSystem() {
    const orbitField = $("orbit-field");
    const w = orbitField.clientWidth;
    const h = orbitField.clientHeight;
    const baseRadius = Math.min(w, h) / 2 - 40;

    state.planets.forEach((p) => {
      const r = baseRadius * p.radiusFactor;
      p.r = r;
      p.ring.style.width = `${r * 2}px`;
      p.ring.style.height = `${r * 2}px`;
    });
  }

  /* ---------- course selection ---------- */

  function selectCourse(courseId) {
    state.currentCourse = courses.find((c) => c.id === courseId) || courses[0];
    $("course-title").textContent = `${state.currentCourse.name} World`;
    $("course-vibe").textContent = state.currentCourse.vibe;
    document.documentElement.style.setProperty("--accent", state.currentCourse.color);
    renderCourseItems();
    showScreen("course-screen");
  }

  function renderCourseItems() {
    const list = $("course-items");
    list.innerHTML = "";
    if (!state.currentCourse) return;
    const items = state.notes[state.currentCourse.id] || [];
    if (!items.length) {
      const empty = document.createElement("li");
      empty.textContent = "No items yet. Add notes or links to this world.";
      list.appendChild(empty);
      return;
    }
    items.forEach((item, i) => {
      const li = document.createElement("li");
      const content = document.createElement("span");
      content.className = "item-text";
      if (item.link) {
        const anchor = document.createElement("a");
        anchor.href = item.link;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        anchor.textContent = item.text || item.link;
        content.appendChild(anchor);
      } else {
        content.textContent = item.text;
      }
      li.appendChild(content);

      const del = document.createElement("button");
      del.type = "button";
      del.className = "btn ghost";
      del.textContent = "Remove";
      del.setAttribute("aria-label", `Remove ${item.text || item.link}`);
      del.addEventListener("click", () => {
        state.notes[state.currentCourse.id].splice(i, 1);
        renderCourseItems();
        saveState();
      });
      li.appendChild(del);

      list.appendChild(li);
    });
  }

  function setupCourseInput() {
    const form = $("note-form");
    const noteInput = $("note-input");
    const linkInput = $("link-input");

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!state.currentCourse) selectCourse(courses[0].id);

      const note = noteInput.value.trim();
      let link = linkInput.value.trim();
      if (!note && !link) return;

      if (link && !/^https?:\/\//i.test(link)) {
        link = `https://${link}`;
      }

      if (!state.notes[state.currentCourse.id]) {
        state.notes[state.currentCourse.id] = [];
      }
      state.notes[state.currentCourse.id].unshift({ text: note || link, link });
      noteInput.value = "";
      linkInput.value = "";
      noteInput.focus();
      renderCourseItems();
      saveState();
    });
  }

  /* ---------- timers ---------- */

  function formatTime(totalSeconds) {
    const s = Math.max(0, totalSeconds);
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function setupMiniTimer() {
    const display = $("mini-timer-display");
    const btn = $("mini-start-btn");
    display.textContent = formatTime(state.miniSeconds);

    btn.addEventListener("click", () => {
      if (state.miniInterval) return;
      btn.disabled = true;
      btn.textContent = "Running…";
      state.miniInterval = setInterval(() => {
        state.miniSeconds -= 1;
        display.textContent = formatTime(state.miniSeconds);
        if (state.miniSeconds <= 0) {
          clearInterval(state.miniInterval);
          state.miniInterval = null;
          state.miniSeconds = FOCUS_DURATION;
          display.textContent = formatTime(state.miniSeconds);
          btn.disabled = false;
          btn.textContent = "Start 25 min";
        }
      }, 1000);
    });
  }

  function completeFocusSession() {
    state.focusMinutesDone += 25;
    state.embers += 1;
    $("total-focus").textContent = state.focusMinutesDone;
    $("ember-count").textContent = state.embers;
    saveState();
    popToast();
  }

  function popToast() {
    const toast = $("toast");
    toast.classList.add("visible");
    clearTimeout(popToast._t);
    popToast._t = setTimeout(() => toast.classList.remove("visible"), 2200);
  }

  function setupFocusMode() {
    const timerLabel = $("focus-timer");
    const flame = $("flame-orb");
    const startBtn = $("focus-start");
    const pauseBtn = $("focus-pause");
    const resetBtn = $("focus-reset");
    timerLabel.textContent = formatTime(state.focusSeconds);

    function tick() {
      state.focusSeconds -= 1;
      timerLabel.textContent = formatTime(state.focusSeconds);
      const progress = (FOCUS_DURATION - state.focusSeconds) / FOCUS_DURATION;
      const growth = 1 + progress * 0.25;
      flame.style.transform = `scale(${growth.toFixed(3)})`;
      if (state.focusSeconds <= 0) {
        stopFocus();
        state.focusSeconds = FOCUS_DURATION;
        timerLabel.textContent = formatTime(state.focusSeconds);
        flame.style.transform = "scale(1)";
        completeFocusSession();
      }
    }

    function startFocus() {
      if (state.focusInterval) return;
      if (!state.currentCourse) selectCourse(courses[0].id);
      $("focus-course-name").textContent = `Focusing on ${state.currentCourse.name}`;
      showScreen("focus-screen");
      state.focusInterval = setInterval(tick, 1000);
      state.focusPaused = false;
      startBtn.disabled = true;
      pauseBtn.disabled = false;
      pauseBtn.textContent = "Pause";
    }

    function pauseFocus() {
      if (!state.focusInterval) return;
      clearInterval(state.focusInterval);
      state.focusInterval = null;
      state.focusPaused = true;
      startBtn.disabled = false;
      startBtn.textContent = "Resume";
      pauseBtn.disabled = true;
    }

    function stopFocus() {
      if (state.focusInterval) clearInterval(state.focusInterval);
      state.focusInterval = null;
      state.focusPaused = false;
      startBtn.disabled = false;
      startBtn.textContent = "Start";
      pauseBtn.disabled = true;
      pauseBtn.textContent = "Pause";
    }

    function resetFocus() {
      stopFocus();
      state.focusSeconds = FOCUS_DURATION;
      timerLabel.textContent = formatTime(state.focusSeconds);
      flame.style.transform = "scale(1)";
    }

    startBtn.addEventListener("click", startFocus);
    pauseBtn.addEventListener("click", pauseFocus);
    resetBtn.addEventListener("click", resetFocus);
  }

  /* ---------- cursor glow ---------- */

  function setupCursorGlow() {
    if (reducedMotion) return;
    const glow = $("cursor-glow");
    window.addEventListener("pointermove", (event) => {
      glow.style.left = `${event.clientX}px`;
      glow.style.top = `${event.clientY}px`;
      if (state.cursorParticles.length < MAX_CURSOR_PARTICLES) {
        state.cursorParticles.push({
          x: event.clientX,
          y: event.clientY,
          life: 1,
          size: 2 + Math.random() * 3
        });
      }
    }, { passive: true });
  }

  /* ---------- starfield + orbit animation (single RAF loop) ---------- */

  function setupRenderLoop() {
    const canvas = $("universe-canvas");
    const ctx = canvas.getContext("2d");
    let dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));

    function resize() {
      dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const area = window.innerWidth * window.innerHeight;
      const target = Math.round(Math.min(180, Math.max(60, area / 12000)));
      state.stars = Array.from({ length: target }, () => ({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        radius: Math.random() * 1.8 + 0.35,
        drift: 0.04 + Math.random() * 0.18,
        pulse: Math.random() * Math.PI * 2
      }));

      layoutOrbitSystem();
    }
    resize();
    window.addEventListener("resize", resize);

    let last = performance.now();
    function draw(now) {
      const dt = Math.min(64, now - last);
      last = now;

      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      const gradient = ctx.createRadialGradient(
        w * 0.5, h * 0.45, 30,
        w * 0.5, h * 0.45, w * 0.75
      );
      gradient.addColorStop(0, "rgba(24, 32, 74, 0.35)");
      gradient.addColorStop(1, "rgba(5, 5, 14, 0.9)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < state.stars.length; i++) {
        const s = state.stars[i];
        if (!reducedMotion) {
          s.y += s.drift * (dt / 16);
          s.pulse += 0.03 * (dt / 16);
          if (s.y > h + 2) s.y = -2;
        }
        const alpha = 0.4 + Math.sin(s.pulse) * 0.35;
        ctx.fillStyle = `rgba(205, 224, 255, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reducedMotion && state.cursorParticles.length) {
        const next = [];
        for (let i = 0; i < state.cursorParticles.length; i++) {
          const p = state.cursorParticles[i];
          p.life -= 0.03 * (dt / 16);
          p.size *= 0.98;
          if (p.life > 0.02) {
            ctx.fillStyle = `rgba(126, 180, 255, ${Math.max(0, p.life).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
            next.push(p);
          }
        }
        state.cursorParticles = next;
      }

      if (state.planets.length) {
        const orbitField = $("orbit-field");
        const cx = orbitField.clientWidth / 2;
        const cy = orbitField.clientHeight / 2;
        for (let i = 0; i < state.planets.length; i++) {
          const p = state.planets[i];
          if (!reducedMotion) p.angle += p.speed * dt;
          const x = cx + Math.cos(p.angle) * (p.r || 0);
          const y = cy + Math.sin(p.angle) * (p.r || 0);
          p.el.style.left = `${x}px`;
          p.el.style.top = `${y}px`;
        }
      }

      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  /* ---------- stats ---------- */

  function initStats() {
    $("total-focus").textContent = state.focusMinutesDone;
    $("ember-count").textContent = state.embers;
  }

  /* ---------- boot ---------- */

  function init() {
    loadState();
    setupNav();
    buildOrbitSystem();
    setupCourseInput();
    setupMiniTimer();
    setupFocusMode();
    setupRenderLoop();
    setupCursorGlow();
    initStats();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
