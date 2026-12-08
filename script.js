// Lab handout default process table: [arrival, burst, priority]
const DEFAULTS = [
  [0, 6, 2],
  [3, 2, 1],
  [5, 1, 3],
  [9, 7, 2],
  [10, 5, 2],
  [12, 3, 1],
  [14, 4, 1],
  [16, 5, 3],
  [17, 7, 2],
  [19, 2, 1],
];

const STORAGE_KEY = "chronocore_state_v2";
const THEME_KEY = "chronocore_theme";
const ALGS = {
  fcfs: {
    name: "FCFS",
    short: "FCFS",
    title: "First-Come, First-Served",
    href: "first-come-first-serve.html",
    desc: "Processes run in the order they arrive, each to completion. Ties go to the lower process number.",
  },
  sjf: {
    name: "SJF (non-preemptive)",
    short: "SJF",
    title: "Shortest Job First",
    href: "shortest-job-first.html",
    desc: "When the CPU is free, the shortest burst that has arrived runs to completion. Ties go to the earlier arrival.",
  },
  prio: {
    name: "Priority (preemptive)",
    short: "Priority",
    title: "Preemptive Priority",
    href: "preemptive-priority.html",
    desc: "The highest priority number runs. A newly arrived process with a strictly higher number takes the CPU at once; equal priorities go by arrival.",
  },
  rr: {
    name: "Round Robin",
    short: "RR",
    title: "Round Robin",
    href: "round-robin.html",
    desc: "Each process runs for at most one quantum, then rejoins the back of the queue. A process that arrives as a quantum ends joins the queue ahead of the one being preempted.",
  },
};

function defaultState() {
  return {
    procs: DEFAULTS.map((d, i) => ({ pid: i + 1, at: d[0], bt: d[1], pr: d[2] })),
    quantum: 4,
  };
}

// Saved state is used only if every value could have come from a valid edit.
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed.procs)
        ? parsed.procs.map((p) => ({
            pid: Number(p.pid),
            at: Number(p.at),
            bt: Number(p.bt),
            pr: Number(p.pr),
          }))
        : [];
      const seen = new Set();
      const ok =
        list.length > 0 &&
        list.every((p) => {
          const good =
            Number.isInteger(p.pid) &&
            p.pid > 0 &&
            !seen.has(p.pid) &&
            Number.isInteger(p.at) &&
            p.at >= 0 &&
            Number.isInteger(p.bt) &&
            p.bt >= 1 &&
            Number.isInteger(p.pr);
          seen.add(p.pid);
          return good;
        });
      const q = Number(parsed.quantum);
      if (ok && Number.isInteger(q) && q >= 1) return { procs: list, quantum: q };
    }
  } catch (e) {}
  return defaultState();
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ procs, quantum }));
  } catch (e) {}
}

let state = loadState();
let procs = state.procs;
let quantum = state.quantum;
let valid = true;
let lastResult = null;
const page = document.body.dataset.page || "home";
const $ = (s) => document.querySelector(s);
// Process colours come from a fixed 10-colour palette defined per theme in style.css.
const col = (pid) => `var(--p${((pid - 1) % 10) + 1})`;

try {
  const savedTheme = localStorage.getItem(THEME_KEY);
  if (savedTheme) document.documentElement.dataset.theme = savedTheme;
} catch (e) {}

