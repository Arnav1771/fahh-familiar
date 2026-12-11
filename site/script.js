/* Fahh Familiar landing page.
   1. theme toggle  2. copy buttons  3. the hero: a working sample of the side-bar chat.
   The sample has no model behind it. Every label, command, menu and mode is taken from the
   extension (package.json, src/protocol.ts, src/qol.ts, media/chat.js); anything a model or
   the user's folder would supply is a placeholder in parentheses. */
(function () {
  "use strict";
  var html = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var KEY = "fahh-familiar-theme";

  function store(v) { try { if (v === null) return localStorage.getItem(KEY); localStorage.setItem(KEY, v); } catch (e) { /* storage blocked: carry on */ } return null; }

  /* ── theme ─────────────────────────────────────────────────────────── */
  var themeBtn = document.getElementById("theme");
  var themeIcon = document.getElementById("theme-icon");
  var themeLabel = document.getElementById("theme-label");
  var dark = window.matchMedia("(prefers-color-scheme: dark)");
  function isDark() {
    var a = html.getAttribute("data-theme");
    return a ? a === "dark" : dark.matches;
  }
  function paintTheme() {
    var d = isDark();
    themeIcon.setAttribute("href", d ? "#i-sun" : "#i-moon");
    themeLabel.textContent = d ? "Light" : "Dark";
    themeBtn.setAttribute("aria-label", d ? "Switch to light theme" : "Switch to dark theme");
  }
  themeBtn.addEventListener("click", function () {
    var next = isDark() ? "light" : "dark";
    html.setAttribute("data-theme", next);
    store(next);
    paintTheme();
  });
  if (dark.addEventListener) dark.addEventListener("change", paintTheme);
  paintTheme();

  /* ── copy buttons ──────────────────────────────────────────────────── */
  Array.prototype.forEach.call(document.querySelectorAll("[data-copy]"), function (btn) {
    var target = document.getElementById(btn.getAttribute("data-copy"));
    var label = btn.querySelector(".copy-label");
    var timer;
    function say(text, ok) {
      label.textContent = text;
      btn.classList.toggle("done", !!ok);
      clearTimeout(timer);
      timer = setTimeout(function () { label.textContent = "Copy"; btn.classList.remove("done"); }, 2200);
    }
    function select() {
      var r = document.createRange();
      r.selectNodeContents(target);
      var s = window.getSelection();
      s.removeAllRanges();
      s.addRange(r);
    }
    btn.addEventListener("click", function () {
      var text = target.textContent.trim();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { say("Copied", true); }, function () { select(); say("Selected: press Ctrl+C"); });
      } else {
        select();
        var ok = false;
        try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
        say(ok ? "Copied" : "Selected: press Ctrl+C", ok);
      }
    });
  });

  /* ── the hero sample ───────────────────────────────────────────────── */
  var win = document.getElementById("win");
  if (!win) return;
  var $ = function (id) { return document.getElementById(id); };
  var log = $("log"), input = $("input"), form = $("composer"), sendB = $("send"), stopB = $("stop");
  var modeB = $("mode"), modelB = $("model"), slashBox = $("slash"), modesBox = $("modes-menu");
  var activity = $("activity"), activityText = $("activity-text");
  var edTabs = $("ed-tabs"), edBody = $("ed-body");
  var qp = $("qp"), qpBack = $("qp-back"), qpInput = $("qp-input"), qpList = $("qp-list");
  var statusItem = $("status-item"), statusText = $("status-text");

  // from src/protocol.ts
  var PROVIDERS = [
    { id: "groq", label: "Groq" }, { id: "gemini", label: "Google Gemini" }, { id: "nvidia", label: "NVIDIA NIM" },
    { id: "openrouter", label: "OpenRouter" }, { id: "anthropic", label: "Anthropic" }, { id: "ollama", label: "Ollama (local)" }
  ];
  var MODES = [
    { id: "normal", label: "Normal", desc: "Asks before every edit and every command." },
    { id: "accept-edits", label: "Accept edits", desc: "Edits apply right away; commands still ask." },
    { id: "smart", label: "Smart", desc: "Edits apply; a judge model screens each command." },
    { id: "plan", label: "Plan", desc: "Reads only, then writes a plan for you to approve." },
    { id: "bypass", label: "Bypass", desc: "Asks for nothing. Only deny rules in .fahh/permissions.json still apply.", warn: true }
  ];
  var SLASH = [
    { name: "new", desc: "Start a fresh session" },
    { name: "model", args: "[id]", desc: "Pick or set the model" },
    { name: "provider", args: "[name]", desc: "Switch provider: Groq, Gemini, NVIDIA, OpenRouter, Anthropic, Ollama" },
    { name: "mode", args: "[mode]", desc: "Switch permission mode" },
    { name: "resume", args: "[id]", desc: "Continue a saved session of this folder" },
    { name: "ask", args: "<question>", desc: "Read-only question: nothing is changed" },
    { name: "plan", args: "[prompt]", desc: "Plan mode: research, then write a plan" },
    { name: "copy", desc: "Copy the last reply" },
    { name: "export", desc: "Open the conversation, tool calls included, as Markdown" },
    { name: "compact", desc: "Fold older turns into a summary to free context" },
    { name: "usage", desc: "Model calls, tokens and context used" },
    { name: "permissions", desc: "Auto-approve rules for edits and commands" },
    { name: "clear", desc: "Clear the chat view; the session continues" },
    { name: "keys", desc: "Add or remove a provider's API key" },
    { name: "settings", desc: "Provider, model, keys and the Fahh program path" },
    { name: "help", desc: "Commands and shortcuts" }
  ];
  // from src/qol.ts (SPECIAL)
  var MENTIONS = [
    { label: "@file", desc: "Pick a workspace file" },
    { label: "@folder", desc: "Pick a folder" },
    { label: "@selection", desc: "The selection in the editor, with its path and lines" },
    { label: "@problems", desc: "Errors and warnings VS Code reports now" }
  ];

  var S = { provider: "groq", model: "", mode: "normal", busy: false, waiting: false, tools: 0, t0: 0, turn: 0, plain: 0 };
  var timers = [], ticker = 0, introTimers = [], introOn = false, approvalDone = null, lastFocus = null;

  /* helpers */
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }
  function icon(name, cls) {
    var s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("class", "ic" + (cls ? " " + cls : ""));
    s.setAttribute("aria-hidden", "true");
    var u = document.createElementNS("http://www.w3.org/2000/svg", "use");
    u.setAttribute("href", "#i-" + name);
    s.appendChild(u);
    return s;
  }
  function btn(label, cls, onclick, title) {
    var b = el("button", cls, label);
    b.type = "button";
    if (title) b.title = title;
    b.addEventListener("click", onclick);
    return b;
  }
  function ph(text) { return el("span", "ph", "(" + text + ")"); }
  function nearBottom() { return log.scrollHeight - log.scrollTop - log.clientHeight < 60; }
  function add(node, parent) {
    var stick = nearBottom();
    (parent || log).appendChild(node);
    if (stick) log.scrollTop = log.scrollHeight;
    return node;
  }
  function later(fn, ms) { timers.push(setTimeout(fn, reduce.matches ? 0 : ms)); }
  function cancelTurn() { timers.forEach(clearTimeout); timers = []; }
  function modeOf(id) { for (var i = 0; i < MODES.length; i++) if (MODES[i].id === id) return MODES[i]; return MODES[0]; }
  function provLabel() { for (var i = 0; i < PROVIDERS.length; i++) if (PROVIDERS[i].id === S.provider) return PROVIDERS[i].label; return S.provider; }
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }

  /* composer bar and status bar */
  function paintBar() {
    var m = modeOf(S.mode);
    modeB.replaceChildren(icon(m.warn ? "warn" : "shield"), el("span", "", m.label), icon("chevron", "chev"));
    modeB.classList.toggle("warn", !!m.warn);
    var missing = !S.model;
    modelB.replaceChildren(el("span", "prov", provLabel()), el("span", "sep", "/"), el("span", "mdl", missing ? "choose a model" : S.model));
    modelB.classList.toggle("attention", missing);
    modelB.title = provLabel() + (S.model ? " / " + S.model : "") + ". Click to change (/model, /provider)";
    statusText.textContent = (S.model || "no model") + " · " + m.label;
  }
  function setBusy(b) {
    S.busy = b;
    S.waiting = false;
    sendB.hidden = b;
    stopB.hidden = !b;
    activity.hidden = !b;
    clearInterval(ticker);
    if (b) {
      S.t0 = Date.now();
      S.tools = 0;
      ticker = setInterval(paintActivity, 1000);
      paintActivity();
    }
  }
  function paintActivity() {
    var s = Math.round((Date.now() - S.t0) / 1000);
    activity.classList.toggle("waiting", S.waiting);
    activityText.textContent = (S.waiting ? "Waiting for your answer" : "Working") + " · " + s + "s" + (S.tools ? " · " + plural(S.tools, "tool call") : "");
  }

  /* empty state (media/chat.js renderEmpty) */
  function folderName() { return el("code", "", "your-folder"); }
  function renderEmpty() {
    var old = log.querySelector(".empty");
    if (old) old.remove();
    if (log.querySelector(".msg, .tool, .approval, .card")) return;
    var e = el("section", "empty");
    var hero = e.appendChild(el("div", "e-hero"));
    hero.appendChild(icon("bot"));
    hero.appendChild(el("h3", "", "Fahh Familiar"));
    var p = hero.appendChild(el("p"));
    p.append("Reads, edits and runs things in ", folderName(), ". It shows you every edit and command first, unless you pick a mode that doesn't.");
    e.appendChild(el("div", "label", "Start with"));
    var list = e.appendChild(el("div", "starters"));
    [
      ["Give me a tour of ", "your-folder", ": what it does and where the main code lives"],
      ["Review my uncommitted changes before I commit"],
      ["Check that README.md still matches the code"]
    ].forEach(function (parts) {
      var text = parts.join("");
      var b = btn("", "starter", function () { submit(text); });
      b.appendChild(el("span", "", text));
      b.appendChild(icon("arrow"));
      list.appendChild(b);
    });
    e.appendChild(el("div", "label", "Setup"));
    var dl = e.appendChild(el("div", "setup"));
    function row(k, v, action, attention) {
      var r = dl.appendChild(el("div", "row" + (attention ? " attention" : "")));
      r.appendChild(el("span", "k", k));
      r.appendChild(el("span", "v", v));
      r.appendChild(btn(action[0], "link", action[1]));
    }
    row("Provider", provLabel(), ["Change", function () { openProviders(); }]);
    row("Model", S.model || "not chosen", ["Choose", function () { openModels(); }], !S.model);
    if (S.provider !== "ollama") row("API key", "from the environment", ["Change", function () { openKeysNote(); }]);
    var m = modeOf(S.mode);
    row("Mode", m.label + ": " + m.desc, ["Change", function () { openModes(); }], !!m.warn);
    var hint = e.appendChild(el("p", "hint"));
    var k = function (t) { return el("kbd", "", t); };
    hint.append(k("/"), " commands  ", k("@"), " files, selection, problems  ", k("Enter"), " send  ", k("Shift+Enter"), " new line  ", k("↑"), " earlier prompts  ", k("Ctrl+L"), " in the editor: ask about the selection");
    log.prepend(e);
  }

  /* editor area */
  function tabBar(title, withTools) {
    edTabs.replaceChildren();
    if (!title) return;
    var t = el("div", "ed-tab");
    t.appendChild(icon("file"));
    t.appendChild(el("span", "", title));
    edTabs.appendChild(t);
    if (withTools) {
      var tools = el("div", "ed-tools");
      var acc = el("button", "tool-b");
      acc.type = "button";
      acc.title = "Fahh Familiar: Accept This Edit";
      acc.setAttribute("aria-label", "Accept This Edit");
      acc.appendChild(icon("check"));
      acc.addEventListener("click", function () { if (approvalDone) approvalDone(true, false); });
      var rej = el("button", "tool-b");
      rej.type = "button";
      rej.title = "Fahh Familiar: Reject This Edit";
      rej.setAttribute("aria-label", "Reject This Edit");
      rej.appendChild(icon("close"));
      rej.addEventListener("click", function () { if (approvalDone) approvalDone(false, false); });
      tools.append(acc, rej);
      edTabs.appendChild(tools);
    }
  }
  function showWatermark() {
    tabBar(null);
    var w = el("div", "wm");
    w.appendChild(icon("bot"));
    var dl = el("dl");
    [
      ["Ask Fahh Familiar about this", "Ctrl+L with a selection, or right-click"],
      ["Focus the chat", "Ctrl+L with nothing selected"],
      ["Change model, provider or mode", "click the status bar item"]
    ].forEach(function (r) { dl.append(el("dt", "", r[0]), el("dd", "", r[1])); });
    w.appendChild(dl);
    edBody.replaceChildren(w);
  }
  function showDiff() {
    tabBar("(file): current ↔ proposed (Fahh Familiar)", true);
    var d = el("div", "dif");
    var l = el("div"), r = el("div");
    l.append(el("h4", "", "current"), el("p", "del", "(old text)"), el("p", "", "(the rest of the file)"));
    r.append(el("h4", "", "proposed"), el("p", "ins", "(new text)"), el("p", "", "(the rest of the file)"));
    d.append(l, r);
    edBody.replaceChildren(d);
  }
  function showFile() {
    tabBar("(file)");
    edBody.replaceChildren(el("div", "opened", "(the file opens here)"));
  }

  /* turns */
  function clearEmpty() { var e = log.querySelector(".empty"); if (e) e.remove(); }
  function addUser(text, tag) {
    clearEmpty();
    var u = add(el("div", "msg user"));
    if (tag) u.appendChild(el("span", "tag", tag));
    u.appendChild(el("div", "text", text));
  }
  function addReply() {
    var m = add(el("div", "msg assistant"));
    m.appendChild(el("div", "ph", "(the model's reply streams here)"));
  }
  function addTool(name, arg) {
    S.tools++;
    paintActivity();
    var d = add(el("details", "tool running"));
    var s = d.appendChild(el("summary"));
    s.append(el("span", "dot"), el("span", "tname", name), el("span", "targ", arg));
    var b = d.appendChild(el("div", "tbody"));
    b.append(el("div", "tlabel", "Input"), el("pre", "", "(the tool's input)"), el("div", "tlabel", "Output"), el("pre", "", "(the tool's output)"));
    return d;
  }
  function finishTool(d) { d.classList.remove("running"); d.classList.add("ok"); }
  function addFileChip() {
    var prev = log.lastElementChild;
    var row = prev && prev.classList.contains("files") ? prev : add(el("div", "files"));
    var b = btn("", "file-chip", showFile, "Open (file)");
    b.append(icon("file"), el("span", "", "(file)"));
    row.appendChild(b);
  }
  function endTurn(changed) {
    add(el("div", "done", "Done · (n) steps" + (changed ? " · 1 file changed" : "") + " · (n)s"));
    setBusy(false);
    if (changed) {
      var r = add(el("div", "undo-row"));
      r.appendChild(btn("Undo this turn", "link", function () {
        r.replaceChildren(el("span", "", "Undone: (file) restored."));
        showWatermark();
      }, "Restore: (file)"));
    }
  }

  function approval(kind, next) {
    S.waiting = true;
    paintActivity();
    var card = add(el("div", "approval"));
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", "Approval needed");
    var head = card.appendChild(el("div", "ap-head"));
    head.appendChild(icon("shield"));
    head.appendChild(el("span", "", kind === "edit" ? "Edit (path)" : "Run a command in (your-folder)"));
    var cmdBox = null, pre;
    if (kind === "edit") {
      card.appendChild(btn("(path)", "path", showFile));
      pre = card.appendChild(el("pre", "diff"));
      pre.appendChild(el("div", "del", "- (old text)"));
      pre.appendChild(el("div", "ins", "+ (new text)"));
    } else {
      pre = card.appendChild(el("pre", "cmd", "$ (the command)"));
    }
    var row = card.appendChild(el("div", "ap-actions"));
    var finish = function (allow, always, edited) {
      approvalDone = null;
      S.waiting = false;
      paintActivity();
      card.classList.add(allow ? "allowed" : "denied");
      row.replaceWith(el("div", "ap-answer", allow ? (always ? "Allowed, and remembered" : edited ? "Allowed with your edit" : "Allowed") : "Denied"));
      if (kind === "edit") showWatermark();
      next(allow);
      input.focus({ preventScroll: true });
    };
    approvalDone = finish;
    var yes = row.appendChild(btn("Allow", "b1", function () { finish(true, false, !!cmdBox); }));
    row.appendChild(btn("Always", "b2", function () { finish(true, true); }, "Allow, and remember this rule in your own app data"));
    if (kind === "run") {
      var edit = row.appendChild(btn("Edit", "b2", function () {
        cmdBox = el("textarea", "cmd-edit");
        cmdBox.value = "(the command)";
        cmdBox.rows = 2;
        cmdBox.setAttribute("aria-label", "Command to run");
        pre.replaceWith(cmdBox);
        yes.textContent = "Run edited";
        edit.remove();
        cmdBox.focus();
      }));
    }
    row.appendChild(btn("Deny", "b2", function () { finish(false, false); }));
    if (kind === "edit") row.appendChild(btn("Open diff", "b2", showDiff, "Compare the file with the proposed version in VS Code's diff editor; Accept or Reject from its title bar"));
    yes.focus({ preventScroll: true });
    log.scrollTop = log.scrollHeight;
  }

  function planCard() {
    var c = add(el("div", "card"));
    c.appendChild(el("div", "card-title", "Plan ready"));
    var det = c.appendChild(el("details"));
    det.appendChild(el("summary", "", "(plan path)"));
    det.appendChild(el("div", "ph", "(the plan's Markdown appears here)"));
    var row = c.appendChild(el("div", "ap-actions"));
    row.appendChild(btn("Implement it", "b1", function () { S.mode = "normal"; paintBar(); runTurn("Implement the approved plan in (plan path), step by step."); }));
    row.appendChild(btn("Open plan", "b2", showFile));
  }

  function runTurn(text, tag) {
    if (S.busy) return;
    var mode = tag === "plan" ? "plan" : S.mode;
    addUser(text, tag || (S.mode !== "normal" ? S.mode : ""));
    setBusy(true);
    log.scrollTop = log.scrollHeight;
    var readonly = tag === "ask";
    var tool;
    later(function () { addReply(); }, 500);
    later(function () { tool = addTool("read_file", "(path)"); }, 1000);
    later(function () {
      finishTool(tool);
      if (readonly) return endTurn(false);
      if (mode === "plan") { planCard(); return endTurn(false); }
      var wantsRun = /\b(run|test|command)\b/i.test(text);
      var kind = wantsRun ? "run" : "edit";
      var after = function (allowed) {
        later(function () {
          if (allowed && kind === "edit") addFileChip();
          endTurn(allowed && kind === "edit");
        }, 250);
      };
      if (mode === "normal") {
        var t2 = addTool(kind === "edit" ? "edit_file" : "run_command", kind === "edit" ? "(path)" : "(the command)");
        approval(kind, function (allowed) { if (allowed) finishTool(t2); else t2.classList.remove("running"); after(allowed); });
      } else if (kind === "run" && mode === "accept-edits") {
        var t3 = addTool("run_command", "(the command)");
        approval("run", function (allowed) { if (allowed) finishTool(t3); after(allowed); });
      } else {
        var t4 = addTool(kind === "edit" ? "edit_file" : "run_command", kind === "edit" ? "(path)" : "(the command)");
        later(function () { finishTool(t4); after(true); }, 500);
      }
    }, 1500);
  }

  function note(text) { add(el("div", "line", text)); }
  function reset(keepNote) {
    cancelTurn();
    approvalDone = null;
    log.replaceChildren();
    setBusy(false);
    showWatermark();
    renderEmpty();
    if (keepNote) note(keepNote);
  }

  function help() {
    clearEmpty();
    var c = add(el("div", "card"));
    c.appendChild(el("div", "card-title", "Commands"));
    var t = c.appendChild(el("div", "help-list"));
    SLASH.forEach(function (s) {
      var r = el("button", "help-row");
      r.type = "button";
      r.addEventListener("click", function () { input.value = "/" + s.name + (s.args ? " " : ""); input.focus(); updatePopup(); });
      r.append(el("code", "", "/" + s.name + (s.args ? " " + s.args : "")), el("span", "", s.desc));
      t.appendChild(r);
    });
    c.appendChild(el("div", "card-title", "Keys"));
    var k = c.appendChild(el("p", "hint"));
    var kb = function (x) { return el("kbd", "", x); };
    k.append(kb("Enter"), " send  ", kb("Shift+Enter"), " new line  ", kb("↑ ↓"), " move in a menu, or earlier prompts at the start of the box  ", kb("Tab"), " complete  ", kb("Esc"), " close  ", kb("@"), " mention a file, folder, the selection or the problems  ", kb("Ctrl+L"), " in the editor: ask about the selection");
  }

  /* sending: slash commands run here, anything else is a turn */
  function submit(raw) {
    var text = raw.trim();
    if (!text) return;
    if (S.busy && text.charAt(0) !== "/") return;
    stopIntro();
    input.value = "";
    hidePopup();
    grow();
    var m = /^\/(\S+)\s*([\s\S]*)$/.exec(text);
    if (!m) return runTurn(text);
    var name = m[1], arg = m[2].trim();
    var known = SLASH.some(function (c) { return c.name === name; });
    if (!known) { clearEmpty(); return note("Unknown command /" + name + ". Type /help for the list."); }
    switch (name) {
      case "new": return reset();
      case "clear": return reset("View cleared. The session continues; /new starts a fresh one.");
      case "help": return help();
      case "mode":
        if (arg && MODES.some(function (x) { return x.id === arg; })) { S.mode = arg; paintBar(); clearEmpty(); return note("Mode: " + modeOf(arg).label); }
        return openModes();
      case "model":
        if (arg) { S.model = arg; paintBar(); renderEmpty(); return; }
        return openModels();
      case "provider": return openProviders();
      case "permissions": return openRules();
      case "ask": return arg ? runTurn(arg, "ask") : note("/ask needs a question.");
      case "plan": return runTurn(arg || "(your prompt)", "plan");
      default:
        clearEmpty();
        return note("/" + name + " is handled by the extension; this sample does not run it. In the extension: " + SLASH.filter(function (c) { return c.name === name; })[0].desc + ".");
    }
  }

  function grow() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 160) + "px";
  }

  /* popup: / commands and @ mentions */
  var items = [], idx = 0, kind = "slash";
  function mentionAt() {
    var pos = input.selectionStart;
    if (pos !== input.selectionEnd) return null;
    var m = /(^|\s)@([^\s"@]*)$/.exec(input.value.slice(0, pos));
    return m ? { q: m[2], start: pos - m[2].length - 1, end: pos } : null;
  }
  function filterSlash(q) {
    q = q.toLowerCase();
    var starts = SLASH.filter(function (c) { return c.name.indexOf(q) === 0; });
    var has = SLASH.filter(function (c) { return c.name.indexOf(q) !== 0 && (c.name.indexOf(q) >= 0 || c.desc.toLowerCase().indexOf(q) >= 0); });
    return starts.concat(has);
  }
  function hidePopup() {
    slashBox.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }
  function updatePopup() {
    var m = /^\/(\S*)$/.exec(input.value);
    if (m) { kind = "slash"; items = filterSlash(m[1]); return drawPopup(); }
    var at = mentionAt();
    if (at) {
      kind = "mention";
      items = MENTIONS.filter(function (o) { return o.label.slice(1).indexOf(at.q.toLowerCase()) === 0; });
      return drawPopup();
    }
    items = [];
    hidePopup();
  }
  function drawPopup() {
    if (!items.length) return hidePopup();
    idx = Math.max(0, Math.min(idx, items.length - 1));
    slashBox.replaceChildren();
    items.forEach(function (c, i) {
      var o = el("div", "opt");
      o.id = "slash-" + i;
      o.setAttribute("role", "option");
      o.setAttribute("aria-selected", String(i === idx));
      if (kind === "slash") o.append(el("span", "name", "/" + c.name), el("span", "args", c.args || ""), el("span", "desc", c.desc));
      else o.append(el("span", "name", c.label), el("span", "desc", c.desc));
      o.addEventListener("mousedown", function (e) { e.preventDefault(); });
      o.addEventListener("click", function () { choose(i, false); });
      o.addEventListener("mousemove", function () { if (idx !== i) { idx = i; drawPopup(); } });
      slashBox.appendChild(o);
    });
    slashBox.hidden = false;
    input.setAttribute("aria-expanded", "true");
    input.setAttribute("aria-activedescendant", "slash-" + idx);
    var cur = slashBox.children[idx];
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest" });
  }
  function choose(i, complete) {
    var c = items[i];
    if (!c) return;
    if (kind === "mention") {
      var at = mentionAt();
      if (at) input.value = input.value.slice(0, at.start) + c.label + " " + input.value.slice(at.end);
      hidePopup();
      input.focus();
      return grow();
    }
    if (complete || (c.args && c.args.charAt(0) === "<")) {
      input.value = "/" + c.name + (c.args ? " " : "");
      hidePopup();
      input.focus();
      grow();
    } else submit("/" + c.name);
  }
  input.addEventListener("input", function () { idx = 0; updatePopup(); grow(); });
  input.addEventListener("keydown", function (e) {
    if (!slashBox.hidden) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        idx = (idx + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length;
        return drawPopup();
      }
      if (e.key === "Tab") { e.preventDefault(); return choose(idx, true); }
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); return choose(idx, false); }
      if (e.key === "Escape") { e.preventDefault(); return hidePopup(); }
    }
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(input.value); }
  });
  input.addEventListener("blur", function () { setTimeout(hidePopup, 120); });
  form.addEventListener("submit", function (e) { e.preventDefault(); submit(input.value); });
  stopB.addEventListener("click", function () {
    cancelTurn();
    approvalDone = null;
    setBusy(false);
    note("Stopped. The session is saved; your next message continues it.");
  });

  /* mode menu */
  function openModes() {
    stopIntro();
    modesBox.replaceChildren();
    MODES.forEach(function (m) {
      var o = el("div", "opt" + (m.warn ? " warn" : ""));
      o.setAttribute("role", "option");
      o.tabIndex = -1;
      o.dataset.id = m.id;
      o.setAttribute("aria-selected", String(m.id === S.mode));
      var top = o.appendChild(el("div", "top"));
      top.appendChild(el("span", "name", m.label));
      if (m.id === S.mode) top.appendChild(icon("check"));
      o.appendChild(el("div", "desc", m.desc));
      o.addEventListener("click", function () { pickMode(m.id); });
      modesBox.appendChild(o);
    });
    modesBox.hidden = false;
    modeB.setAttribute("aria-expanded", "true");
    (modesBox.querySelector('[aria-selected="true"]') || modesBox.firstElementChild).focus();
  }
  function closeModes(refocus) {
    if (modesBox.hidden) return;
    modesBox.hidden = true;
    modeB.setAttribute("aria-expanded", "false");
    if (refocus) modeB.focus();
  }
  function pickMode(id) {
    S.mode = id;
    paintBar();
    closeModes(false);
    renderEmpty();
    input.focus({ preventScroll: true });
  }
  modesBox.addEventListener("keydown", function (e) {
    var opts = Array.prototype.slice.call(modesBox.children);
    var i = opts.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); opts[(i + (e.key === "ArrowDown" ? 1 : opts.length - 1)) % opts.length].focus(); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (i >= 0) pickMode(opts[i].dataset.id); }
    else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); closeModes(true); }
  });
  modeB.addEventListener("click", function () { if (modesBox.hidden) openModes(); else closeModes(true); });
  document.addEventListener("mousedown", function (e) {
    if (!modesBox.hidden && !modesBox.contains(e.target) && !modeB.contains(e.target)) closeModes(false);
  });

  /* quick pick (the editor's command-palette style list) */
  var qpItems = [], qpIdx = 0, qpCfg = null;
  function qpShown() { return !qp.hidden; }
  function qpClose() {
    qp.hidden = true;
    qpBack.hidden = true;
    qpCfg = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  function qpOpen(cfg) {
    stopIntro();
    lastFocus = document.activeElement;
    qpCfg = cfg;
    qpInput.value = "";
    qpInput.placeholder = cfg.placeholder || "";
    qpInput.setAttribute("aria-label", cfg.placeholder || "Filter");
    qp.hidden = false;
    qpBack.hidden = false;
    // keep the list in view when the top of the window has scrolled away
    var wr = win.getBoundingClientRect();
    qp.style.top = Math.max(34, Math.min(70 - wr.top, wr.height - 300)) + "px";
    qpIdx = 0;
    qpDraw();
    qpInput.focus({ preventScroll: true });
  }
  function qpDraw() {
    var q = qpInput.value.trim().toLowerCase();
    qpItems = [];
    if (qpCfg.typed && qpInput.value.trim()) qpItems.push({ label: 'Use "' + qpInput.value.trim() + '"', icon: "arrow", value: qpInput.value.trim(), typed: true });
    qpCfg.items.forEach(function (it) {
      if (it.sep || !q || (it.label + " " + (it.desc || "")).toLowerCase().indexOf(q) >= 0) qpItems.push(it);
    });
    var pick = qpItems.filter(function (i) { return !i.sep; });
    if (qpIdx >= pick.length) qpIdx = Math.max(0, pick.length - 1);
    qpList.replaceChildren();
    var n = -1;
    qpItems.forEach(function (it) {
      if (it.sep) { qpList.appendChild(el("div", "qsep", it.label)); return; }
      n++;
      var o = el("div", "qi" + (n === qpIdx ? " sel" : "") + (it.off ? " off" : ""));
      o.setAttribute("role", "option");
      o.dataset.n = String(n);
      if (it.icon) o.appendChild(icon(it.icon));
      o.appendChild(el("span", "", it.label));
      if (it.desc) o.appendChild(el("span", "d", it.desc));
      var mine = n;
      o.addEventListener("mousedown", function (e) { e.preventDefault(); });
      o.addEventListener("click", function () { qpIdx = mine; qpPick(); });
      qpList.appendChild(o);
    });
    var cur = qpList.querySelector(".sel");
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest" });
  }
  function qpPick() {
    var pick = qpItems.filter(function (i) { return !i.sep; });
    var it = pick[qpIdx];
    if (!it || it.off) return;
    var cfg = qpCfg;
    qpClose();
    cfg.onPick(it);
  }
  qpInput.addEventListener("input", function () { qpIdx = 0; qpDraw(); });
  qpInput.addEventListener("keydown", function (e) {
    var pick = qpItems.filter(function (i) { return !i.sep; });
    if (e.key === "ArrowDown" && pick.length) { e.preventDefault(); qpIdx = (qpIdx + 1) % pick.length; qpDraw(); }
    else if (e.key === "ArrowUp" && pick.length) { e.preventDefault(); qpIdx = (qpIdx + pick.length - 1) % pick.length; qpDraw(); }
    else if (e.key === "Enter") { e.preventDefault(); qpPick(); }
    else if (e.key === "Escape") { e.preventDefault(); qpClose(); }
    else if (e.key === "Tab") { qpClose(); }
  });
  qpBack.addEventListener("mousedown", function () { qpClose(); });

  function openModels() {
    qpOpen({
      placeholder: "Loading the models your key can use… or type a model id",
      typed: true,
      items: [
        { label: "Change provider…", desc: provLabel(), icon: "arrow-swap", value: "\0provider" },
        { sep: true, label: "Models" },
        { label: "(the models your key can use are listed here)", off: true }
      ],
      onPick: function (it) {
        if (it.value === "\0provider") return openProviders();
        S.model = it.value;
        paintBar();
        renderEmpty();
      }
    });
  }
  function openProviders() {
    qpOpen({
      placeholder: "Provider",
      items: PROVIDERS.map(function (p) { return { label: p.label, desc: p.id === S.provider ? "current" : "", value: p.id }; }),
      onPick: function (it) { S.provider = it.value; paintBar(); renderEmpty(); }
    });
  }
  function openRules() {
    qpOpen({
      placeholder: "Auto-approve rules",
      items: [
        { label: "Reads and searches", desc: "Always allowed" },
        { label: "Edits", desc: "Ask first" },
        { label: "Commands", desc: "Ask first" },
        { label: "Open in Settings" }
      ],
      onPick: function () { clearEmpty(); note("(the rule changes here; this sample keeps them as they are)"); }
    });
  }
  function openKeysNote() { clearEmpty(); note("(API keys are added in VS Code's secret storage; this sample has none)"); }
  function openStatusMenu() {
    qpOpen({
      placeholder: "Fahh Familiar",
      items: [
        { label: "Change model…", icon: "arrow-swap", value: "model" },
        { label: "Change provider…", icon: "arrow-swap", value: "provider" },
        { label: "Change mode…", icon: "shield", value: "mode" },
        { label: "Auto-approve rules…", value: "rules" },
        { label: "Open chat", value: "chat" }
      ],
      onPick: function (it) {
        if (it.value === "model") openModels();
        else if (it.value === "provider") openProviders();
        else if (it.value === "mode") openModes();
        else if (it.value === "rules") openRules();
        else input.focus();
      }
    });
  }
  function openMore() {
    qpOpen({
      placeholder: "More actions",
      items: [
        { label: "Choose Model", value: "model" },
        { label: "Manage API Keys", value: "keys" },
        { label: "Export Chat to Markdown", value: "export" },
        { label: "Auto-approve Rules", value: "rules" }
      ],
      onPick: function (it) {
        if (it.value === "model") openModels();
        else if (it.value === "rules") openRules();
        else { clearEmpty(); note("(" + it.label + " runs in the extension; this sample does not)"); }
      }
    });
  }
  function openSettings() {
    qpOpen({
      placeholder: "Fahh Familiar settings",
      items: [
        { label: "Provider and model…", value: "model" },
        { label: "API keys…", value: "keys" },
        { label: "Auto-approve rules…", value: "rules" },
        { label: "Fahh program path", desc: "(path to Fahh Editor)", value: "binary" },
        { label: "All Fahh Familiar settings", value: "all" }
      ],
      onPick: function (it) {
        if (it.value === "model") openModels();
        else if (it.value === "rules") openRules();
        else { clearEmpty(); note("(" + it.label + " opens in VS Code; this sample does not)"); }
      }
    });
  }
  function openResume() {
    qpOpen({
      placeholder: "Resume a session",
      items: [{ label: "(saved sessions of this folder are listed here)", off: true }],
      onPick: function () {}
    });
  }

  modelB.addEventListener("click", openModels);
  statusItem.addEventListener("click", openStatusMenu);
  $("t-new").addEventListener("click", function () { stopIntro(); reset(); });
  $("t-resume").addEventListener("click", openResume);
  $("t-settings").addEventListener("click", openSettings);
  $("t-more").addEventListener("click", openMore);

  /* the entrance: types "/", "@" into the box once, to show the menus. Any touch of the window stops it. */
  function stopIntro() {
    introTimers.forEach(clearTimeout);
    introTimers = [];
    if (introOn) {
      introOn = false;
      document.querySelector(".box").classList.remove("demo");
      input.value = "";
      hidePopup();
      grow();
    }
  }
  function playIntro() {
    stopIntro();
    if (reduce.matches) return;
    var frames = [["/", 700], ["/m", 450], ["/mo", 1300], ["", 300], ["@", 500], ["@p", 1300], ["", 400]];
    var t = 400;
    introOn = true;
    document.querySelector(".box").classList.add("demo");
    frames.forEach(function (f, i) {
      introTimers.push(setTimeout(function () {
        input.value = f[0];
        idx = 0;
        if (f[0] === "@" || f[0] === "@p") { input.setSelectionRange(f[0].length, f[0].length); }
        updatePopupIntro();
        if (i === frames.length - 1) stopIntro();
      }, t));
      t += f[1];
    });
  }
  function updatePopupIntro() {
    var v = input.value;
    var m = /^\/(\S*)$/.exec(v);
    if (m) { kind = "slash"; items = filterSlash(m[1]); return drawPopup(); }
    var a = /^@(\S*)$/.exec(v);
    if (a) { kind = "mention"; items = MENTIONS.filter(function (o) { return o.label.slice(1).indexOf(a[1]) === 0; }); return drawPopup(); }
    items = [];
    hidePopup();
  }
  win.addEventListener("pointerdown", stopIntro);
  win.addEventListener("keydown", stopIntro);
  win.addEventListener("focusin", function (e) { if (e.target === input) stopIntro(); });

  var replay = $("replay"), replayLabel = $("replay-label");
  function paintReplay() { replayLabel.textContent = reduce.matches ? "Reset sample" : "Replay"; }
  replay.addEventListener("click", function () {
    stopIntro();
    qpClose();
    closeModes(false);
    S.provider = "groq"; S.model = ""; S.mode = "normal";
    paintBar();
    reset();
    playIntro();
  });
  if (reduce.addEventListener) reduce.addEventListener("change", paintReplay);
  paintReplay();

  paintBar();
  showWatermark();
  renderEmpty();
  grow();

  if ("IntersectionObserver" in window && !reduce.matches) {
    var seen = false;
    var io = new IntersectionObserver(function (entries) {
      if (!seen && entries[0].isIntersecting && entries[0].intersectionRatio >= 0.35) { seen = true; io.disconnect(); playIntro(); }
    }, { threshold: [0.35] });
    io.observe(win);
  }
})();
