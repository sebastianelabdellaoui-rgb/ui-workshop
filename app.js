/* ============================================================
   Sleep Apnea — A Patient's Guide
   ============================================================ */
(function () {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* --------------------------------------------------------
     1. The signature: a live breathing-monitor trace.
        One cycle = steady breaths → an apnea pause → a gasp.
        Teal = breathing.  Amber = the pause where it stops.
     -------------------------------------------------------- */
  const canvas = document.getElementById("wave");
  if (canvas) {
    const ctx = canvas.getContext("2d");
    const status = document.getElementById("monitor-status");
    const statusLabel = status && status.querySelector(".monitor-label");

    // pattern durations, in seconds of "trace time"
    const BREATH = 12;          // ~3 calm breaths (period 4s)
    const APNEA = 10;           // breathing stops
    const GASP = 2;             // one big recovery breath
    const CYCLE = BREATH + APNEA + GASP;
    const PX_PER_SEC = 46;      // scroll speed → time compression across width

    let W = 0, H = 0, dpr = 1, baseline = 0, amp = 0;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, Math.round(rect.width));
      H = Math.max(1, Math.round(rect.height));
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      baseline = H * 0.5;
      amp = Math.min(H * 0.3, 60);
    }

    // amplitude of the trace at a given trace-time
    function waveAt(t) {
      const c = ((t % CYCLE) + CYCLE) % CYCLE;
      if (c < BREATH) return Math.sin((c / 4) * Math.PI * 2);           // calm breaths
      if (c < BREATH + APNEA) return Math.sin(c * 6) * 0.02;            // flat: the pause
      const g = (c - BREATH - APNEA) / GASP;                            // one big gasp
      return Math.sin(g * Math.PI) * 1.7;
    }
    // 0 breathing · 1 apnea · 2 gasp
    function phaseAt(t) {
      const c = ((t % CYCLE) + CYCLE) % CYCLE;
      if (c < BREATH) return 0;
      if (c < BREATH + APNEA) return 1;
      return 2;
    }
    function secondsIntoApnea(t) {
      const c = ((t % CYCLE) + CYCLE) % CYCLE;
      return Math.max(0, Math.floor(c - BREATH) + 1);
    }

    function drawGrid() {
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      ctx.strokeStyle = "rgba(148,160,192,0.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, baseline + 0.5);
      ctx.lineTo(W, baseline + 0.5);
      ctx.stroke();
      ctx.setLineDash([2, 6]);
      for (let x = 0; x <= W; x += 46) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, H);
        ctx.stroke();
      }
      ctx.restore();
    }

    // draw the trace for trace-time `now` at the leading (right) edge
    function drawTrace(now) {
      drawGrid();
      const step = 2;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      // draw column by column, breaking the path when the phase colour changes
      let started = false;
      let curPhase = -1;
      for (let x = 0; x <= W; x += step) {
        const t = now - (W - x) / PX_PER_SEC;
        const ph = phaseAt(t);
        const y = baseline - waveAt(t) * amp;

        if (ph !== curPhase) {
          if (started) ctx.stroke();
          ctx.beginPath();
          const apnea = ph === 1;
          ctx.strokeStyle = apnea ? "#ffb27a" : "#67e8d4";
          ctx.shadowColor = apnea ? "rgba(255,178,122,0.55)" : "rgba(103,232,212,0.55)";
          ctx.shadowBlur = 10;
          ctx.moveTo(x, y);
          curPhase = ph;
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      if (started) ctx.stroke();
      ctx.shadowBlur = 0;

      // the leading pulse dot
      const yNow = baseline - waveAt(now) * amp;
      const leadPhase = phaseAt(now);
      const col = leadPhase === 1 ? "#ffb27a" : "#67e8d4";
      ctx.beginPath();
      ctx.fillStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 14;
      ctx.arc(W - 2, yNow, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      updateStatus(leadPhase, now);
    }

    let lastPhase = -1;
    function updateStatus(phase, now) {
      if (!status || !statusLabel) return;
      if (phase === 1) {
        status.classList.add("is-apnea");
        statusLabel.textContent = "apnea — " + secondsIntoApnea(now) + "s";
        lastPhase = phase;
        return;
      }
      if (phase !== lastPhase) {
        status.classList.remove("is-apnea");
        statusLabel.textContent = phase === 2 ? "gasp" : "breathing";
        lastPhase = phase;
      }
    }

    let raf = null, startedAt = null;
    function frame(ts) {
      if (startedAt === null) startedAt = ts;
      const now = (ts - startedAt) / 1000;
      drawTrace(now);
      raf = requestAnimationFrame(frame);
    }
    function play() { if (raf === null && !reduceMotion) raf = requestAnimationFrame(frame); }
    function stop() { if (raf !== null) { cancelAnimationFrame(raf); raf = null; startedAt = null; } }

    resize();
    let resizeTimer = null;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        resize();
        if (reduceMotion) drawTrace(BREATH + APNEA * 0.55); // keep a static frame framed on the pause
      }, 150);
    });

    if (reduceMotion) {
      // static frame that clearly shows the pause + a gasp on screen
      drawTrace(BREATH + APNEA * 0.55);
      if (status && statusLabel) { status.classList.add("is-apnea"); statusLabel.textContent = "apnea"; }
    } else {
      document.addEventListener("visibilitychange", function () {
        if (document.hidden) stop(); else play();
      });
      play();
    }
  }

  /* --------------------------------------------------------
     2. Self-check tally — clearly non-diagnostic.
     -------------------------------------------------------- */
  const form = document.getElementById("checker");
  if (form) {
    const boxes = form.querySelectorAll('input[name="sign"]');
    const result = document.getElementById("checker-result");
    const countEl = document.getElementById("checker-count");
    const msgEl = document.getElementById("checker-message");

    function messageFor(n) {
      if (n === 0) return "Tick the boxes above to see what they might suggest.";
      if (n <= 2) return "A couple of common signs. If they bother you or a partner has noticed your breathing, it's still worth raising with your doctor.";
      if (n <= 4) return "Several signs that often travel together. Consider asking your doctor whether a sleep study makes sense for you.";
      return "Many of the signs commonly linked to sleep apnea. This is a good reason to book a conversation with your doctor about a sleep assessment.";
    }

    function update() {
      let n = 0;
      boxes.forEach(function (b) { if (b.checked) n++; });
      countEl.textContent = String(n);
      msgEl.textContent = messageFor(n);
      result.classList.toggle("is-elevated", n >= 3);
    }
    boxes.forEach(function (b) { b.addEventListener("change", update); });
    update();
  }

  /* --------------------------------------------------------
     3. Sticky-header shadow + gentle scroll reveals.
     -------------------------------------------------------- */
  const header = document.querySelector(".site-header");
  if (header) {
    const onScroll = function () { header.classList.toggle("is-stuck", window.scrollY > 8); };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  const revealables = document.querySelectorAll("[data-reveal]");
  if (revealables.length && !reduceMotion && "IntersectionObserver" in window) {
    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });
    revealables.forEach(function (el) { io.observe(el); });
  } else {
    revealables.forEach(function (el) { el.classList.add("in"); });
  }
})();