function sim(alg) {
  const P = procs.map((p) => ({ ...p, rem: p.bt }));
  let t = 0,
    segs = [],
    left = P.length;
  const push = (pid, s, e) => {
    const l = segs[segs.length - 1];
    if (l && l.pid === pid && l.end === s && alg !== "rr") l.end = e;
    else segs.push({ pid, start: s, end: e });
  };
  if (alg === "fcfs" || alg === "sjf") {
    const done = new Set();
    while (done.size < P.length) {
      let av = P.filter((p) => !done.has(p.pid) && p.at <= t);
      if (!av.length) {
        const n = Math.min(
          ...P.filter((p) => !done.has(p.pid)).map((p) => p.at),
        );
        push(null, t, n);
        t = n;
        continue;
      }
      av.sort(
        alg === "fcfs"
          ? (a, b) => a.at - b.at || a.pid - b.pid
          : (a, b) => a.bt - b.bt || a.at - b.at || a.pid - b.pid,
      );
      const p = av[0];
      push(p.pid, t, t + p.bt);
      t += p.bt;
      done.add(p.pid);
    }
  } else if (alg === "prio") {
    while (left) {
      const av = P.filter((p) => p.rem > 0 && p.at <= t).sort(
        (a, b) => b.pr - a.pr || a.at - b.at || a.pid - b.pid,
      );
      if (!av.length) {
        const n = Math.min(...P.filter((p) => p.rem > 0).map((p) => p.at));
        push(null, t, n);
        t = n;
        continue;
      }
      const p = av[0];
      push(p.pid, t, t + 1);
      t++;
      if (--p.rem === 0) left--;
    }
  } else {
    const order = [...P].sort((a, b) => a.at - b.at || a.pid - b.pid),
      q = [];
    let i = 0;
    const enq = () => {
      while (i < order.length && order[i].at <= t) q.push(order[i++]);
    };
    while (left) {
      enq();
      if (!q.length) {
        push(null, t, order[i].at);
        t = order[i].at;
        continue;
      }
      const p = q.shift(),
        run = Math.min(quantum, p.rem);
      push(p.pid, t, t + run);
      t += run;
      p.rem -= run;
      enq();
      if (p.rem > 0) q.push(p);
      else left--;
    }
  }
  const rows = procs.map((p) => {
    let ct = 0;
    segs.forEach((s) => {
      if (s.pid === p.pid) ct = Math.max(ct, s.end);
    });
    const tat = ct - p.at;
    return { ...p, ct, tat, wt: tat - p.bt };
  });
  const n = rows.length;
  return {
    segs,
    rows,
    end: t,
    avgTat: rows.reduce((a, r) => a + r.tat, 0) / n,
    avgWt: rows.reduce((a, r) => a + r.wt, 0) / n,
  };
}

/* ---------- Rendering ---------- */

const pidTag = (pid) =>
  `<span class="pid" style="--c:${col(pid)}">P${pid}</span>`;
const fmt = (n) => n.toFixed(2);
const same = (a, b) => Math.abs(a - b) < 1e-9;
const RANK = ["the lowest", "the 2nd lowest", "the 3rd lowest", "the highest"];
const FIELD = { at: "arrival", bt: "burst", pr: "priority" };
let firstBad = null;
let firstBadLabel = "";

// Context switches: each time the CPU moves from one process to a different one.
// The first process to start is not counted; idle gaps are skipped over.
function switches(segs) {
  let n = 0,
    last = null;
  segs.forEach((s) => {
    if (!s.pid) return;
    if (last !== null && s.pid !== last) n++;
    last = s.pid;
  });
  return n;
}

function renderEditor() {
  const pbody = $("#pbody");
  if (!pbody) return;
  pbody.innerHTML = procs
    .map((p, i) => {
      const field = (k, min) =>
        `<td><input type="number" inputmode="numeric" step="1"${min !== null ? ` min="${min}"` : ""} id="in-${p.pid}-${k}" value="${Number.isNaN(p[k]) ? "" : p[k]}" data-i="${i}" data-k="${k}" aria-label="${FIELD[k][0].toUpperCase() + FIELD[k].slice(1)} of P${p.pid}"></td>`;
      return `<tr data-pid="${p.pid}">
   <th scope="row">${pidTag(p.pid)}</th>
   ${field("at", 0)}${field("bt", 1)}${field("pr", null)}
   <td class="act"><button type="button" class="btn-text" data-del="${i}" aria-label="Remove P${p.pid}"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.5" fill="none"/></svg><span class="rm-label">Remove</span></button></td></tr>`;
    })
    .join("");
  const qInp = $("#q");
  if (qInp) qInp.value = quantum;
  const count = $("#pcount");
  if (count) count.textContent = `${procs.length} process${procs.length === 1 ? "" : "es"}`;
}

