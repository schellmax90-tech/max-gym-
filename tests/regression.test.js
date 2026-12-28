"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const logic=require("../app-logic.js");
const root=path.join(__dirname,"..");
test("Wochenbeginn ist Montag und Jahreswechsel bleibt korrekt",()=>{assert.equal(logic.weekKey(new Date(2026,11,27,12)),"2026-12-21");assert.equal(logic.weekKey(new Date(2027,0,1,12)),"2026-12-28")});
test("Wochentage enthalten echte Kalenderdaten",()=>{assert.equal(logic.formatDate(logic.getWeekdayDate(new Date(2026,11,27),0)),"21.12.");assert.equal(logic.formatDate(logic.getWeekdayDate(new Date(2026,11,27),6)),"27.12.")});
test("Migration von maxgym_v2 erhält sämtliche datierten Trainings- und Habitdaten",()=>{const old={version:2,checksByWeek:{"2026-12-21":{"0-1":true}},habitsByDate:{"2026-12-27":{"2":true}},migratedFromV1:true};const next=logic.normalizeState(old);assert.equal(next.version,3);assert.equal(next.checksByWeek["2026-12-21"]["0-1"],true);assert.equal(next.habitsByDate["2026-12-27"]["2"],true);assert.equal(next.migratedFromV1,true)});
test("Ungültige und undatierte Altbestände werden sicher normalisiert",()=>{assert.equal(logic.normalizeState(null).version,3);assert.equal(logic.normalizeState({checks:{"0-1":true}}).migratedFromV1,true)});
test("Tägliche Gewohnheiten werden nach lokalem Datum getrennt",()=>{const s=logic.createInitialState();s.habitsByDate["2026-12-27"]={0:true};assert.equal(logic.getHabitsForDate(s,new Date(2026,11,27))[0],true);assert.equal(logic.getHabitsForDate(s,new Date(2026,11,28))[0],undefined)});
test("Wochenfortschritt zählt optionale Übungen nicht",()=>{const d=[{items:[["Pflicht","1 Satz"],["Optional","locker",true]]}];assert.deepEqual(logic.calculateProgress(d,{"0-0":true}),{total:1,done:1,percent:100,completedDays:1})});
test("Ernährungsportionen skalieren Kalorien und Makros korrekt",()=>{const food={calories:200,protein:10,carbs:20,fat:5};assert.deepEqual(logic.scaleNutrition(food,150),{calories:300,protein:15,carbs:30,fat:7.5})});
test("Tageszusammenfassung summiert Makros korrekt",()=>{const sum=logic.summarizeMeals([{nutrients:{calories:200,protein:10,carbs:20,fat:5}},{nutrients:{calories:100,protein:5,carbs:10,fat:2}}]);assert.deepEqual(sum,{calories:300,protein:15,carbs:30,fat:7})});
test("Timer-Modul nutzt absolute Endzeitstempel für Hintergrund-Fortsetzung",async()=>{const timerMod=await import("../modules/timer.js");const t=timerMod.createTimer({remainingMs:60000});t.start(1000);assert.equal(t.remaining(11000),50000);t.pause(11000);assert.equal(t.snapshot().remainingMs,50000);t.start(20000);assert.equal(t.remaining(40000),30000)});
test("Die App-Shell lädt die neue modulare Oberfläche",()=>{const html=fs.readFileSync(path.join(root,"index.html"),"utf8");assert.match(html,/<script type="module" src="app\.js"><\/script>/);for(const id of ["view-training","view-calendar","view-library","view-habits","view-timer","view-nutrition","view-health"])assert.ok(html.includes('id="'+id+'"'))});
test("Alle 16 bisherigen YouTube-Übungszuordnungen bleiben vorhanden",async()=>{const mod=await import("../modules/exercise-library.js");assert.equal(Object.keys(mod.demos).length,16);assert.ok(mod.demos["Beinpresse"].id);assert.ok(mod.demos["Einbeinstand"].id);assert.match(mod.embedUrl(mod.demos["Beinpresse"]),/start=21&autoplay=1/)});
test("Service Worker cached alle Module und erhöht Cache-Version",()=>{const sw=fs.readFileSync(path.join(root,"service-worker.js"),"utf8");assert.match(sw,/max-gym-cache-v12/);for(const file of ["app.js","styles.css","modules/workouts.js","modules/exercise-library.js","modules/calendar.js","modules/habits.js","modules/timer.js","modules/nutrition.js","services/storage.js","services/open-food-facts.js","services/barcode-scanner.js","modules/health-dashboard.js"])assert.ok(sw.includes(file),"Cache-Datei fehlt: "+file)});
test("Mobile Styles vermeiden festen Mindestbreiten-Überlauf",()=>{const css=fs.readFileSync(path.join(root,"styles.css"),"utf8");assert.match(css,/overflow-x:auto/);assert.match(css,/@media\(max-width:390px\)/)});

test("Open Food Facts parser accepts Search-a-licious field-wrapped hits",async()=>{const api=await import("../services/open-food-facts.js");const p=api.normalizeProduct({fields:{code:"4000000000000",product_name:"Haferdrink",brands:"Test",nutriments:{"energy-kcal_100g":42,proteins_100g:1,carbohydrates_100g:6,fat_100g:1}}});assert.equal(p.name,"Haferdrink");assert.equal(p.calories,42);assert.equal(p.protein,1);assert.equal(p.source,"Open Food Facts")});


test("Gesundheitsdashboard kennzeichnet synchronisierte Werte und den ungeprüften Live-Puls",()=>{const html=fs.readFileSync(path.join(root,"index.html"),"utf8");const module=fs.readFileSync(path.join(root,"modules/health-dashboard.js"),"utf8");assert.ok(html.includes("data-view=\"health\""));assert.ok(module.includes("Live-Puls wird separat geprüft"));assert.ok(module.includes("Android-App von Trainify"))});
