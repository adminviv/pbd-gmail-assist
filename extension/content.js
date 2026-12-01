// Works like Grammarly: when Andrew opens a reply himself (Reply or Reply all), a small PBD badge
// appears in the corner of that reply box. Clicking it shows suggested versions next to the box, and
// "Add this version" puts the chosen text into that reply. It reads the thread only after he clicks,
// never opens a reply on its own, and never clicks Send.

(() => {
  const TEAL = "#04849E";
  const BLUE = "#143575";
  const INK = "#1F212F";

  const host = document.createElement("div");
  host.id = "pbd-reply-assist";
  host.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;z-index:2147483000;";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      :host { all: initial; font-family: Roboto, Arial, sans-serif; color: ${INK}; }
      button { font: inherit; cursor: pointer; }
      .fab { position:fixed; display:none; align-items:center; gap:4px; background:${TEAL}; color:#fff; border:0;
             border-radius:14px; padding:5px 10px; font-size:12px; font-weight:500; box-shadow:0 1px 4px rgba(0,0,0,.25); }
      .fab:hover { background:${BLUE}; }
      .panel { position:fixed; display:none; width:380px; overflow:auto; background:#fff; border-radius:10px;
               box-shadow:0 6px 24px rgba(0,0,0,.25); border-top:4px solid ${TEAL}; }
      .head { display:flex; justify-content:space-between; align-items:center; padding:12px 14px 4px; }
      .title { font-weight:700; color:${BLUE}; font-size:15px; }
      .x { background:none; border:0; font-size:20px; color:#666; line-height:1; }
      .body { padding:8px 14px 14px; }
      textarea { width:100%; box-sizing:border-box; min-height:56px; resize:vertical; font:inherit; font-size:13px;
                 border:1px solid #ccd; border-radius:6px; padding:8px; }
      .go { margin-top:8px; width:100%; background:${TEAL}; color:#fff; border:0; border-radius:6px; padding:9px; font-weight:500; }
      .go:disabled { opacity:.6; cursor:default; }
      .status { font-size:12px; color:#666; margin-top:8px; min-height:16px; }
      .err { color:#b3261e; }
      .opt { border:1px solid #dde3ea; border-radius:8px; padding:10px; margin-top:10px; }
      .opt h4 { margin:0 0 6px; font-size:12px; letter-spacing:.04em; text-transform:uppercase; color:${TEAL}; }
      .opt pre { white-space:pre-wrap; font:inherit; font-size:13px; margin:0 0 8px; }
      .warn { font-size:11px; color:#8a4b00; background:#fff4e0; border-radius:6px; padding:5px 8px; margin:0 0 8px; }
      .row { display:flex; gap:8px; }
      .row button { border:1px solid ${TEAL}; background:#fff; color:${TEAL}; border-radius:6px; padding:5px 10px; font-size:12px; }
      .row button.primary { background:${TEAL}; color:#fff; }
      .note { font-size:11px; color:#888; margin-top:10px; }
      .papers h3 { margin:14px 0 2px; font-size:12px; letter-spacing:.04em; text-transform:uppercase; color:${BLUE}; }
      .papers .sub { font-size:11px; color:#888; }
      .paper { border-top:1px solid #eef1f4; padding:8px 0; font-size:12px; }
      .paper a { color:${INK}; font-weight:500; text-decoration:none; }
      .paper a:hover { color:${TEAL}; text-decoration:underline; }
      .paper .meta { color:#666; margin:2px 0 4px; }
      .tag { display:inline-block; font-size:10px; padding:1px 6px; border-radius:8px; margin-left:4px; }
      .tag.open { background:#e3f4f7; color:${TEAL}; }
      .tag.pay { background:#f1f1f4; color:#666; }
      .paper button { border:1px solid ${TEAL}; background:#fff; color:${TEAL}; border-radius:6px; padding:3px 8px; font-size:11px; }
    </style>
    <button class="fab" title="Suggest versions of this reply (PBD)">✦ PBD</button>
    <div class="panel">
      <div class="head"><span class="title">PBD Reply Assist</span><button class="x" title="Close">×</button></div>
      <div class="body">
        <textarea placeholder="What do you want to say? (optional) e.g. yes to Thursday, ask for the deck"></textarea>
        <button class="go">Suggest replies</button>
        <div class="status"></div>
        <div class="opts"></div>
        <div class="papers"></div>
        <div class="note">Nothing is sent. "Add this version" puts it in your open reply for you to edit.</div>
      </div>
    </div>`;
  document.documentElement.appendChild(host);

  const $ = (s) => root.querySelector(s);
  const fab = $(".fab"), panel = $(".panel"), notes = $("textarea"), go = $(".go"), status = $(".status"), opts = $(".opts"),
        papersBox = $(".papers");

  // A thread is open when Gmail shows a subject heading in the main view.
  function threadOpen() {
    return !!document.querySelector('div[role="main"] h2.hP');
  }

  // The reply box Andrew opened in this thread (Reply or Reply all). Only boxes inside the thread
  // count, so a separate new-email window never gets a reply meant for this thread.
  function findReplyBody() {
    const boxes = [...document.querySelectorAll(
      'div[role="main"] div[contenteditable="true"][role="textbox"], div[role="main"] div[aria-label="Message Body"][contenteditable="true"]')]
      .filter((b) => b.getBoundingClientRect().width > 0);
    return boxes.find((b) => b.contains(document.activeElement)) || boxes[0] || null;
  }

  // Remember where Andrew's cursor was in the reply, so a version goes in where he was typing.
  let lastRange = null;
  document.addEventListener("selectionchange", () => {
    const sel = window.getSelection();
    const box = findReplyBody();
    if (box && sel.rangeCount && box.contains(sel.anchorNode)) lastRange = sel.getRangeAt(0).cloneRange();
  });

  // Drafts belong to one thread. When Andrew opens a different one, clear the panel so an old
  // version can never be added to the wrong email.
  let shownFor = location.hash;
  let panelOpen = false;
  function clearPanel() {
    opts.innerHTML = "";
    papersBox.innerHTML = "";
    status.textContent = "";
    notes.value = "";
    go.textContent = "Suggest replies";
    lastRange = null;
  }

  // Badge sits inside the reply box's bottom-right corner; the panel opens beside it,
  // above the badge when there is room, otherwise below.
  function place(box) {
    const r = box.getBoundingClientRect();
    const vh = window.innerHeight, vw = window.innerWidth;
    const bottom = Math.min(r.bottom, vh - 8);
    fab.style.left = `${Math.max(8, Math.min(r.right, vw) - 70)}px`;
    fab.style.top = `${Math.max(8, bottom - 34)}px`;
    const badgeTop = Math.max(8, bottom - 34);
    panel.style.right = `${Math.max(8, vw - Math.min(r.right, vw) + 8)}px`;
    if (badgeTop > 320) {
      panel.style.top = "";
      panel.style.bottom = `${vh - badgeTop + 8}px`;
      panel.style.maxHeight = `${badgeTop - 16}px`;
    } else {
      panel.style.bottom = "";
      panel.style.top = `${badgeTop + 36}px`;
      panel.style.maxHeight = `${vh - badgeTop - 52}px`;
    }
  }

  function refresh() {
    if (location.hash !== shownFor) {
      shownFor = location.hash;
      panelOpen = false;
      clearPanel();
    }
    const box = threadOpen() ? findReplyBody() : null;
    if (!box) {
      // No reply open (or it was sent or discarded): nothing to suggest into, so hide everything.
      fab.style.display = "none";
      panel.style.display = "none";
      return;
    }
    place(box);
    fab.style.display = panelOpen ? "none" : "inline-flex";
    panel.style.display = panelOpen ? "block" : "none";
  }
  setInterval(refresh, 500);
  window.addEventListener("scroll", refresh, true);
  window.addEventListener("resize", refresh);

  fab.addEventListener("click", () => {
    panelOpen = true;
    refresh();
    notes.focus();
  });
  $(".x").addEventListener("click", () => {
    panelOpen = false;
    refresh();
  });

  function readThread() {
    const main = document.querySelector('div[role="main"]');
    const subject = main.querySelector("h2.hP")?.innerText.trim() || "";
    const messages = [];
    // Each message in a thread is a listitem. Older ones are collapsed and have no body loaded,
    // only a one-line preview, so for those we keep the preview text.
    main.querySelectorAll('[role="listitem"]').forEach((m) => {
      const sender = m.querySelector("span.gD");
      if (!sender) return;
      const from = `${sender.getAttribute("name") || sender.innerText} <${sender.getAttribute("email") || ""}>`;
      const date = m.querySelector("span.g3")?.getAttribute("title") || "";
      const bodyEl = m.querySelector("div.a3s");
      let body;
      if (bodyEl) {
        body = bodyEl.innerText;
      } else {
        const lines = m.innerText.split("\n").map((l) => l.trim()).filter(Boolean);
        body = lines.slice(2).join(" ") + " [preview only; message collapsed]";
      }
      if (body.trim()) messages.push({ from, date, body });
    });
    return { subject, messages };
  }

  // Puts a version into the reply Andrew has open: where his cursor was, or at the top
  // (above his signature). Undo with Cmd+Z. Never opens a reply and never sends.
  function addVersion(text) {
    const box = findReplyBody();
    if (!box) {
      status.textContent = "Open Reply or Reply all first, then click Add this version.";
      return;
    }
    box.focus();
    const sel = window.getSelection();
    sel.removeAllRanges();
    if (lastRange && box.contains(lastRange.startContainer)) {
      sel.addRange(lastRange);
    } else {
      sel.selectAllChildren(box);
      sel.collapseToStart();
    }
    document.execCommand("insertText", false, text + "\n\n");
    status.textContent = "Added to your reply. Edit and send when ready (Cmd+Z to undo).";
  }

  // Links in a suggestion should come from the email itself or PBD's own sites. Anything else is
  // flagged so Andrew checks it before sending (guards against an email steering the drafter).
  const TRUSTED = /^https?:\/\/([a-z0-9-]+\.)*(pbdproject\.org|linkedin\.com\/in\/andrewlongenecker)/i;
  function unknownLinks(text, threadText) {
    const links = text.match(/https?:\/\/[^\s)>\]]+/gi) || [];
    return links.filter((l) => !TRUSTED.test(l) && !threadText.includes(l.replace(/[.,;!?]+$/, "")));
  }

  function render(options, threadText) {
    opts.innerHTML = "";
    options.forEach((o) => {
      const card = document.createElement("div");
      card.className = "opt";
      card.innerHTML = `<h4></h4><pre></pre><div class="row"><button class="primary">Add this version</button><button>Copy</button></div>`;
      card.querySelector("h4").textContent = o.label;
      card.querySelector("pre").textContent = o.text;
      const odd = unknownLinks(o.text, threadText);
      if (odd.length) {
        const w = document.createElement("div");
        w.className = "warn";
        w.textContent = `Check this link before sending; it isn't in the email: ${odd.join(", ")}`;
        card.insertBefore(w, card.querySelector(".row"));
      }
      const [ins, copy] = card.querySelectorAll("button");
      ins.addEventListener("click", () => addVersion(o.text));
      copy.addEventListener("click", async () => {
        await navigator.clipboard.writeText(o.text);
        status.textContent = "Copied.";
      });
      opts.appendChild(card);
    });
  }

  // Papers from PBD's PeroxiOS list that match the thread. Only shown when there is a real match,
  // so most threads (scheduling, donors) show nothing here.
  function renderPapers(papers) {
    papersBox.innerHTML = "";
    if (!papers?.length) return;
    papersBox.innerHTML = `<h3>Related papers</h3><div class="sub">From PBD's PeroxiOS list. Copy one into your reply if useful.</div>`;
    papers.forEach((p) => {
      const row = document.createElement("div");
      row.className = "paper";
      row.innerHTML = `<a target="_blank" rel="noopener"></a><div class="meta"></div><button>Copy citation</button>`;
      const a = row.querySelector("a");
      a.href = p.link;
      a.textContent = p.title;
      const meta = row.querySelector(".meta");
      meta.textContent = [p.author, p.year, p.journal].filter(Boolean).join(" · ");
      const tag = document.createElement("span");
      tag.className = p.open ? "tag open" : "tag pay";
      tag.textContent = p.open ? "open access" : "paywalled";
      meta.appendChild(tag);
      row.querySelector("button").addEventListener("click", async () => {
        await navigator.clipboard.writeText(p.citation);
        status.textContent = "Citation copied.";
      });
      papersBox.appendChild(row);
    });
  }

  go.addEventListener("click", async () => {
    const thread = readThread();
    if (!thread.messages.length) {
      status.innerHTML = '<span class="err">Couldn\'t read this thread. Expand the latest message and try again.</span>';
      return;
    }
    go.disabled = true;
    go.textContent = "Drafting…";
    status.textContent = "";
    opts.innerHTML = "";
    papersBox.innerHTML = "";
    const askedFor = location.hash;
    // If the extension was updated while this Gmail tab stayed open, this old copy can't reach it
    // any more; say so instead of spinning. Also give up after 60s rather than wait forever.
    const ask = (msg, ms) => {
      if (!chrome.runtime?.id) return Promise.resolve({ error: "PBD Reply Assist was updated. Refresh Gmail (Cmd+R) to use it." });
      return Promise.race([
        chrome.runtime.sendMessage(msg).catch(() => ({ error: "PBD Reply Assist was updated. Refresh Gmail (Cmd+R) to use it." })),
        new Promise((r) => setTimeout(() => r({ error: "No answer after a minute. Try Suggest again." }), ms)),
      ]);
    };
    ask({ type: "papers", thread, notes: notes.value }, 10000)
      .then((r) => { if (location.hash === askedFor) renderPapers(r?.papers); });
    const res = await ask({ type: "generate", thread, notes: notes.value }, 60000);
    go.disabled = false;
    if (location.hash !== askedFor) {
      go.textContent = "Suggest replies"; // Andrew moved to another email; these drafts are for the old one
      return;
    }
    go.textContent = "Suggest again";
    if (res?.error) {
      status.innerHTML = "";
      const e = document.createElement("span");
      e.className = "err";
      e.textContent = res.error;
      status.appendChild(e);
      if (res.needsSetup) chrome.runtime.sendMessage({ type: "openOptions" });
      return;
    }
    status.textContent = `Ready in ${(res.ms / 1000).toFixed(1)}s`;
    render(res.options, [thread.subject, ...thread.messages.map((m) => m.body), notes.value].join("\n"));
  });
})();