function validate() {
  const errs = [];
  firstBad = null;
  firstBadLabel = "";
  document.querySelectorAll("#pbody input").forEach((inp) => {
    const k = inp.dataset.k,
      v = inp.value,
      n = Number(v);
    const ok =
      v !== "" &&
      Number.isInteger(n) &&
      (k === "at" ? n >= 0 : k === "bt" ? n >= 1 : true);
    inp.classList.toggle("bad", !ok);
    inp.setAttribute("aria-invalid", String(!ok));
    if (ok) inp.removeAttribute("aria-describedby");
    else {
      inp.setAttribute("aria-describedby", "err");
      const pid = procs[inp.dataset.i].pid;
      if (!firstBad) {
        firstBad = inp.id;
        firstBadLabel = `P${pid} ${FIELD[k]}`;
      }
      errs.push(
        `P${pid} ${FIELD[k]} must be a whole number${k === "at" ? ", 0 or more" : k === "bt" ? ", 1 or more" : ""}.`,
      );
    }
  });
  const qInp = $("#q");
  if (qInp) {
    const qv = qInp.value,
      qn = Number(qv);
    const qok = qv !== "" && Number.isInteger(qn) && qn >= 1;
    qInp.classList.toggle("bad", !qok);
    qInp.setAttribute("aria-invalid", String(!qok));
    if (!qok) {
      if (!firstBad) {
        firstBad = "q";
        firstBadLabel = "the quantum";
      }
      errs.push("The time quantum must be a whole number, 1 or more.");
    } else quantum = qn;
  }
  let msg = errs.length ? errs[0] + (errs.length > 1 ? ` (${errs.length - 1} more to fix)` : "") : "";
  if (!procs.length && !msg) msg = "Add at least one process.";
  const errEl = $("#err");
  if (errEl) errEl.textContent = msg;
  valid = !msg;
  if (valid) saveState();
  const rp = $("#replay");
  if (rp) rp.disabled = !valid;
}

// Pick the smallest "nice" step that is at least minPx wide on screen.
function niceStep(pxPerMs, minPx) {
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000];
  return steps.find((s) => s * pxPerMs >= minPx) || steps[steps.length - 1];
}

// Every boundary time is shown. A label that would collide moves down to the
// first row where it fits, so crowded stretches stack instead of disappearing.
function stackLabels(times, pxPerMs, gap) {
  const lastInRow = [];
  return times.map((t) => {
    let row = 0;
    while (lastInRow[row] !== undefined && (t - lastInRow[row]) * pxPerMs < gap) row++;
    lastInRow[row] = t;
    return { t, row };
  });
}

// One CPU block. A slice that continues the same process (Round Robin requeues
// with nobody waiting) is drawn joined to the previous one, without a repeat label.
function block(s, prev, pct, prefix) {
  const cont = prev && s.pid && prev.pid === s.pid && prev.end === s.start;
  const name = s.pid ? "P" + s.pid : "idle";
  return `<div class="tt-blk${s.pid ? "" : " idle"}${cont ? " cont" : ""}"${s.pid ? ` data-pid="${s.pid}"` : ""} style="left:${pct(s.start)};width:${pct(s.end - s.start)};${s.pid ? `--c:${col(s.pid)}` : ""}" title="${prefix}${name}: ${s.start} to ${s.end} ms">${cont ? "" : name}</div>`;
}

function markScroller(wrapSel) {
  const w = $(wrapSel);
  if (!w) return;
  if (w.scrollWidth > w.clientWidth + 1) w.setAttribute("tabindex", "0");
  else w.removeAttribute("tabindex");
}

