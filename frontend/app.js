/* Current — interactive front end.
   Reads the FastAPI endpoints under /api. No build step. */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const COLOR = {
    ground: "#0c1413",
    surface: "#132120",
    ink: "#efe8da",
    ink3: "#6d7a76",
    urgent: "#e2654a",
    flexible: "#2aa79c",
    hold: "#8a7ceb",
    fee: "#c48a34",
  };

  const S = { scenario: "medium", policy: "P1", seed: 0, day: 5, slot: 8 };
  const LABEL = { low: "Low", medium: "Medium", high: "High" };
  const ACTION_TEXT = {
    release: "Released at once",
    incomplete: "Left before full charge",
    unserved: "Never reached a stall",
  };

  /* ---------- helpers ---------- */
  async function api(path) {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`${res.status} ${path}`);
    return res.json();
  }
  const mins = (slot) => {
    const t = 480 + slot * 30;
    return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
  };
  const num = (v, d = 1) =>
    Number(v).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
  const signed = (v, d = 2) => (v > 0 ? "+" : v < 0 ? "−" : "") + num(Math.abs(v), d);
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : "");

  function countTo(el, to, fmt) {
    if (!el) return;
    if (reduce || !Number.isFinite(to)) {
      el.textContent = Number.isFinite(to) ? fmt(to) : "—";
      el.dataset.v = to;
      return;
    }
    const from = parseFloat(el.dataset.v) || 0;
    el.dataset.v = to;
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / 900);
      const e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function mix(hexA, hexB, t) {
    const a = hexA.match(/\w\w/g).map((h) => parseInt(h, 16));
    const b = hexB.slice(1).match(/\w\w/g).map((h) => parseInt(h, 16));
    const c = a.map((v, i) => Math.round(b[i] + (v - b[i]) * t));
    return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
  }

  function setChecked(group, attr, value) {
    $$(`button[${attr}]`, group).forEach((btn) => {
      const on = btn.getAttribute(attr) === value;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-checked", String(on));
    });
  }

  /* ---------- hero: standing water ---------- */
  const hero = { cv: null, ctx: null, W: 0, H: 0, lanes: [], frames: [], idx: 0, last: 0, started: false };

  function heroSize() {
    const r = hero.cv.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    hero.cv.width = Math.round(r.width * dpr);
    hero.cv.height = Math.round(r.height * dpr);
    hero.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hero.W = r.width;
    hero.H = r.height;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawDrop(ctx, cx, cy, r, type) {
    const base = type === "urgent" ? COLOR.urgent : COLOR.flexible;
    const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r);
    g.addColorStop(0, mix(base, "#ffffff", 0.55));
    g.addColorStop(1, base);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
  }

  function heroDraw(now) {
    const { ctx, W, H } = hero;
    if (!ctx || !W) return;
    ctx.clearRect(0, 0, W, H);

    const frame = hero.frames[hero.idx];
    const chargers = frame ? frame.chargers : hero.lanes.map(() => ({ state: "available", session: null }));

    // ease each lane toward its target fill
    chargers.forEach((c, i) => {
      const L = (hero.lanes[i] ||= { cur: 0, tgt: 0, type: null, hold: false });
      const s = c.session;
      L.type = s ? s.driverType : null;
      L.hold = c.state === "holding";
      L.tgt = s ? Math.min(1, s.deliveredKwh / s.requestedKwh) : 0;
      if (L.hold) L.tgt = 1;
      L.cur += (L.tgt - L.cur) * 0.08;
    });

    const x0 = W * 0.3;
    const x1 = W * 0.95;
    const w = x1 - x0;
    const top = H * 0.1;
    const bottom = H * 0.9;
    const n = Math.max(1, hero.lanes.length);
    const gap = (bottom - top) / n;
    const h = gap * 0.56;

    hero.lanes.forEach((L, i) => {
      const y = top + gap * i + (gap - h) / 2;
      const r = h / 2;
      const busy = L.type || L.hold;

      // track
      ctx.save();
      roundRect(ctx, x0, y, w, h, r);
      ctx.fillStyle = COLOR.surface;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = busy ? "rgba(239,232,218,0.12)" : "rgba(239,232,218,0.26)";
      if (!busy) ctx.setLineDash([4, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // liquid body, clipped to the track
      const fw = w * L.cur;
      if (fw > 1) {
        const col = L.hold ? COLOR.hold : L.type === "urgent" ? COLOR.urgent : COLOR.flexible;
        ctx.save();
        roundRect(ctx, x0, y, w, h, r);
        ctx.clip();
        const grad = ctx.createLinearGradient(x0, 0, x0 + fw, 0);
        grad.addColorStop(0, mix(col, COLOR.ground, 0.55));
        grad.addColorStop(1, col);
        ctx.beginPath();
        ctx.moveTo(x0, y + h);
        const amp = h * 0.07;
        const phase = now / 650 + i * 0.9;
        for (let x = 0; x <= fw; x += 4) {
          ctx.lineTo(x0 + x, y + h * 0.2 + Math.sin(x / 26 + phase) * amp);
        }
        ctx.lineTo(x0 + fw, y + h);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();
      }

      // holding: violet breathing overlay
      if (L.hold) {
        ctx.save();
        roundRect(ctx, x0, y, w, h, r);
        ctx.clip();
        ctx.fillStyle = `rgba(138,124,235,${0.16 + 0.1 * Math.sin(now / 420)})`;
        ctx.fillRect(x0, y, w, h);
        ctx.restore();
      }
    });

    // queue: droplets gathering on the left
    const queue = frame ? frame.queue : [];
    const cells = Math.min(queue.length, 12);
    const dr = Math.min(W * 0.022, 11);
    for (let k = 0; k < cells; k++) {
      const col = k % 3;
      const row = Math.floor(k / 3);
      const cx = W * 0.09 + col * W * 0.075;
      const cy = H * 0.28 + row * H * 0.1 + Math.sin(now / 600 + k) * 2;
      drawDrop(ctx, cx, cy, dr, queue[k].driverType);
    }
    ctx.fillStyle = COLOR.ink3;
    ctx.font = "13px IBM Plex Sans, system-ui, sans-serif";
    ctx.fillText(`${queue.length} waiting`, W * 0.07, H * 0.93);
  }

  function heroLoop(now) {
    if (!reduce && hero.frames.length && now - hero.last > 1500) {
      hero.last = now;
      hero.idx = (hero.idx + 1) % hero.frames.length;
      $("#heroTime").textContent = mins(hero.idx);
    }
    heroDraw(now);
    requestAnimationFrame(heroLoop);
  }

  async function setupHero() {
    hero.cv = $("#heroCanvas");
    hero.ctx = hero.cv.getContext("2d");
    heroSize();
    window.addEventListener("resize", heroSize);
    try {
      const slots = Array.from({ length: 17 }, (_, s) => s);
      hero.frames = await Promise.all(
        slots.map((slot) => api(`/api/operations?scenario=medium&policy=P1&seed=0&day=5&slot=${slot}`))
      );
      hero.idx = 8; // open mid-day, when most stalls are busy
      $("#heroTime").textContent = mins(hero.idx);
    } catch (err) {
      hero.frames = [];
    }
    if (!hero.started) {
      hero.started = true;
      requestAnimationFrame(heroLoop);
    }
  }

  async function loadHeroStats() {
    try {
      const d = await api("/api/overview?scenario=medium&policy=P1&seed=0");
      const med = d.scenarioOutlook.find((r) => r.scenario === "medium");
      countTo($('[data-count="completion"]'), d.metrics.completionRate * 100, (v) => `${num(v, 1)}%`);
      countTo($('[data-count="waitSaved"]'), med.waitSlotsSaved, (v) => `${num(v, 2)} slots`);
      countTo($('[data-count="idleSaved"]'), med.idleSlotsSaved, (v) => `${num(Math.round(v), 0)}`);
    } catch (err) {
      /* stats stay as placeholders */
    }
  }

  /* ---------- decision lab ---------- */
  const lab = { type: "flexible", fee: 2 };
  // Typical driver idle benefit per slot (starter_data/drivers_private.csv: flexible 2, urgent 1).
  const IDLE_BENEFIT = { flexible: 2, urgent: 1 };

  function renderLab() {
    const h = IDLE_BENEFIT[lab.type];
    const F = lab.fee;
    const maxAbs = 6;
    const rows = [0, 1, 2]
      .map((O) => ({ O, p: (h - F) * O }))
      .map(({ O, p }) => {
        const w = (Math.min(Math.abs(p), maxAbs) / maxAbs) * 50;
        const pos = p > 0;
        const neg = p < 0;
        const style = pos
          ? `left:50%;width:${w}%`
          : neg
          ? `left:${50 - w}%;width:${w}%`
          : "left:50%;width:0";
        const cls = pos ? "pos" : neg ? "neg" : "zero";
        const label = O === 0 ? "Release" : `Hold ${O}`;
        return `<div class="pay-row">
          <span class="pay-label">${label}</span>
          <div class="pay-track"><span class="pay-zero"></span><span class="pay-fill ${cls}" style="${style}"></span></div>
          <span class="pay-value">${signed(p, 1)}</span>
        </div>`;
      })
      .join("");
    $("#payoff").innerHTML = rows;

    let verdict;
    if (h - F > 0) verdict = `Holds the stall for 2 slots. Each slot nets ${num(h - F)} points.`;
    else if (h - F === 0) verdict = "Indifferent, so releases the stall. Ties go to release.";
    else verdict = `Releases the stall. Each held slot costs ${num(F - h)} points more than it earns.`;
    $("#verdict").textContent = verdict;
    $("#feeOut").textContent = num(F, 1);
  }

  /* ---------- scenario dashboard ---------- */
  const gauge = { level: 186, tgt: 186, el: null };

  function gaugePath(level, phase) {
    let d = "M0 200";
    for (let x = 0; x <= 200; x += 4) {
      const y = level + 3.2 * Math.sin((x / 200) * Math.PI * 4 + phase);
      d += ` L${x} ${y.toFixed(2)}`;
    }
    return `${d} L200 200 Z`;
  }

  function gaugeLoop(now) {
    gauge.level += (gauge.tgt - gauge.level) * 0.06;
    if (gauge.el) gauge.el.setAttribute("d", gaugePath(gauge.level, reduce ? 0 : now / 520));
    requestAnimationFrame(gaugeLoop);
  }

  function renderOverview(d) {
    const m = d.metrics;
    gauge.tgt = 186 - m.completionRate * 172;
    countTo($("#gaugeValue"), m.completionRate * 100, (v) => `${num(v, 1)}%`);
    countTo($("#kWait"), m.avgWaitSlots, (v) => num(v, 2));
    countTo($("#kIdle"), m.totalIdleSlots, (v) => num(Math.round(v), 0));
    countTo($("#kEnergy"), m.totalEnergyKwh, (v) => num(Math.round(v), 0));
    countTo($("#kUrgent"), m.urgentAvgUtility, (v) => num(v, 1));
    countTo($("#kFlex"), m.flexibleAvgUtility, (v) => num(v, 1));
    countTo($("#kFees"), m.totalPenaltyPoints, (v) => num(Math.round(v), 0));
    renderDeltas(d.scenarioOutlook);
  }

  const DELTA_ROWS = [
    { key: "waitSlotsSaved", label: "Waits saved, slots", mul: 1, fmt: (v) => signed(v, 2) },
    { key: "completionGain", label: "Completion gain, points", mul: 100, fmt: (v) => `${signed(v, 1)} pts` },
    { key: "idleSlotsSaved", label: "Idle slots saved", mul: 1, fmt: (v) => signed(v, 0) },
    { key: "urgentUtilityChange", label: "Urgent utility change", mul: 1, fmt: (v) => signed(v, 2) },
    { key: "flexibleUtilityChange", label: "Flexible utility change", mul: 1, fmt: (v) => signed(v, 2) },
  ];

  function renderDeltas(outlook) {
    const order = ["low", "medium", "high"];
    const html = DELTA_ROWS.map((row) => {
      const vals = order.map((sc) => {
        const r = outlook.find((o) => o.scenario === sc);
        return r ? r[row.key] * row.mul : 0;
      });
      const max = Math.max(0.0001, ...vals.map((v) => Math.abs(v)));
      const cells = order
        .map((sc, i) => {
          const v = vals[i];
          const w = (Math.abs(v) / max) * 50;
          const style = v >= 0 ? `left:50%;width:${w}%` : `left:${50 - w}%;width:${w}%`;
          const cls = v >= 0 ? "pos" : "neg";
          return `<div class="delta-cell">
            <small>${LABEL[sc]} demand</small>
            <div class="delta-axis"><span class="delta-bar ${cls}" style="${style}"></span></div>
            <span class="delta-val">${row.fmt(v)}</span>
          </div>`;
        })
        .join("");
      return `<div class="delta-row"><span class="delta-name">${row.label}</span><div class="delta-bars">${cells}</div></div>`;
    }).join("");
    $("#deltaChart").innerHTML = html;
  }

  async function loadOverview() {
    try {
      const d = await api(`/api/overview?scenario=${S.scenario}&policy=${S.policy}&seed=${S.seed}`);
      renderOverview(d);
    } catch (err) {
      $("#gaugeValue").textContent = "No data";
    }
  }

  /* ---------- station ---------- */
  const WAVE_PATH = (() => {
    let d = "M0 64 L0 32";
    for (let x = 0; x <= 800; x += 10) d += ` L${x} ${(32 + 6 * Math.sin((x / 100) * Math.PI * 2)).toFixed(2)}`;
    return `${d} L800 64 Z`;
  })();

  function buildLanes(ids) {
    const root = $("#lanes");
    root.innerHTML = ids
      .map(
        (id) => `<div class="lane" data-id="${id}">
          <span class="lane-id">${id}</span>
          <div class="lane-track">
            <div class="lane-fill">
              <svg class="lane-wave" viewBox="0 0 800 64" preserveAspectRatio="none" aria-hidden="true">
                <path d="${WAVE_PATH}" fill="#ffffff" fill-opacity=".16"/>
              </svg>
            </div>
            <div class="lane-hold"></div>
            <div class="lane-text is-empty">Free</div>
          </div>
          <div class="lane-meta"></div>
        </div>`
      )
      .join("");
  }

  function renderStation(d) {
    if ($("#lanes").children.length !== d.chargers.length) {
      buildLanes(d.chargers.map((c) => c.id));
    }
    d.chargers.forEach((c, i) => {
      const lane = $("#lanes").children[i];
      const s = c.session;
      const fill = $(".lane-fill", lane);
      const text = $(".lane-text", lane);
      const meta = $(".lane-meta", lane);
      lane.classList.toggle("is-busy", c.state !== "available");
      lane.classList.toggle("is-hold", c.state === "holding");
      fill.className = `lane-fill ${s ? s.driverType : ""}`;
      fill.style.width = s ? `${Math.min(100, (s.deliveredKwh / s.requestedKwh) * 100)}%` : "0%";

      if (!s) {
        text.textContent = "Free";
        text.classList.add("is-empty");
        meta.innerHTML = "";
      } else {
        text.classList.remove("is-empty");
        const verb = c.state === "holding" ? "Holding the stall" : "Charging";
        text.textContent = `${cap(s.driverType)} driver · ${verb.toLowerCase()}`;
        meta.innerHTML = `<b>${num(s.deliveredKwh, 1)} of ${num(s.requestedKwh, 1)} kWh</b>finish ${s.finishTime || "—"}`;
      }
    });

    const queue = d.queue;
    $("#queueCount").textContent = queue.length;
    $("#queue").innerHTML = queue
      .slice(0, 40)
      .map(
        (q, i) =>
          `<li class="drop ${q.driverType}" style="animation-delay:${i * 35}ms" title="${q.requestId}, waiting ${q.waitSlots} slots"></li>`
      )
      .join("");
    const sm = d.summary;
    $("#stationSum").textContent = `${sm.charging} charging · ${sm.holding} holding · ${sm.available} free · ${Math.round(
      sm.utilization * 100
    )}% of stalls in use.`;
  }

  let opsToken = 0;
  async function loadOps() {
    const token = ++opsToken;
    try {
      const d = await api(
        `/api/operations?scenario=${S.scenario}&policy=${S.policy}&seed=${S.seed}&day=${S.day}&slot=${S.slot}`
      );
      if (token !== opsToken) return;
      renderStation(d);
    } catch (err) {
      $("#stationSum").textContent = "Station data is not available for this selection.";
    }
  }

  let playTimer = null;
  function togglePlay() {
    const btn = $("#playBtn");
    if (playTimer) {
      clearInterval(playTimer);
      playTimer = null;
      btn.textContent = "Play";
      btn.setAttribute("aria-pressed", "false");
      return;
    }
    btn.textContent = "Pause";
    btn.setAttribute("aria-pressed", "true");
    playTimer = setInterval(() => {
      S.slot = (S.slot + 1) % 17;
      $("#slotRange").value = S.slot;
      loadOps();
    }, 1100);
  }

  /* ---------- sessions strip ---------- */
  let sessionRows = [];
  let sessionToken = 0;

  function outcomeClass(r) {
    if (r.outcome === "completed") return r.action.startsWith("hold") ? "hold" : "release";
    return r.outcome === "unserved" ? "unserved" : "incomplete";
  }

  function renderStrip() {
    const svg = $("#strip");
    const W = svg.clientWidth || 900;
    const H = 340;
    const pad = { l: 48, r: 16, t: 16, b: 36 };
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const maxWait = Math.max(4, ...sessionRows.map((r) => r.waiting_slots));
    const x = (s) => pad.l + (s / 16) * (W - pad.l - pad.r);
    const y = (w) => H - pad.b - (w / maxWait) * (H - pad.t - pad.b);
    const step = maxWait > 8 ? 4 : maxWait > 4 ? 2 : 1;

    let out = "";
    for (let w = 0; w <= maxWait; w += step) {
      out += `<line class="axis" x1="${pad.l}" x2="${W - pad.r}" y1="${y(w)}" y2="${y(w)}"/>`;
      out += `<text x="${pad.l - 10}" y="${y(w) + 4}" text-anchor="end">${w}</text>`;
    }
    for (let s = 0; s <= 16; s += 4) {
      out += `<text x="${x(s)}" y="${H - 10}" text-anchor="middle">${mins(s)}</text>`;
    }
    out += `<text x="${pad.l}" y="${pad.t - 2}" >waited, slots</text>`;

    sessionRows.forEach((r, i) => {
      const jitter = ((i * 37) % 7 - 3) * 2.2;
      const sel = i === sessionRows.selected ? " is-sel" : "";
      out += `<circle class="pt ${outcomeClass(r)}${sel}" data-i="${i}" cx="${(x(r.arrival_slot) + jitter).toFixed(1)}" cy="${y(
        r.waiting_slots
      ).toFixed(1)}" r="6">
        <title>${r.driver_id} · ${r.driver_type} · ${r.action.replace("_", " ")} · waited ${r.waiting_slots} slots</title>
      </circle>`;
    });
    svg.innerHTML = out;
  }

  function actionText(r) {
    if (r.outcome !== "completed") return ACTION_TEXT[r.outcome] || "—";
    if (r.action === "release") return ACTION_TEXT.release;
    const n = r.idle_slots;
    return `Held ${n} slot${n === 1 ? "" : "s"}`;
  }

  function selectSession(i) {
    sessionRows.selected = i;
    renderStrip();
    const r = sessionRows[i];
    const dt = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
    $("#sessionDetail").innerHTML = `<div class="detail-card">
      <div class="who"><strong>${r.driver_id}</strong><span>${cap(r.driver_type)} · ${r.driver_strategy.replace("_", " ")} strategy</span></div>
      <dl>${dt("Arrived", mins(r.arrival_slot))}</dl>
      <dl>${dt("Charging from", r.start_slot == null ? "Never" : mins(r.start_slot))}</dl>
      <dl>${dt("Stall freed", r.release_slot == null ? "—" : mins(r.release_slot))}</dl>
      <dl>${dt("Decision", actionText(r))}</dl>
      <dl>${dt("Utility", num(r.utility, 1))}</dl>
    </div>`;
    $$(".pt", $("#strip")).forEach((c) => c.classList.toggle("is-sel", Number(c.dataset.i) === i));
  }

  async function loadSessions() {
    const token = ++sessionToken;
    try {
      const d = await api(
        `/api/sessions?scenario=${S.scenario}&policy=${S.policy}&seed=${S.seed}&day=${S.day}&page_size=100`
      );
      if (token !== sessionToken) return;
      sessionRows = d.items;
      sessionRows.selected = -1;
      renderStrip();
      $("#sessionDetail").innerHTML = `<p class="detail-empty">Select a dot to see the decision behind it.</p>`;
    } catch (err) {
      $("#sessionDetail").innerHTML = `<p class="detail-empty">Session data is not available for this selection.</p>`;
    }
  }

  /* ---------- wiring ---------- */
  function bind() {
    // decision lab
    $$("#decide button[data-type]").forEach((btn) =>
      btn.addEventListener("click", () => {
        lab.type = btn.dataset.type;
        setChecked($("#decide"), "data-type", lab.type);
        renderLab();
      })
    );
    $("#feeRange").addEventListener("input", (e) => {
      lab.fee = parseFloat(e.target.value);
      renderLab();
    });

    // scenario selectors
    const scen = $("#scenarios");
    $$("button[data-scenario]", scen).forEach((btn) =>
      btn.addEventListener("click", () => {
        S.scenario = btn.dataset.scenario;
        setChecked(scen, "data-scenario", S.scenario);
        refreshAll();
      })
    );
    $$("button[data-policy]", scen).forEach((btn) =>
      btn.addEventListener("click", () => {
        S.policy = btn.dataset.policy;
        setChecked(scen, "data-policy", S.policy);
        refreshAll();
      })
    );

    // station transport
    $("#playBtn").addEventListener("click", togglePlay);
    $("#slotRange").addEventListener("input", (e) => {
      S.slot = parseInt(e.target.value, 10);
      loadOps();
    });
    let dayTimer;
    $("#dayRange").addEventListener("input", (e) => {
      S.day = parseInt(e.target.value, 10);
      $("#dayOut").textContent = S.day;
      clearTimeout(dayTimer);
      dayTimer = setTimeout(() => {
        loadOps();
        loadSessions();
      }, 160);
    });

    // strip: click a dot
    $("#strip").addEventListener("click", (e) => {
      const dot = e.target.closest(".pt");
      if (dot) selectSession(Number(dot.dataset.i));
    });
    let resizeTimer;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => sessionRows.length && renderStrip(), 120);
    });
  }

  function refreshAll() {
    loadOverview();
    loadOps();
    loadSessions();
  }

  function init() {
    gauge.el = $("#gaugeWave");
    requestAnimationFrame(gaugeLoop);
    bind();
    renderLab();
    setupHero();
    loadHeroStats();
    loadOverview();
    loadOps();
    loadSessions();
  }

  init();
})();
