"use strict";
(function () {
  var LS_HISTORY = "jsonFormatter.history.v1";
  var LS_STATE = "jsonFormatter.state.v1";
  var MAX_HISTORY = 15;
  var MAX_TREE_DEPTH = 100;

  var inputEl = document.getElementById("input");
  var outputEl = document.getElementById("output");
  var errorBox = document.getElementById("errorBox");
  var errorContext = document.getElementById("errorContext");
  var badge = document.getElementById("validBadge");
  var statsEl = document.getElementById("stats");
  var indentEl = document.getElementById("indentSelect");
  var sortEl = document.getElementById("sortKeys");
  var treeEl = document.getElementById("tree");
  var treeWrap = document.getElementById("treeWrap");
  var searchEl = document.getElementById("searchInput");
  var searchCount = document.getElementById("searchCount");
  var pathEl = document.getElementById("pathInput");
  var queryMsg = document.getElementById("queryMsg");
  var queryResult = document.getElementById("queryResult");
  var historyEl = document.getElementById("historyList");
  var toastEl = document.getElementById("toast");

  var SAMPLES = {
    user: {
      name: "Mithaighar Toufiq", role: "Founder", city: "Tadipatri",
      skills: ["JavaScript", "Python", "React"],
      address: { state: "Andhra Pradesh", country: "India", pin: 515411 },
      active: true, projects: 168, mentor: null
    },
    api: {
      status: "success", page: 1, total: 3,
      items: [
        { id: 101, title: "Regex Playground Pro", price: 0, tags: ["tool", "advanced"] },
        { id: 102, title: "JSON Formatter Pro", price: 0, tags: ["tool", "data"] },
        { id: 103, title: "Color Palette Studio", price: 0, tags: ["design", "advanced"] }
      ]
    },
    config: {
      app: { name: "TOUSI", version: "1.0.0", debug: false },
      server: { host: "localhost", port: 8080, ssl: true },
      features: { chat: true, voice: true, beta: false },
      limits: { maxUsers: 1000, timeoutMs: 30000 }
    },
    broken: "{\n  \"name\": \"TOUSI\",\n  \"version\": 1,\n  \"features\": [\"chat\", \"voice\",]\n}"
  };

  var parsedValue = undefined;
  var hasParsed = false;
  var outputText = "";

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  var toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 2200);
  }
  function copyText(text, label) {
    function done() { toast(label + " copied"); }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); }
      catch (e) { toast("Copy failed - select and copy manually"); }
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else { fallback(); }
  }

  function sortDeep(value) {
    if (Array.isArray(value)) return value.map(sortDeep);
    if (value && typeof value === "object") {
      var out = {};
      Object.keys(value).sort().forEach(function (k) { out[k] = sortDeep(value[k]); });
      return out;
    }
    return value;
  }
  function indentValue() {
    return indentEl.value === "tab" ? "\t" : parseInt(indentEl.value, 10);
  }
  function formatValue(value, minify) {
    var v = sortEl.checked ? sortDeep(value) : value;
    return minify ? JSON.stringify(v) : JSON.stringify(v, null, indentValue());
  }

  function highlightJson(text) {
    var tokenRe = /("(?:\\u[0-9a-fA-F]{4}|\\.|[^"\\])*")(\s*:)?|\b(true|false)\b|\bnull\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
    var html = "";
    var last = 0;
    var m;
    while ((m = tokenRe.exec(text)) !== null) {
      html += esc(text.slice(last, m.index));
      if (m[1] !== undefined) {
        if (m[2]) html += "<span class=\"k\">" + esc(m[1]) + "</span>" + esc(m[2]);
        else html += "<span class=\"s\">" + esc(m[1]) + "</span>";
      } else if (m[3] !== undefined || m[0] === "null") {
        html += "<span class=\"b\">" + esc(m[0]) + "</span>";
      } else {
        html += "<span class=\"n\">" + esc(m[0]) + "</span>";
      }
      last = m.index + m[0].length;
    }
    html += esc(text.slice(last));
    return html;
  }

  function computeStats(value, rawText) {
    var s = { keys: 0, objects: 0, arrays: 0, strings: 0, numbers: 0, booleans: 0, nulls: 0, depth: 0 };
    function walk(v, depth) {
      if (depth > s.depth) s.depth = depth;
      if (Array.isArray(v)) {
        s.arrays++;
        v.forEach(function (item) { walk(item, depth + 1); });
      } else if (v && typeof v === "object") {
        s.objects++;
        Object.keys(v).forEach(function (k) { s.keys++; walk(v[k], depth + 1); });
      } else if (typeof v === "string") s.strings++;
      else if (typeof v === "number") s.numbers++;
      else if (typeof v === "boolean") s.booleans++;
      else if (v === null) s.nulls++;
    }
    walk(value, 1);
    var bytes = 0;
    try { bytes = new Blob([rawText]).size; } catch (e) { bytes = rawText.length; }
    return [
      ["Total keys", s.keys], ["Max depth", s.depth], ["Size (bytes)", bytes],
      ["Objects", s.objects], ["Arrays", s.arrays], ["Strings", s.strings],
      ["Numbers", s.numbers], ["Booleans", s.booleans], ["Nulls", s.nulls]
    ];
  }
  function renderStats(value, rawText) {
    statsEl.innerHTML = computeStats(value, rawText).map(function (pair) {
      return "<div class=\"stat\"><div class=\"num\">" + pair[1] + "</div>" +
        "<div class=\"lbl\">" + esc(pair[0]) + "</div></div>";
    }).join("");
  }

  function valuePreview(v) {
    if (v === null) return "<span class=\"nullv\">null</span>";
    if (typeof v === "string") return "<span class=\"str\">" + esc(JSON.stringify(v)) + "</span>";
    if (typeof v === "number") return "<span class=\"num\">" + esc(String(v)) + "</span>";
    if (typeof v === "boolean") return "<span class=\"bool\">" + String(v) + "</span>";
    return "";
  }
  function buildTree(value, keyLabel, depth) {
    var keyHtml = keyLabel === null ? "" : "<span class=\"key\">" + esc(keyLabel) + "</span>: ";
    var searchText = (keyLabel === null ? "" : String(keyLabel)) + " " +
      (value === null || typeof value !== "object" ? String(value) : "");
    if (value && typeof value === "object") {
      var isArr = Array.isArray(value);
      var keys = isArr ? value.map(function (_, i) { return i; }) : Object.keys(value);
      var meta = isArr ? "Array [" + value.length + " items]" : "Object {" + keys.length + " keys}";
      if (depth >= MAX_TREE_DEPTH) {
        return "<div class=\"leaf\" data-search=\"" + esc(searchText.toLowerCase()) + "\">" + keyHtml +
          "<span class=\"meta\">" + meta + " (too deep to expand)</span></div>";
      }
      var children = keys.map(function (k) {
        return buildTree(value[k], isArr ? "[" + k + "]" : k, depth + 1);
      }).join("");
      var open = depth < 2 ? " open" : "";
      return "<details" + open + "><summary data-search=\"" + esc(searchText.toLowerCase()) + "\">" +
        keyHtml + "<span class=\"meta\">" + meta + "</span></summary>" + children + "</details>";
    }
    return "<div class=\"leaf\" data-search=\"" + esc(searchText.toLowerCase()) + "\">" +
      keyHtml + valuePreview(value) + "</div>";
  }
  function renderTree() {
    if (!hasParsed) {
      treeEl.innerHTML = "<p class=\"none\">Valid JSON will appear here as a collapsible tree.</p>";
      return;
    }
    treeEl.innerHTML = buildTree(parsedValue, null, 0);
    applySearch();
  }
  function applySearch() {
    var q = searchEl.value.trim().toLowerCase();
    var nodes = treeEl.querySelectorAll("[data-search]");
    var hits = 0;
    nodes.forEach(function (node) {
      var match = q !== "" && node.getAttribute("data-search").indexOf(q) !== -1;
      node.classList.toggle("hit", match);
      if (match) {
        hits++;
        var parent = node.parentElement;
        while (parent && parent !== treeEl) {
          if (parent.tagName === "DETAILS") parent.open = true;
          parent = parent.parentElement;
        }
      }
    });
    searchCount.textContent = q === "" ? "" :
      hits + (hits === 1 ? " match" : " matches") + " for \"" + searchEl.value.trim() + "\"";
  }

  function describeError(err, text) {
    var msg = err && err.message ? err.message : String(err);
    var posMatch = /position\s+(\d+)/i.exec(msg);
    var lineColMatch = /line\s+(\d+)\s+column\s+(\d+)/i.exec(msg);
    var line = null, col = null, pos = null;
    if (posMatch) {
      pos = parseInt(posMatch[1], 10);
      var before = text.slice(0, pos);
      line = before.split("\n").length;
      col = pos - before.lastIndexOf("\n");
    } else if (lineColMatch) {
      line = parseInt(lineColMatch[1], 10);
      col = parseInt(lineColMatch[2], 10);
    }
    return { message: msg, line: line, col: col, pos: pos };
  }

  // Fallback error locator: some engines omit the position in JSON.parse
  // error messages, so scan the text with a small strict JSON parser and
  // report where it first fails.
  function findJsonError(text) {
    var i = 0;
    var n = text.length;
    function fail(pos) { var e = new Error("json-scan"); e.pos = pos; throw e; }
    function ws() { while (i < n && " \t\n\r".indexOf(text.charAt(i)) !== -1) i++; }
    function parseString() {
      i++; // opening quote
      while (i < n) {
        var ch = text.charAt(i);
        if (ch === '"') { i++; return; }
        if (ch === "\\") {
          var esc = text.charAt(i + 1);
          if ('"\\/bfnrt'.indexOf(esc) !== -1) { i += 2; continue; }
          if (esc === "u" && /^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) { i += 6; continue; }
          fail(i);
        }
        if (ch < " ") fail(i); // unescaped control character
        i++;
      }
      fail(n);
    }
    function parseNumber() {
      var start = i;
      if (text.charAt(i) === "-") i++;
      if (text.charAt(i) === "0") i++;
      else if (/[1-9]/.test(text.charAt(i))) { while (/[0-9]/.test(text.charAt(i))) i++; }
      else fail(start);
      if (text.charAt(i) === ".") {
        i++;
        if (!/[0-9]/.test(text.charAt(i))) fail(i);
        while (/[0-9]/.test(text.charAt(i))) i++;
      }
      if (text.charAt(i) === "e" || text.charAt(i) === "E") {
        i++;
        if (text.charAt(i) === "+" || text.charAt(i) === "-") i++;
        if (!/[0-9]/.test(text.charAt(i))) fail(i);
        while (/[0-9]/.test(text.charAt(i))) i++;
      }
    }
    function parseValue(depth) {
      if (depth > 500) fail(i);
      ws();
      if (i >= n) fail(n);
      var ch = text.charAt(i);
      if (ch === "{") {
        i++; ws();
        if (text.charAt(i) === "}") { i++; return; }
        while (true) {
          ws();
          if (text.charAt(i) !== '"') fail(i);
          parseString(); ws();
          if (text.charAt(i) !== ":") fail(i);
          i++;
          parseValue(depth + 1); ws();
          if (text.charAt(i) === ",") { i++; continue; }
          if (text.charAt(i) === "}") { i++; return; }
          fail(i);
        }
      }
      if (ch === "[") {
        i++; ws();
        if (text.charAt(i) === "]") { i++; return; }
        while (true) {
          parseValue(depth + 1); ws();
          if (text.charAt(i) === ",") { i++; continue; }
          if (text.charAt(i) === "]") { i++; return; }
          fail(i);
        }
      }
      if (ch === '"') { parseString(); return; }
      if (ch === "-" || /[0-9]/.test(ch)) { parseNumber(); return; }
      if (text.slice(i, i + 4) === "true") { i += 4; return; }
      if (text.slice(i, i + 5) === "false") { i += 5; return; }
      if (text.slice(i, i + 4) === "null") { i += 4; return; }
      fail(i);
    }
    try {
      parseValue(0);
      ws();
      if (i < n) return i; // trailing content
      return null;
    } catch (e) {
      return typeof e.pos === "number" ? Math.min(e.pos, n) : null;
    }
  }

  function parseInput() {
    var text = inputEl.value;
    if (text.trim() === "") {
      hasParsed = false; parsedValue = undefined;
      badge.className = "badge neutral"; badge.textContent = "Waiting for input";
      errorBox.hidden = true; errorContext.hidden = true;
      return { ok: false, empty: true };
    }
    try {
      parsedValue = JSON.parse(text);
      hasParsed = true;
      badge.className = "badge valid"; badge.textContent = "Valid JSON";
      errorBox.hidden = true; errorContext.hidden = true;
      return { ok: true, value: parsedValue };
    } catch (err) {
      hasParsed = false; parsedValue = undefined;
      var info = describeError(err, text);
      if (!info.line) {
        var foundPos = findJsonError(text);
        if (foundPos !== null) {
          var beforeText = text.slice(0, foundPos);
          info.pos = foundPos;
          info.line = beforeText.split("\n").length;
          info.col = foundPos - beforeText.lastIndexOf("\n");
        }
      }
      badge.className = "badge invalid"; badge.textContent = "Invalid JSON";
      var shortMsg = info.message.length > 160 ? info.message.slice(0, 160) + "..." : info.message;
      errorBox.textContent = "JSON error: " + shortMsg +
        (info.line ? " (line " + info.line + ", column " + info.col + ")" : "");
      errorBox.hidden = false;
      if (info.line) {
        var lines = text.split("\n");
        var lineText = lines[info.line - 1] || "";
        var caret = "";
        for (var i = 1; i < info.col; i++) caret += lineText[i - 1] === "\t" ? "\t" : " ";
        errorContext.textContent = "Line " + info.line + ": " + lineText + "\n" +
          "        " + caret + "^ error near here";
        errorContext.hidden = false;
      } else {
        errorContext.hidden = true;
      }
      return { ok: false, empty: false };
    }
  }

  function refreshOutput(minify) {
    var result = parseInput();
    persistState();
    if (!result.ok) {
      outputText = "";
      outputEl.innerHTML = result.empty
        ? "<span class=\"empty\">Formatted JSON will appear here.</span>"
        : "<span class=\"empty\">Fix the JSON error to see formatted output.</span>";
      statsEl.innerHTML = "";
      renderTree();
      return false;
    }
    outputText = formatValue(result.value, !!minify);
    outputEl.innerHTML = highlightJson(outputText);
    renderStats(result.value, inputEl.value);
    renderTree();
    return true;
  }

  function loadHistory() {
    try {
      var arr = JSON.parse(localStorage.getItem(LS_HISTORY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function storeHistory(arr) {
    try { localStorage.setItem(LS_HISTORY, JSON.stringify(arr)); } catch (e) { /* ignore */ }
  }
  function addHistory(text) {
    if (!text || !text.trim()) return;
    var arr = loadHistory();
    if (arr.length && arr[0].text === text) return;
    arr.unshift({ text: text, time: new Date().toISOString() });
    storeHistory(arr.slice(0, MAX_HISTORY));
    renderHistory();
  }
  function renderHistory() {
    var arr = loadHistory();
    if (!arr.length) {
      historyEl.innerHTML = "<p class=\"none\">No history yet. Format a document and it will be saved here.</p>";
      return;
    }
    historyEl.innerHTML = "";
    arr.forEach(function (item, idx) {
      var card = document.createElement("div");
      card.className = "history-item";
      var time = document.createElement("div");
      time.className = "h-time";
      var d = new Date(item.time);
      time.textContent = isNaN(d.getTime()) ? item.time : d.toLocaleString();
      var preview = document.createElement("div");
      preview.className = "h-preview";
      preview.textContent = item.text.replace(/\s+/g, " ").slice(0, 120);
      preview.title = preview.textContent;
      var btns = document.createElement("div");
      btns.className = "h-btns";
      var loadBtn = document.createElement("button");
      loadBtn.type = "button"; loadBtn.textContent = "Load";
      loadBtn.addEventListener("click", function () {
        inputEl.value = item.text;
        refreshOutput(false);
        toast("Loaded from history");
      });
      var delBtn = document.createElement("button");
      delBtn.type = "button"; delBtn.className = "del"; delBtn.textContent = "Delete";
      delBtn.addEventListener("click", function () {
        var cur = loadHistory();
        cur.splice(idx, 1);
        storeHistory(cur);
        renderHistory();
      });
      btns.appendChild(loadBtn);
      btns.appendChild(delBtn);
      card.appendChild(time);
      card.appendChild(preview);
      card.appendChild(btns);
      historyEl.appendChild(card);
    });
  }

  function persistState() {
    try { localStorage.setItem(LS_STATE, JSON.stringify({ input: inputEl.value })); }
    catch (e) { /* ignore */ }
  }
  function restoreState() {
    try {
      var s = JSON.parse(localStorage.getItem(LS_STATE) || "null");
      if (s && typeof s.input === "string" && s.input) { inputEl.value = s.input; return true; }
    } catch (e) { /* ignore */ }
    return false;
  }

  // JSONPath-lite: $.a.b[0].c, a.b, $.items[*].id, $['key with space']
  function parsePath(path) {
    var p = path.trim();
    if (!p) throw new Error("Enter a path, for example $.user.name");
    if (p.charAt(0) === "$") p = p.slice(1);
    var tokens = [];
    var i = 0;
    while (i < p.length) {
      var ch = p.charAt(i);
      if (ch === ".") {
        i++;
        var start = i;
        while (i < p.length && /[A-Za-z0-9_$]/.test(p.charAt(i))) i++;
        if (i === start) throw new Error("Expected a key after the dot at position " + (i + 1));
        tokens.push(p.slice(start, i));
      } else if (ch === "[") {
        var close = p.indexOf("]", i);
        if (close === -1) throw new Error("Missing closing bracket ] in path");
        var inside = p.slice(i + 1, close).trim();
        if (inside === "*") tokens.push("*");
        else if (/^-?\d+$/.test(inside)) tokens.push(parseInt(inside, 10));
        else if (/^'[^']*'$/.test(inside) || /^"[^"]*"$/.test(inside)) tokens.push(inside.slice(1, -1));
        else throw new Error("Unsupported bracket content: [" + inside + "]");
        i = close + 1;
      } else if (tokens.length === 0 && /[A-Za-z_$]/.test(ch)) {
        var s2 = i;
        while (i < p.length && /[A-Za-z0-9_$]/.test(p.charAt(i))) i++;
        tokens.push(p.slice(s2, i));
      } else {
        throw new Error("Unexpected character \"" + ch + "\" in path");
      }
    }
    return tokens;
  }
  function runQuery() {
    var result = parseInput();
    if (!result.ok) {
      queryMsg.textContent = result.empty
        ? "Paste valid JSON first, then run a query."
        : "Fix the JSON error first, then run a query.";
      queryResult.hidden = true;
      return;
    }
    var tokens;
    try { tokens = parsePath(pathEl.value); }
    catch (err) {
      queryMsg.textContent = "Path error: " + err.message;
      queryResult.hidden = true;
      return;
    }
    var current = [result.value];
    for (var t = 0; t < tokens.length; t++) {
      var token = tokens[t];
      var next = [];
      current.forEach(function (node) {
        if (token === "*") {
          if (Array.isArray(node)) node.forEach(function (v) { next.push(v); });
          else if (node && typeof node === "object") {
            Object.keys(node).forEach(function (k) { next.push(node[k]); });
          }
        } else if (typeof token === "number") {
          if (Array.isArray(node) && token >= 0 && token < node.length) next.push(node[token]);
        } else if (node && typeof node === "object" &&
                   Object.prototype.hasOwnProperty.call(node, token)) {
          next.push(node[token]);
        }
      });
      current = next;
      if (!current.length) break;
    }
    if (!current.length) {
      queryMsg.textContent = "No value found at path " + pathEl.value.trim() + ". Check the keys and indexes.";
      queryResult.hidden = true;
      return;
    }
    var hasWildcard = tokens.indexOf("*") !== -1;
    var value = hasWildcard ? current : current[0];
    var typeName = Array.isArray(value) ? "array" : value === null ? "null" : typeof value;
    queryMsg.textContent = "Result type: " + typeName +
      (hasWildcard ? " (" + current.length + " values matched)" : "");
    queryResult.textContent = JSON.stringify(value, null, 2);
    queryResult.hidden = false;
  }

  inputEl.addEventListener("input", function () { refreshOutput(false); });
  indentEl.addEventListener("change", function () { refreshOutput(false); });
  sortEl.addEventListener("change", function () { refreshOutput(false); });

  document.getElementById("formatBtn").addEventListener("click", function () {
    if (refreshOutput(false)) {
      inputEl.value = outputText;
      refreshOutput(false);
      addHistory(outputText);
      toast("Formatted");
    } else { toast("Cannot format - fix the JSON first"); }
  });
  document.getElementById("minifyBtn").addEventListener("click", function () {
    if (refreshOutput(true)) {
      inputEl.value = outputText;
      var minified = outputText;
      refreshOutput(true);
      addHistory(minified);
      toast("Minified to " + minified.length + " characters");
    } else { toast("Cannot minify - fix the JSON first"); }
  });
  document.getElementById("validateBtn").addEventListener("click", function () {
    var result = parseInput();
    if (result.ok) toast("Valid JSON");
    else if (result.empty) toast("Input is empty");
    else toast("Invalid JSON - see the error below the input");
  });
  document.getElementById("clearBtn").addEventListener("click", function () {
    inputEl.value = "";
    pathEl.value = "";
    queryMsg.textContent = "";
    queryResult.hidden = true;
    searchEl.value = "";
    refreshOutput(false);
    inputEl.focus();
  });

  var tabText = document.getElementById("tabText");
  var tabTree = document.getElementById("tabTree");
  function showTab(tree) {
    tabText.classList.toggle("active", !tree);
    tabTree.classList.toggle("active", tree);
    outputEl.hidden = tree;
    treeWrap.hidden = !tree;
  }
  tabText.addEventListener("click", function () { showTab(false); });
  tabTree.addEventListener("click", function () { showTab(true); });

  searchEl.addEventListener("input", applySearch);
  document.getElementById("expandAll").addEventListener("click", function () {
    treeEl.querySelectorAll("details").forEach(function (d) { d.open = true; });
  });
  document.getElementById("collapseAll").addEventListener("click", function () {
    treeEl.querySelectorAll("details").forEach(function (d) { d.open = false; });
  });

  document.getElementById("queryBtn").addEventListener("click", runQuery);
  pathEl.addEventListener("keydown", function (e) { if (e.key === "Enter") runQuery(); });

  document.getElementById("copyBtn").addEventListener("click", function () {
    if (!outputText) { toast("Nothing to copy - add valid JSON first"); return; }
    copyText(outputText, "Formatted JSON");
  });
  document.getElementById("downloadBtn").addEventListener("click", function () {
    if (!outputText) { toast("Nothing to download - add valid JSON first"); return; }
    try {
      var blob = new Blob([outputText], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "formatted.json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 500);
      toast("Download started: formatted.json");
    } catch (e) {
      toast("Download not supported in this browser - use Copy instead");
    }
  });

  document.getElementById("sampleSelect").addEventListener("change", function (e) {
    var key = e.target.value;
    if (!key) return;
    var sample = SAMPLES[key];
    inputEl.value = typeof sample === "string" ? sample : JSON.stringify(sample);
    refreshOutput(false);
    toast(key === "broken" ? "Broken sample loaded - see the error position" : "Sample loaded");
    e.target.value = "";
  });

  document.getElementById("clearHistory").addEventListener("click", function () {
    storeHistory([]);
    renderHistory();
    toast("History cleared");
  });

  if (!restoreState()) {
    inputEl.value = JSON.stringify(SAMPLES.user);
  }
  renderHistory();
  refreshOutput(false);
})();