function renderChart(r) {
  const fig = $("#chart");
  if (!fig) return;
  const pct = (t) => `${(t / r.end) * 100}%`;
  fig.innerHTML = `<div class="tt-labels" aria-hidden="true">
      <div class="tt-row tt-axis-row">ms</div>
      <div class="tt-row tt-cpu-row">CPU</div>
      <div class="tt-row tt-bound-row"></div>
      ${r.rows.map((x) => `<div class="tt-row tt-lane-row" data-pid="${x.pid}">${pidTag(x.pid)}</div>`).join("")}
    </div>
    <div class="tt-plot" id="plot"><div class="tt-inner" id="inner"></div><div class="tt-playhead" id="playhead"></div></div>`;
  const inner = $("#inner");
  const W = inner.clientWidth || 800;
  const pxPerMs = W / r.end;
  const minor = niceStep(pxPerMs, 8);
  const major = niceStep(pxPerMs, 56);

  let grid = "";
  for (let t = 0; t <= r.end; t += minor)
    grid += `<span class="tt-line${t % major === 0 ? " major" : ""}" style="left:${pct(t)}"></span>`;
  let axis = "";
  for (let t = 0; t <= r.end; t += major)
    if (r.end - t >= major * 0.5 || t === 0)
      axis += `<span${t === 0 ? ' class="start"' : ""} style="left:${pct(t)}">${t}</span>`;
  axis += `<span class="end" style="left:100%">${r.end}</span>`;

  const cpu = r.segs.map((s, i) => block(s, r.segs[i - 1], pct, "")).join("");

  const times = [...new Set([0, ...r.segs.map((s) => s.end)])];
  const stacked = stackLabels(times, pxPerMs, 22);
  const rows = Math.max(...stacked.map((l) => l.row)) + 1;
  fig.style.setProperty("--bound-rows", rows);
  const bounds = stacked
    .map(
      (l) =>
        `<span${l.t === 0 ? ' class="start"' : ""} style="left:${pct(l.t)};--r:${l.row}">${l.t}</span>`,
    )
    .join("");

  const lanes = r.rows
    .map((x) => {
      const mine = r.segs.filter((s) => s.pid === x.pid);
      let cur = x.at,
        out = "";
      mine.forEach((s) => {
        if (s.start > cur)
          out += `<span class="tt-wait" style="left:${pct(cur)};width:${pct(s.start - cur)}"></span>`;
        out += `<span class="tt-run" style="left:${pct(s.start)};width:${pct(s.end - s.start)};--c:${col(x.pid)}"></span>`;
        cur = s.end;
      });
      out += `<span class="tt-arr" style="left:${pct(x.at)}"></span>`;
      out += `<span class="tt-done" style="left:${pct(x.ct)}"><b>${x.ct}</b></span>`;
      return `<div class="tt-row tt-lane-row" data-pid="${x.pid}" title="P${x.pid}: arrives ${x.at}, waits ${x.wt}, done at ${x.ct} ms">${out}</div>`;
    })
    .join("");

  inner.innerHTML = `<div class="tt-grid">${grid}</div>
    <div class="tt-row tt-axis-row">${axis}</div>
    <div class="tt-row tt-cpu-row">${cpu}</div>
    <div class="tt-row tt-bound-row">${bounds}</div>
    ${lanes}`;

  // Hide block labels that do not fit; the readout and hover title still name the block.
  inner.querySelectorAll(".tt-blk").forEach((b) => {
    if (b.scrollWidth > b.clientWidth) b.classList.add("tight");
  });
  $("#plot").style.setProperty("--dur", `${Math.min(Math.max(r.end * 0.14, 2.5), 9)}s`);
  markScroller("#chart");
  markScroller(".tt-wrap");
  if (highlighted) highlight(highlighted);
}

/* Following one process: highlight its lane, CPU blocks and result row. */
let highlighted = null;
function describe(pid) {
  if (!lastResult || page === "home") return "";
  const x = lastResult.rows.find((r) => r.pid === pid);
  if (!x) return "";
  const runs = lastResult.segs
    .filter((s) => s.pid === pid)
    .reduce((acc, s) => {
      const l = acc[acc.length - 1];
      if (l && l[1] === s.start) l[1] = s.end;
      else acc.push([s.start, s.end]);
      return acc;
    }, [])
    .map(([a, b]) => `${a}–${b}`)
    .join(", ");
  return `P${pid}: arrives at ${x.at}, runs ${runs} ms, waits ${x.wt} ms in total, completes at ${x.ct} (turnaround ${x.tat}).`;
}
function highlight(pid) {
  const chart = $("#chart");
  if (!chart) return;
  highlighted = pid;
  chart.classList.toggle("following", pid !== null);
  document.querySelectorAll("#chart [data-pid], #rbody tr[data-pid]").forEach((el) => {
    el.classList.toggle("hl", pid !== null && Number(el.dataset.pid) === pid);
  });
  const ro = $("#readout");
  if (ro)
    ro.textContent =
      pid !== null
        ? describe(pid)
        : "Point at or tap a process in the chart or the results to follow it.";
}

