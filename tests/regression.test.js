"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const logic = require("../app-logic.js");

test("Wochenbeginn ist immer Montag, auch beim Jahreswechsel", () => {
  assert.equal(logic.weekKey(new Date(2026, 11, 27, 12)), "2026-12-21");
  assert.equal(logic.weekKey(new Date(2026, 11, 28, 12)), "2026-12-28");
  assert.equal(logic.weekKey(new Date(2027, 0, 1, 12)), "2026-12-28");
});

test("Wochennavigation zeigt die echten Daten der aktuellen Montag-bis-Sonntag-Woche", () => {
  const sunday = new Date(2026, 11, 27, 12);
  assert.equal(logic.formatDate(logic.getWeekdayDate(sunday, 0)), "21.12.");
  assert.equal(logic.formatDate(logic.getWeekdayDate(sunday, 6)), "27.12.");
});

test("Tägliche Gewohnheiten werden anhand des lokalen Datums getrennt", () => {
  const state = logic.createInitialState();
  state.habitsByDate["2026-12-27"] = { 0: true };
  assert.equal(logic.getHabitsForDate(state, new Date(2026, 11, 27))[0], true);
  assert.equal(logic.getHabitsForDate(state, new Date(2026, 11, 28))[0], undefined);
});

test("Wochenfortschritt trennt verschiedene Kalenderwochen", () => {
  const state = logic.createInitialState();
  state.checksByWeek["2026-12-21"] = { "0-0": true };
  assert.equal(logic.getChecksForWeek(state, new Date(2026, 11, 27))["0-0"], true);
  assert.equal(logic.getChecksForWeek(state, new Date(2026, 11, 28))["0-0"], undefined);
});

test("Undatierte maxgym_v1-Daten werden nicht fälschlich der aktuellen Woche oder dem heutigen Tag zugeordnet", () => {
  const now = new Date(2026, 11, 27, 12);
  const state = logic.normalizeState(
    { checks: { "0-1": true }, habits: { 2: true } },
    now
  );
  assert.equal(state.migratedFromV1, true);
  assert.equal(logic.getChecksForWeek(state, now)["0-1"], undefined);
  assert.equal(logic.getHabitsForDate(state, now)[2], undefined);
});

test("Optionale Übungen zählen weder zum Fortschritt noch als Voraussetzung für den Tagesabschluss", () => {
  const days = [
    { items: [["Pflicht", "1 Satz"], ["Optional", "locker", true]] }
  ];
  const stats = logic.calculateProgress(days, {});
  assert.deepEqual(stats, { total: 1, done: 0, percent: 0, completedDays: 0 });
  assert.equal(logic.isDayComplete(days[0].items, { "0-0": true }, 0), true);
  assert.deepEqual(
    logic.calculateProgress(days, { "0-0": true, "0-1": true, "alte-übung": true }),
    { total: 1, done: 1, percent: 100, completedDays: 1 }
  );
});

test("Fortschritt kann durch veraltete Schlüssel nicht über 100 Prozent steigen", () => {
  const stats = logic.calculateProgress(
    [{ items: [["A", ""], ["B", ""]] }],
    { "0-0": true, "0-1": true, "8-99": true, "alt": true }
  );
  assert.equal(stats.percent, 100);
  assert.equal(stats.done, 2);
  assert.equal(stats.total, 2);
});

test("Alte Verlaufsdaten werden begrenzt, aktuelle Daten bleiben erhalten", () => {
  const state = logic.createInitialState();
  for (let i = 0; i < 20; i++) {
    const d = new Date(2026, 11, 27 - i, 12);
    state.habitsByDate[logic.dateKey(d)] = { 0: true };
    state.checksByWeek[logic.weekKey(d)] = { "0-0": true };
  }
  logic.pruneHistory(state, new Date(2026, 11, 27, 12));
  assert.ok(Object.keys(state.habitsByDate).length <= 45);
  assert.ok(Object.keys(state.checksByWeek).length <= 12);
  assert.ok(state.habitsByDate["2026-12-27"]);
  assert.ok(state.checksByWeek["2026-12-21"]);
});

const fs = require("node:fs");
const path = require("node:path");

test("Das Inline-JavaScript der App ist syntaktisch gültig und lädt die Logikdatei", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const inlineScript = html.match(/<script>\s*([\s\S]*?)\s*<\/script>/);
  assert.ok(inlineScript, "Inline-App-Script wurde gefunden");
  assert.doesNotThrow(() => new Function(inlineScript[1]));
  assert.match(html, /<script src="app-logic\.js"><\/script>/);
});

test("Service Worker löscht nur eigene Caches und wartet Cache-Schreibvorgänge ab", () => {
  const worker = fs.readFileSync(path.join(__dirname, "..", "service-worker.js"), "utf8");
  assert.match(worker, /key\.startsWith\(CACHE_PREFIX\)/);
  assert.match(worker, /await cache\.put\(/);
  assert.match(worker, /if\(url\.origin!==self\.location\.origin\)return/);
});


test("Alle 16 Kraft- und Stabilitätsübungen besitzen eine konkrete YouTube-Demonstration", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const names = [
    "Beinpresse", "Brustpresse", "Latzug", "Beinbeuger", "Wadenheben",
    "Tibialis Raises", "Dead Bug", "Unterarmstütz auf Knien",
    "Goblet Squat / Kniebeuge", "Sitzendes Rudern", "Schulterpresse",
    "Glute Bridge", "Step-ups", "Bird Dog", "Seitstütz auf Knien", "Einbeinstand"
  ];
  for (const name of names) assert.ok(html.includes(JSON.stringify(name) + ":"), "YouTube-Zuordnung fehlt: " + name);
  assert.match(html, /youtube-nocookie\.com\/embed\//);
  assert.match(html, /https:\/\/www\.youtube\.com\/watch\?v=/);
  assert.doesNotMatch(html, /movement-lab|3D-Demo|3D-Übungsdemonstration/);
});

test("YouTube-Demo-Vorschaubilder und Verbindungen werden im Hintergrund vorbereitet", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  assert.ok(html.includes('rel="preconnect" href="https://www.youtube-nocookie.com"'));
  assert.ok(html.includes('rel="preconnect" href="https://i.ytimg.com"'));
  assert.ok(html.includes("function preloadDemoAssets()"));
  assert.ok(html.includes("new Image()"));
  assert.ok(html.includes("hqdefault.jpg"));
  assert.ok(html.includes("new Set(Object.values(demos).map(demo=>demo.id))"));
});

test("YouTube-Demo startet beim Klick automatisch, springt zum Player und stoppt beim Schließen", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  assert.ok(html.includes("&autoplay=1"));
  assert.ok(html.includes("frame.src=demoEmbedUrl(demo,true)"));
  assert.ok(html.includes('frame.removeAttribute("src")'));
  assert.ok(html.includes('frame.allow="autoplay; encrypted-media; picture-in-picture; fullscreen; web-share"'));
  assert.ok(html.includes("stage.scrollIntoView("));
  assert.ok(!html.includes("YOUTUBE-VIDEO WIRD GELADEN"));
});
