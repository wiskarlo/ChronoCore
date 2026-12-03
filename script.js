const DEFAULTS = [
  [0, 1, 0],
  [0, 1, 0],
  [0, 1, 0],
  [0, 1, 0],
  [0, 1, 0],
];

const STORAGE_KEY = "chronocore_state_v1";
const THEME_KEY = "chronocore_theme";
const ALGS = {
  fcfs: {
    name: "FCFS",
  },
  sjf: {
    name: "SJF (non-preemptive)",
  },
  prio: {
    name: "Priority (preemptive)",
  },
  rr: { 
    name: "Round Robin", 
  },
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.procs) && parsed.procs.length) {
        return {
          procs: parsed.procs.map((p, i) => ({
            pid: Number(p.pid) || i + 1,
            at: Number(p.at),
            bt: Number(p.bt),
            pr: Number(p.pr),
          })),
          quantum:
            Number.isInteger(Number(parsed.quantum)) &&
            Number(parsed.quantum) >= 1
              ? Number(parsed.quantum)
              : 4,
        };
      }
    }
  } catch (e) {}
  return {
    procs: DEFAULTS.map((d, i) => ({
      pid: i + 1,
      at: d[0],
      bt: d[1],
      pr: d[2],
    })),
    quantum: 4,
  };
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
const page = document.body.dataset.page || "home";
const $ = (s) => document.querySelector(s);
const col = (pid) => `hsl(${(pid * 47) % 360} 55% 40%)`;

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

function renderEditor() {
  const pbody = $("#pbody");
  if (!pbody) return;
  pbody.innerHTML = procs
    .map(
      (
        p,
        i,
      ) => `<tr><td><span class="chip" style="background:${col(p.pid)}">P${p.pid}</span></td>
   <td><input type="number" min="0" step="1" value="${p.at}" data-i="${i}" data-k="at" aria-label="Arrival time of P${p.pid}"></td>
   <td><input type="number" min="1" step="1" value="${p.bt}" data-i="${i}" data-k="bt" aria-label="Burst time of P${p.pid}"></td>
   <td><input type="number" step="1" value="${p.pr}" data-i="${i}" data-k="pr" aria-label="Priority of P${p.pid}"></td>
   <td><button class="x" data-del="${i}" aria-label="Remove P${p.pid}">Remove</button></td></tr>`,
    )
    .join("");
  const qInp = $("#q");
  if (qInp) qInp.value = quantum;
}

function validate() {
  let msg = "";
  document.querySelectorAll("#pbody input").forEach((inp) => {
    const k = inp.dataset.k,
      v = inp.value,
      n = Number(v);
    let ok =
      v !== "" &&
      Number.isInteger(n) &&
      (k === "at" ? n >= 0 : k === "bt" ? n >= 1 : true);
    inp.classList.toggle("bad", !ok);
    if (!ok && !msg)
      msg =
        k === "at"
          ? "Arrival time must be a whole number of 0 or more."
          : k === "bt"
            ? "Burst time must be a whole number of 1 or more."
            : "Priority must be a whole number.";
  });
  const qInp = $("#q");
  if (qInp) {
    const qv = qInp.value,
      qn = Number(qv);
    const qok = qv !== "" && Number.isInteger(qn) && qn >= 1;
    qInp.classList.toggle("bad", !qok);
    if (!qok && !msg) msg = "Time quantum must be a whole number of 1 or more.";
    if (qok) quantum = qn;
  }
  if (!procs.length && !msg) msg = "Add at least one process.";
  const errEl = $("#err");
  if (errEl) errEl.textContent = msg;
  valid = !msg;
  if (valid) saveState();
}