function renderAlg() {
  const descEl = $("#desc");
  if (descEl) descEl.textContent = ALGS[page].desc;
  const chart = $("#chart"),
    rbody = $("#rbody"),
    rfoot = $("#rfoot"),
    facts = $("#facts"),
    stale = $("#stale"),
    side = $("#side-sum");
  const work = document.querySelector(".work-main");

  if (!valid) {
    if (!procs.length) {
      // Nothing to schedule: say so plainly.
      lastResult = null;
      work && work.classList.remove("is-stale");
      if (stale) stale.hidden = true;
      if (chart)
        chart.innerHTML = `<p class="tt-empty">No processes yet. Add one, or reset to the lab defaults.</p>`;
      if (rbody) rbody.innerHTML = "";
      if (rfoot) rfoot.innerHTML = "";
      if (facts) facts.textContent = "";
      if (side) side.textContent = "";
      return;
    }
    // Keep the last valid timetable on screen, dimmed, and point at the field to fix.
    if (work && lastResult) work.classList.add("is-stale");
    if (stale) {
      stale.hidden = false;
      stale.innerHTML = `Showing the last valid timetable until ${firstBadLabel || "the highlighted value"} is fixed. <button type="button" class="btn-link" data-fix>Go to the field</button>`;
    }
    return;
  }

  work && work.classList.remove("is-stale");
  if (stale) stale.hidden = true;
  const r = sim(page);
  lastResult = r;
  const allRes = Object.keys(ALGS).map((k) => (k === page ? r : sim(k)));
  const others = allRes.map((x) => x.avgWt);
  const lower = others.filter((w) => w < r.avgWt - 1e-9).length;
  const tied = others.filter((w) => same(w, r.avgWt)).length > 1;
  const sw = switches(r.segs);
  if (facts)
    facts.innerHTML = `<span>${procs.length} processes</span><span><b class="num">${sw}</b> context switch${sw === 1 ? "" : "es"}</span><span>Average wait is ${tied ? "tied for " : ""}${RANK[lower]} of the four</span>`;
  if (side)
    side.innerHTML = `Average turnaround <b class="num">${fmt(r.avgTat)}</b> ms · waiting <b class="num">${fmt(r.avgWt)}</b> ms`;

  renderChart(r);

  rbody.innerHTML = r.rows
    .map(
      (x) =>
        `<tr data-pid="${x.pid}" tabindex="0"><th scope="row">${pidTag(x.pid)}</th><td class="echo">${x.at}</td><td class="echo">${x.bt}</td><td class="echo">${x.pr}</td><td class="sep">${x.ct}</td><td>${x.tat}</td><td>${x.wt}</td></tr>`,
    )
    .join("");
  // Mark an average when this algorithm has the lowest of the four (and they don't all tie).
  const mark = (key, txt) => {
    const vals = allRes.map((x) => x[key]);
    const min = Math.min(...vals);
    const best = same(r[key], min) && !vals.every((v) => same(v, vals[0]));
    return best
      ? `<td class="is-best">${txt} <span class="tag">best of 4</span></td>`
      : `<td>${txt}</td>`;
  };
  rfoot.innerHTML = `<tr><th scope="row">Average</th><td class="echo"></td><td class="echo"></td><td class="echo"></td><td class="sep"></td>${mark("avgTat", fmt(r.avgTat))}${mark("avgWt", fmt(r.avgWt))}</tr>`;
  if (highlighted && !r.rows.some((x) => x.pid === highlighted)) highlighted = null;
  highlight(highlighted);
}

function renderCompare(all) {
  const fig = $("#compare");
  if (!fig) return;
  const end = Math.max(...all.map((a) => a.r.end));
  const pct = (t) => `${(t / end) * 100}%`;
  fig.innerHTML = `<div class="tt-labels">
      <div class="tt-row tt-axis-row" aria-hidden="true">ms</div>
      ${all.map((a) => `<div class="tt-row tt-cpu-row"><a href="${ALGS[a.k].href}">${ALGS[a.k].short}</a></div>`).join("")}
    </div>
    <div class="tt-plot"><div class="tt-inner" id="cinner"></div></div>`;
  const inner = $("#cinner");
  const pxPerMs = (inner.clientWidth || 800) / end;
  const minor = niceStep(pxPerMs, 8);
  const major = niceStep(pxPerMs, 56);
  let grid = "",
    axis = "";
  for (let t = 0; t <= end; t += minor)
    grid += `<span class="tt-line${t % major === 0 ? " major" : ""}" style="left:${pct(t)}"></span>`;
  for (let t = 0; t <= end; t += major)
    if (end - t >= major * 0.5 || t === 0)
      axis += `<span${t === 0 ? ' class="start"' : ""} style="left:${pct(t)}">${t}</span>`;
  axis += `<span class="end" style="left:100%">${end}</span>`;
  const tracks = all
    .map(
      (a) =>
        `<div class="tt-row tt-cpu-row" aria-label="${ALGS[a.k].title} CPU timeline">${a.r.segs
          .map((s, i) => block(s, a.r.segs[i - 1], pct, `${ALGS[a.k].short}, `))
          .join("")}<span class="tt-finish" style="left:${pct(a.r.end)}">${a.r.end}</span></div>`,
    )
    .join("");
  inner.innerHTML = `<div class="tt-grid">${grid}</div><div class="tt-row tt-axis-row">${axis}</div>${tracks}`;
  inner.querySelectorAll(".tt-blk").forEach((b) => {
    if (b.scrollWidth > b.clientWidth) b.classList.add("tight");
  });
  markScroller(".tt-wrap");
}

