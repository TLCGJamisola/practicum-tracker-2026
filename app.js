(function () {
  "use strict";

  const API_URL = (window.OJT_CONFIG && window.OJT_CONFIG.API_URL) || "";
  const MAX_RESULTS = 30;

  const $ = (id) => document.getElementById(id);
  const statsEl = $("stats");
  const stampEl = $("stamp");
  const qEl = $("q");
  const resultsEl = $("results");
  const detailEl = $("detail");
  const bodyEl = document.querySelector(".finder__body");

  let students = [];
  let selected = null;

  const ICON = {
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    dash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 12h10"/></svg>',
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    ext: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  };

  // ---------- helpers ----------
  function el(tag, attrs, children) {
    const n = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        if (k === "class") n.className = attrs[k];
        else if (k === "html") n.innerHTML = attrs[k]; // only used for static icons
        else if (k === "text") n.textContent = attrs[k];
        else n.setAttribute(k, attrs[k]);
      }
    }
    (children || []).forEach((c) => c && n.appendChild(typeof c === "string" ? document.createTextNode(c) : c));
    return n;
  }

  // Normalise for search: lowercase, strip accents (ñ -> n), keep an index map to the original
  function normalizeWithMap(str) {
    let out = "";
    const map = [];
    for (let i = 0; i < str.length; i++) {
      const n = str[i].normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
      for (let j = 0; j < n.length; j++) { out += n[j]; map.push(i); }
    }
    return { text: out, map };
  }
  const norm = (s) => normalizeWithMap(s).text;
  const tokenize = (q) => norm(q).split(/[\s,.]+/).filter(Boolean);

  function safeUrl(raw) {
    if (!raw) return null;
    let s = raw.trim();
    if (!/^https?:\/\//i.test(s)) s = "https://" + s;
    try {
      const u = new URL(s);
      return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
    } catch (e) { return null; }
  }

  const reqsDone = (s) => [s.moa, s.midterm, s.final, s.cert, !!s.blog].filter(Boolean).length;

  // ---------- stats ----------
  function renderSkeleton() {
    statsEl.innerHTML = "";
    for (let i = 0; i < 6; i++) statsEl.appendChild(el("div", { class: "stat skeleton" }));
  }

  function renderStats(c) {
    statsEl.innerHTML = "";
    const total = c.interns || 0;

    statsEl.appendChild(el("div", { class: "stat stat--lead" }, [
      el("p", { class: "stat__label", text: "Total Interns" }),
      el("p", { class: "stat__value", text: String(total) }),
      el("p", { class: "stat__note", text: "Students currently on OJT" }),
    ]));

    const items = [
      ["With Signed MOA", c.moa],
      ["Midterm Evaluation", c.midterm],
      ["Final Evaluation", c.final],
      ["Certificate of Completion", c.cert],
      ["Submitted Blogs", c.blog],
    ];
    const bars = [];
    items.forEach(([label, n]) => {
      const pct = total ? Math.round((n / total) * 100) : 0;
      const bar = el("span");
      bars.push([bar, pct]);
      statsEl.appendChild(el("div", { class: "stat" }, [
        el("p", { class: "stat__label", text: label }),
        el("p", { class: "stat__value" }, [
          String(n),
          el("span", { class: "stat__of", text: " / " + total + " · " + pct + "%" }),
        ]),
        el("div", { class: "stat__bar", role: "progressbar", "aria-valuenow": String(pct), "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": label }, [bar]),
      ]));
    });
    requestAnimationFrame(() => requestAnimationFrame(() => bars.forEach(([b, p]) => (b.style.width = p + "%"))));
  }

  function renderError(message) {
    statsEl.innerHTML = "";
    const btn = el("button", { type: "button", text: "Try again" });
    btn.addEventListener("click", load);
    statsEl.appendChild(el("div", { class: "error", role: "alert" }, [
      el("strong", { text: "Couldn't load the tracker data." }),
      el("div", { text: message }),
      btn,
    ]));
  }

  // ---------- search ----------
  function highlight(name, tokens) {
    const { text, map } = normalizeWithMap(name);
    const marks = new Array(name.length).fill(false);
    tokens.forEach((t) => {
      let from = 0, at;
      while ((at = text.indexOf(t, from)) !== -1) {
        for (let k = at; k < at + t.length; k++) marks[map[k]] = true;
        from = at + 1;
      }
    });
    const frag = document.createDocumentFragment();
    let buf = "", inMark = false;
    const flush = () => {
      if (!buf) return;
      frag.appendChild(inMark ? el("mark", { text: buf }) : document.createTextNode(buf));
      buf = "";
    };
    for (let i = 0; i < name.length; i++) {
      if (marks[i] !== inMark) { flush(); inMark = marks[i]; }
      buf += name[i];
    }
    flush();
    return frag;
  }

  function search() {
    const raw = qEl.value;
    const tokens = tokenize(raw);
    resultsEl.innerHTML = "";

    if (raw.trim().length < 2) {
      if (raw.trim().length === 1) resultsEl.appendChild(el("li", { class: "msg", text: "Keep typing…" }));
      clearDetail();
      return;
    }

    const matches = students.filter((s) => {
      const n = s._norm;
      return tokens.every((t) => n.includes(t));
    });

    if (!matches.length) {
      resultsEl.appendChild(el("li", { class: "msg", text: "No match found. Try your surname only, or check the spelling." }));
      clearDetail();
      return;
    }

    matches.slice(0, MAX_RESULTS).forEach((s) => {
      const li = el("li", { class: "result", role: "option", tabindex: "0", "aria-selected": s === selected ? "true" : "false" }, [
        el("div", null, [
          el("div", { class: "result__name" }, [highlight(s.name, tokens)]),
          el("div", { class: "result__venue", text: s.venue || "—" }),
        ]),
        el("span", { class: "result__prog", text: reqsDone(s) + "/5 done" }),
      ]);
      li._student = s;
      li.addEventListener("click", () => select(s));
      li.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(s); }
        if (e.key === "ArrowDown" && li.nextElementSibling) { e.preventDefault(); li.nextElementSibling.focus(); }
        if (e.key === "ArrowUp") { e.preventDefault(); (li.previousElementSibling || qEl).focus(); }
      });
      resultsEl.appendChild(li);
    });

    if (matches.length > MAX_RESULTS) {
      resultsEl.appendChild(el("li", { class: "msg", text: "Showing " + MAX_RESULTS + " of " + matches.length + " — type more of your name to narrow it down." }));
    }

    // Auto-open when there's exactly one match
    if (matches.length === 1) select(matches[0], false);
    else if (selected && !matches.includes(selected)) clearDetail();
  }

  function clearDetail() {
    selected = null;
    detailEl.hidden = true;
    detailEl.innerHTML = "";
    bodyEl.classList.remove("has-detail");
  }

  function badge(ok, yesText, noText) {
    return el("span", { class: "badge " + (ok ? "badge--ok" : "badge--no"), html: (ok ? ICON.check : ICON.dash) }, [ok ? yesText : noText]);
  }

  function select(s, moveFocus) {
    selected = s;
    resultsEl.querySelectorAll(".result").forEach((li) => {
      li.setAttribute("aria-selected", li._student === s ? "true" : "false");
    });

    const rows = [];
    rows.push(["MOA Submitted", badge(s.moa, "Yes", "Not yet")]);
    rows.push(["Midterm Evaluation", badge(s.midterm, "Yes", "Not yet")]);
    rows.push(["Final Evaluation", badge(s.final, "Yes", "Not yet")]);
    if (s.dtr) rows.push(["DTR", badge(true, s.dtr.toUpperCase() === "YES" ? "Submitted" : s.dtr, "")]);
    rows.push(["Certificate of Completion", badge(s.cert, "Yes", "Not yet")]);

    let blogNode;
    const url = safeUrl(s.blog);
    if (url) {
      blogNode = el("a", { class: "blog-link", href: url, target: "_blank", rel: "noopener noreferrer", title: url, html: ICON.ext });
      blogNode.insertBefore(el("span", { text: "View blog" }), blogNode.firstChild);
    } else if (s.blog) {
      blogNode = badge(true, "Submitted", "");
    } else {
      blogNode = badge(false, "", "Not yet submitted");
    }
    rows.push(["Blog", blogNode]);

    detailEl.innerHTML = "";
    detailEl.appendChild(el("div", { class: "detail__head" }, [
      el("h3", { class: "detail__name", text: s.name }),
      el("p", { class: "detail__venue", html: ICON.pin }, [el("span", { text: s.venue || "OJT venue not yet recorded" })]),
    ]));
    const done = reqsDone(s);
    detailEl.appendChild(el("p", { class: "detail__progress" }, [
      el("strong", { text: done + " of 5" }), " requirements complete" + (done === 5 ? " 🎉" : ""),
    ]));
    detailEl.appendChild(el("ul", { class: "detail__list" },
      rows.map(([label, node]) => el("li", { class: "req" }, [el("span", { class: "req__label", text: label }), node]))
    ));

    detailEl.hidden = false;
    bodyEl.classList.add("has-detail");
    if (moveFocus !== false && window.matchMedia("(max-width: 820px)").matches) {
      detailEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  // ---------- load ----------
  async function load() {
    renderSkeleton();
    stampEl.textContent = "Loading…";

    if (!API_URL || API_URL.indexOf("PASTE_") === 0) {
      renderError("The data source isn't set yet. Open config.js and paste the Apps Script Web App URL.");
      stampEl.textContent = "";
      return;
    }

    try {
      const sep = API_URL.includes("?") ? "&" : "?";
      const res = await fetch(API_URL + sep + "t=" + Date.now(), { cache: "no-store" });
      if (!res.ok) throw new Error("Server responded with " + res.status + ".");
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Unknown error from the data source.");

      students = (data.students || []).map((s) => Object.assign({}, s, { _norm: norm(s.name) }));
      renderStats(data.counts || {});
      const when = new Date(data.generatedAt || Date.now());
      stampEl.textContent = "Data as of " + when.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
      qEl.disabled = false;
      if (qEl.value) search();
    } catch (err) {
      renderError((err && err.message) || String(err));
      stampEl.textContent = "";
    }
  }

  let t;
  qEl.addEventListener("input", () => { clearTimeout(t); t = setTimeout(search, 120); });
  qEl.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      const first = resultsEl.querySelector(".result");
      if (first) { e.preventDefault(); first.focus(); }
    }
  });

  load();
})();