function update() {
  validate();

  if (page === "home") {
    const cbody = $("#cbody"),
      verdict = $("#verdict");
    if (!cbody) return;
    const all = Object.keys(ALGS).map((k) => ({ k, r: sim(k) }));
    const bT = Math.min(...all.map((a) => a.r.avgTat)),
      bW = Math.min(...all.map((a) => a.r.avgWt)),
      mx = Math.max(...all.map((a) => a.r.avgWt));
    cbody.innerHTML = all
      .map(
        (
          a,
        ) => `<tr><td>${ALGS[a.k].name}${a.k === "rr" ? ` (q=${quantum} ms)` : ""}</td>
     <td class="${a.r.avgTat === bT ? "best" : ""}" style="${a.r.avgTat === bT ? "color:var(--ok);font-weight:600" : ""}">${a.r.avgTat.toFixed(2)}</td>
     <td style="${a.r.avgWt === bW ? "color:var(--ok);font-weight:600" : ""}">${a.r.avgWt.toFixed(2)}<span class="meter" style="width:${(a.r.avgWt / mx) * 80}px"></span></td>
     <td>${a.r.end}</td></tr>`,
      )
      .join("");
    const w = all
      .filter((a) => a.r.avgWt === bW)
      .map((a) => ALGS[a.k].name)
      .join(" and ");
    if (verdict)
      verdict.textContent = `Lowest average waiting time: ${w} (${bW.toFixed(2)} ms). Green values mark the best result in each column.`;
    return;
  }

  ["#gin", "#rbody", "#rfoot", "#order", "#legend"].forEach((s) => {
    if (!valid && $(s)) $(s).innerHTML = "";
  });
  if (!valid) {
    $("#order").textContent = "Fix the highlighted values to see results.";
    return;
  }

  $("#desc").textContent = ALGS[page].desc;
  const r = sim(page);
  // Gantt
  const W = Math.max(r.end * 30, 300);
  const bounds = [...new Set([0, ...r.segs.map((s) => s.end)])];
  $("#gin").style.minWidth = W + "px";
  $("#gin").innerHTML =
    `<div class="bar" id="bar">${r.segs.map((s) => `<div class="seg${s.pid ? "" : " idle"}" style="flex:${s.end - s.start};${s.pid ? "background:" + col(s.pid) : ""}" title="${s.pid ? "P" + s.pid : "Idle"}: ${s.start}–${s.end} ms">${s.pid ? "P" + s.pid : s.end - s.start > 1 ? "idle" : ""}</div>`).join("")}</div>
   <div class="ticks">${bounds.map((b) => `<span style="left:${(b / r.end) * 100}%">${b}</span>`).join("")}</div>`;
  const seq = [];
  r.segs.forEach((s) => {
    const l = seq[seq.length - 1];
    if (!l || l !== (s.pid ? "P" + s.pid : "idle"))
      seq.push(s.pid ? "P" + s.pid : "idle");
  });
  $("#order").textContent = "Execution order: " + seq.join(" → ");
  $("#legend").innerHTML =
    procs
      .map(
        (p) =>
          `<span class="chip" style="background:${col(p.pid)}">P${p.pid}</span>`,
      )
      .join("") +
    '<span class="chip" style="background:var(--idle);color:var(--mut)">idle</span>';

    $("#rbody").innerHTML = r.rows
    .map(
      (x) =>
        `<tr><td><span class="chip" style="background:${col(x.pid)}">P${x.pid}</span></td><td>${x.at}</td><td>${x.bt}</td><td>${x.pr}</td><td>${x.ct}</td><td>${x.tat}</td><td>${x.wt}</td></tr>`,
    )
    .join("");
  $("#rfoot").innerHTML =
    `<tr><td colspan="5">Average</td><td>${r.avgTat.toFixed(2)}</td><td>${r.avgWt.toFixed(2)}</td></tr>`;
}

function replay() {
  const b = $("#bar");
  if (!b) return;
  b.style.transition = "none";
  b.style.clipPath = "inset(0 100% 0 0)";
  b.getBoundingClientRect();
  const dur = Math.min(Math.max(b.parentElement.clientWidth / 60, 2), 10);
  b.style.transition = `clip-path ${dur}s linear`;
  b.style.clipPath = "inset(0 0 0 0)";
}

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
    const d = e.target.dataset.del;
    if (d === undefined) return;
    procs.splice(+d, 1);
    renderEditor();
    update();
  });
}
if ($("#add"))
  $("#add").onclick = () => {
    procs.push({
      pid: procs.reduce((m, p) => Math.max(m, p.pid), 0) + 1,
      at: 0,
      bt: 1,
      pr: 1,
    });
    renderEditor();
    update();
  };
if ($("#reset"))
  $("#reset").onclick = () => {
    procs = DEFAULTS.map((d, i) => ({
      pid: i + 1,
      at: d[0],
      bt: d[1],
      pr: d[2],
    }));
    quantum = 4;
    saveState();
    renderEditor();
    update();
  };
if ($("#q")) $("#q").addEventListener("input", update);
if ($("#replay")) $("#replay").onclick = replay;
if ($("#theme"))
  $("#theme").onclick = () => {
    const r = document.documentElement,
      dark = getComputedStyle(r).colorScheme === "dark";
    const next = dark ? "light" : "dark";
    r.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch (e) {}
  };

renderEditor();
update();