function renderHome() {
  const body = $("#summary-body");
  if (!body) return;
  const v = $("#verdict"),
    stale = $("#stale");
  const work = document.querySelector(".work-main");
  if (!valid) {
    if (!procs.length) {
      lastResult = null;
      work && work.classList.remove("is-stale");
      if (stale) stale.hidden = true;
      body.innerHTML = `<tr><td colspan="5" class="tt-empty">No processes yet. Add one, or reset to the lab defaults.</td></tr>`;
      const fig = $("#compare");
      if (fig) fig.innerHTML = "";
      if (v) v.textContent = "";
      return;
    }
    if (work && lastResult) work.classList.add("is-stale");
    if (stale) {
      stale.hidden = false;
      stale.innerHTML = `Showing the last valid comparison until ${firstBadLabel || "the highlighted value"} is fixed. <button type="button" class="btn-link" data-fix>Go to the field</button>`;
    }
    return;
  }
  work && work.classList.remove("is-stale");
  if (stale) stale.hidden = true;
  const all = Object.keys(ALGS).map((k) => ({ k, r: sim(k), sw: 0 }));
  all.forEach((a) => (a.sw = switches(a.r.segs)));
  lastResult = all;
  const bT = Math.min(...all.map((a) => a.r.avgTat)),
    bW = Math.min(...all.map((a) => a.r.avgWt)),
    bS = Math.min(...all.map((a) => a.sw)),
    mW = Math.max(...all.map((a) => a.r.avgWt)) || 1;
  // A column where every algorithm ties has no best value to mark.
  const tie = {
    avgTat: all.every((a) => same(a.r.avgTat, all[0].r.avgTat)),
    avgWt: all.every((a) => same(a.r.avgWt, all[0].r.avgWt)),
    sw: all.every((a) => a.sw === all[0].sw),
  };
  const cell = (val, best, txt, key) =>
    !tie[key] && same(val, best)
      ? `<td class="is-best">${txt} <span class="tag">best</span></td>`
      : `<td>${txt}</td>`;
  body.innerHTML = all
    .map(
      (a) => `<tr>
     <th scope="row"><a href="${ALGS[a.k].href}">${ALGS[a.k].title}</a>${a.k === "rr" ? ` <span class="note">quantum ${quantum} ms</span>` : ""}</th>
     ${cell(a.r.avgTat, bT, fmt(a.r.avgTat), "avgTat")}
     ${cell(a.r.avgWt, bW, fmt(a.r.avgWt), "avgWt")}
     <td class="bar-cell wide-only" aria-hidden="true"><span class="bar" style="width:${(a.r.avgWt / mW) * 100}%"></span></td>
     ${cell(a.sw, bS, a.sw, "sw")}</tr>`,
    )
    .join("");
  const w = all.filter((a) => same(a.r.avgWt, bW)).map((a) => ALGS[a.k].title);
  if (v)
    v.textContent = `${w.join(" and ")} ${w.length > 1 ? "keep" : "keeps"} processes waiting the least: ${fmt(bW)} ms on average.`;
  renderCompare(all);
}

function update() {
  validate();
  if (page === "home") renderHome();
  else renderAlg();
}

