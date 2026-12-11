#!/usr/bin/env node
// Static checks for the landing page in site/. Run: node scripts/check-site.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "site");
const read = (f) => readFileSync(join(root, f), "utf8");
const html = read("index.html");
const css = read("style.css");
const js = read("script.js");
let failed = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? "ok  " : "FAIL"} ${msg}`);
  if (!cond) failed++;
};

// document basics
ok(/<html[^>]*\slang="[a-z-]+"/i.test(html), "html has a lang");
ok(/<title>[^<]{5,}<\/title>/.test(html), "title present");
ok(/<meta name="description" content="[^"]{40,}"/.test(html), "meta description present");
ok(/<meta name="viewport"/.test(html), "viewport meta present");
ok(/class="skip" href="#content"/.test(html) && /id="content"/.test(html), "skip link points at #content");

// ids
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
ok(dup.length === 0, `ids are unique (${ids.length} ids${dup.length ? ", duplicates: " + [...new Set(dup)].join(", ") : ""})`);

// anchors
const anchors = [...html.matchAll(/href="#([^"]*)"/g)].map((m) => m[1]).filter(Boolean);
const missing = anchors.filter((a) => !ids.includes(a));
ok(missing.length === 0, `every in-page anchor resolves (${anchors.length} anchors${missing.length ? ", missing: " + missing.join(", ") : ""})`);
const uses = [...html.matchAll(/<use[^>]*href="#([^"]+)"/g)].map((m) => m[1]);
const missingUse = uses.filter((a) => !ids.includes(a));
ok(missingUse.length === 0, `every icon <use> resolves (${uses.length} uses${missingUse.length ? ", missing: " + [...new Set(missingUse)].join(", ") : ""})`);
const jsIcons = [...js.matchAll(/icon\("([a-z-]+)"/g)].map((m) => "i-" + m[1]);
const missingJs = jsIcons.filter((a) => !ids.includes(a));
ok(missingJs.length === 0, `every icon used from script.js exists in the sprite${missingJs.length ? ": " + missingJs.join(", ") : ""}`);
const themeIcons = ["i-sun", "i-moon"].filter((a) => !ids.includes(a));
ok(themeIcons.length === 0, "theme toggle icons exist");

// no external loading, no http://
ok(!/http:\/\//.test(html), "no http:// in index.html");
const loaders = [...html.matchAll(/<(?:script|link|img|iframe|source|video|audio)\b[^>]*\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
const badLoaders = loaders.filter((u) => /^(?:[a-z]+:)?\/\//i.test(u));
ok(badLoaders.length === 0, `no external scripts, styles, images or frames (${loaders.length} local loaders)`);
ok(!/@import|url\(\s*["']?https?:/.test(css), "style.css loads nothing remote");
ok(!/\bfetch\(|XMLHttpRequest|sendBeacon|import\(/.test(js), "script.js makes no network calls");
ok(!/https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(js), "script.js has no URLs besides the SVG namespace");
const hosts = new Set([...html.matchAll(/https:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1].toLowerCase()));
const allowed = new Set(["arnav1771.github.io", "github.com"]);
const odd = [...hosts].filter((h) => !allowed.has(h));
ok(odd.length === 0, `links only go to ${[...allowed].join(" and ")} (${[...hosts].join(", ")})`);
ok(!/analytics|gtag|googletagmanager|plausible|fonts\.g/i.test(html + css + js), "no analytics or font hosts");

// copy targets, and the exact install commands
const copies = [...html.matchAll(/data-copy="([^"]+)"/g)].map((m) => m[1]);
const emptyCopy = copies.filter((id) => {
  const m = new RegExp(`id="${id}"[^>]*>([^<]*)<`).exec(html);
  return !m || !m[1].trim();
});
ok(copies.length >= 3 && emptyCopy.length === 0, `every copy button has a target with text (${copies.length} buttons)`);
const BASH = "curl -fsSL https://arnav1771.github.io/fahh-familiar/install.sh | sh -s -- --with-agent";
const PS = '$env:FAHH_WITH_AGENT = "1"; irm https://arnav1771.github.io/fahh-familiar/install.ps1 | iex';
const text = (id) => (new RegExp(`id="${id}"[^>]*>([^<]*)<`).exec(html) || [])[1]?.trim();
ok(text("install-bash") === BASH && text("hero-cmd") === BASH, "bash install command is unchanged (hero and install section)");
ok(text("install-ps1") === PS.replace(/&quot;/g, '"'), "PowerShell install command is unchanged");

// accessible names: every button with no visible text needs aria-label or title
const buttons = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
const unnamed = buttons.filter(([, attrs, inner]) => !inner.replace(/<[^>]+>/g, "").trim() && !/aria-label=|title=/.test(attrs));
ok(unnamed.length === 0, `every empty-looking button has an accessible name (${buttons.length} buttons)`);
ok(/id="theme"[^>]*aria-label="[^"]+"/.test(html) && /id="theme-label"/.test(html), "theme toggle has an accessible name and a visible label");
ok(/localStorage/.test(js) && /try\s*{[^}]*localStorage[^}]*}\s*catch/.test(js) && /try\s*{[^}]*localStorage[^}]*}\s*catch/.test(html), "localStorage access is inside try/catch (page and script)");
ok(/prefers-reduced-motion/.test(css) && /prefers-reduced-motion/.test(js), "prefers-reduced-motion handled in CSS and JS");
ok(/prefers-color-scheme/.test(css), "prefers-color-scheme handled");

// words that must not appear
const all = html + js + css;
for (const [re, why] of [
  [/Fahh Local(?!Chat)/, '"Fahh Local" (the extension is Fahh Familiar)'],
  [/Sound on Error/i, "the other Fahh product"],
  [/\bfahh agent\b/, '"fahh agent" with a space (not wired on Windows; the command is fahh-agent)'],
  [/Claude|ChatGPT|OpenAI|Copilot|Co-Authored|Generated with/i, "an AI assistant credited as author"],
  [/revolutionary|supercharge|seamless|blazing|game-chang/i, "hype words"],
  [/testimonial|\d+\s*(?:stars|downloads|users)/i, "invented social proof"],
]) ok(!re.test(all), `does not contain ${why}`);
ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(html + js), "no emoji");
for (const k of ["GROQ_API_KEY", "GEMINI_API_KEY", "NVIDIA_API_KEY", "OPENROUTER_API_KEY", "ANTHROPIC_API_KEY"]) {
  ok(!new RegExp(`${k}\\s*[=:]\\s*\\S`).test(all), `${k} appears only as a name, never with a value`);
}

// contrast (WCAG), both themes, on the pairs the page actually uses
function vars(block) {
  const o = {};
  for (const m of block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})/gi)) o[m[1]] = m[2];
  return o;
}
const light = vars(/:root\s*{([\s\S]*?)}/.exec(css)[1]);
const dark = { ...light, ...vars(/:root\[data-theme="dark"\]\s*{([\s\S]*?)}/.exec(css)[1]) };
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const pairs = [
  ["text", "bg"], ["text", "editor"], ["text", "surface"], ["muted", "bg"], ["muted", "editor"], ["muted", "surface"], ["muted", "act"],
  ["accent", "bg"], ["accent", "editor"], ["accent", "surface"], ["warm", "bg"], ["warm", "editor"], ["warm", "surface"],
  ["btn-ink", "btn"], ["btn2-ink", "btn2"], ["accent-ink", "accent"], ["status-ink", "status"], ["ok", "editor"], ["bad", "editor"], ["bg", "bad"],
  ["text", "ins"], ["text", "del"], ["text", "code"], ["muted", "code"], ["text", "sel"],
];
for (const [name, set] of [["light", light], ["dark", dark]]) {
  const low = pairs.map(([f, b]) => [f, b, ratio(set[f], set[b])]).filter(([, , r]) => r < 4.5);
  ok(low.length === 0, `contrast >= 4.5:1 in ${name} (${pairs.length} pairs)${low.map(([f, b, r]) => ` ${f}/${b}=${r.toFixed(2)}`).join("")}`);
}

console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