function replay() {
  const p = $("#plot");
  if (!p || !valid || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  p.classList.remove("playing");
  void p.offsetWidth;
  p.classList.add("playing");
}

/* ---------- Events ---------- */

const pbody = $("#pbody");
if (pbody) {
  pbody.addEventListener("input", (e) => {
    const i = e.target.dataset.i;
    if (i === undefined) return;
    procs[i][e.target.dataset.k] =
      e.target.value === "" ? NaN : Number(e.target.value);
    update();
  });
  pbody.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-del]");
    if (!btn) return;
    const d = +btn.dataset.del;
    procs.splice(d, 1);
    renderEditor();
    update();
    // Keep keyboard focus in the list: the row that moved up, else the one above, else Add.
    const next =
      document.querySelector(`#pbody [data-del="${d}"]`) ||
      document.querySelector(`#pbody [data-del="${d - 1}"]`) ||
      $("#add");
    if (next) next.focus();
  });
}
if ($("#add"))
  $("#add").onclick = () => {
    const pid = procs.reduce((m, p) => Math.max(m, p.pid), 0) + 1;
    const at = procs.reduce((m, p) => (Number.isFinite(p.at) ? Math.max(m, p.at) : m), 0);
    procs.push({ pid, at, bt: 1, pr: 1 });
    renderEditor();
    update();
    const inp = document.getElementById(`in-${pid}-at`);
    if (inp) {
      inp.scrollIntoView({ block: "nearest" });
      inp.focus();
      inp.select();
    }
  };
if ($("#reset"))
  $("#reset").onclick = () => {
    const d = defaultState();
    procs = d.procs;
    quantum = d.quantum;
    saveState();
    renderEditor();
    update();
  };
if ($("#q")) $("#q").addEventListener("input", update);
if ($("#replay")) $("#replay").onclick = replay;

// "Fix …" in the stale notice jumps to the first invalid field.
document.addEventListener("click", (e) => {
  if (!e.target.closest("[data-fix]")) return;
  const el = firstBad && document.getElementById(firstBad);
  if (el) {
    el.scrollIntoView({ block: "center" });
    el.focus();
  }
});

// Follow one process from the chart or the results table.
const pidFrom = (e) => {
  const el = e.target.closest && e.target.closest("[data-pid]");
  return el && (el.closest("#chart") || el.closest("#rbody")) ? Number(el.dataset.pid) : null;
};
["#chart", "#rbody"].forEach((sel) => {
  const el = $(sel);
  if (!el) return;
  el.addEventListener("mouseover", (e) => {
    const pid = pidFrom(e);
    if (pid !== null && pid !== highlighted) highlight(pid);
  });
  el.addEventListener("mouseleave", () => highlight(null));
  el.addEventListener("click", (e) => {
    const pid = pidFrom(e);
    if (pid !== null) highlight(pid === highlighted && e.pointerType !== "mouse" ? null : pid);
  });
  el.addEventListener("focusin", (e) => {
    const pid = pidFrom(e);
    if (pid !== null) highlight(pid);
  });
  el.addEventListener("focusout", (e) => {
    if (!el.contains(e.relatedTarget)) highlight(null);
  });
});

function syncThemeButton() {
  const b = $("#theme");
  if (!b) return;
  const dark = getComputedStyle(document.documentElement).colorScheme === "dark";
  b.setAttribute("aria-pressed", String(dark));
  b.querySelector(".label").textContent = dark ? "Light theme" : "Dark theme";
}
if ($("#theme"))
  $("#theme").onclick = () => {
    const r = document.documentElement,
      dark = getComputedStyle(r).colorScheme === "dark";
    const next = dark ? "light" : "dark";
    r.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch (e) {}
    syncThemeButton();
  };

// Redraw the chart at the new width (also from the last valid result while inputs are invalid).
let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!lastResult) return;
    if (page === "home") renderCompare(lastResult);
    else renderChart(lastResult);
  }, 150);
});

// Coming back with the Back button can restore an old copy of the page.
window.addEventListener("pageshow", (e) => {
  if (!e.persisted) return;
  state = loadState();
  procs = state.procs;
  quantum = state.quantum;
  renderEditor();
  update();
});

renderEditor();
update();
syncThemeButton();

const currentTab = document.querySelector(".tabs [aria-current]");
if (currentTab) {
  const list = currentTab.closest(".tabs");
  const over = currentTab.offsetLeft + currentTab.offsetWidth - list.clientWidth;
  if (over > 0) list.scrollLeft = over + 16;
}
