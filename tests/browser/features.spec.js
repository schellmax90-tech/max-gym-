"use strict";
const {test,expect}=require("@playwright/test");
test("Hauptnavigation öffnet alle sechs Bereiche",async({page})=>{await page.goto("/");for(const name of ["training","calendar","library","habits","timer","nutrition"]){await page.locator('[data-view="'+name+'"]').click();await expect(page.locator("#view-"+name)).toHaveClass(/active/)}});
test("Kalender wechselt Wochen und öffnet ausgewählten Trainingstag",async({page})=>{await page.goto("/");await page.locator('[data-view="calendar"]').click();const before=await page.locator("#calendarWeek").textContent();await page.locator("#nextWeek").click();await expect(page.locator("#calendarWeek")).not.toHaveText(before);await page.locator(".calendar-cell").nth(4).click();await expect(page.locator("#view-training")).toHaveClass(/active/);await expect(page.locator("#selectedTitle")).toContainText("Freitag")});
test("Gewohnheiten sind pro Tag getrennt und aktualisieren den Fortschritt",async({page})=>{await page.goto("/");await page.locator('[data-view="habits"]').click();const first=page.locator("#habitList input").first();await first.check();await expect(page.locator("#habitPercent")).toHaveText("17%");await page.locator("#habitPrev").click();await expect(page.locator("#habitList input").first()).not.toBeChecked()});
test("Timer kann gestartet, pausiert und zurückgesetzt werden",async({page})=>{await page.goto("/");await page.locator('[data-view="timer"]').click();await page.locator("#timerMinutes").fill("0.1");await page.locator("#timerStart").click();await expect(page.locator("#timerState")).toHaveText("Läuft");await page.locator("#timerPause").click();await expect(page.locator("#timerState")).toHaveText("Bereit / pausiert");await page.locator("#timerReset").click();await expect(page.locator("#timerDisplay")).toHaveText("00:06")});
test("Eigenes Lebensmittel lässt sich speichern und wiederfinden",async({page})=>{await page.goto("/");await page.locator('[data-view="nutrition"]').click();await page.locator("#customFoodName").fill("Max Test Haferflocken");await page.locator("#customKcal").fill("370");await page.locator("#customProtein").fill("13");await page.locator("#customCarbs").fill("58");await page.locator("#customFat").fill("7");await page.locator('#customFoodForm button[type="submit"]').click();await expect(page.locator("#savedFoods")).toContainText("Max Test Haferflocken")});
test("Bestehende maxgym_v2-Daten werden übernommen und der alte Speicher bleibt erhalten",async({page})=>{const now=new Date(),monday=new Date(now.getFullYear(),now.getMonth(),now.getDate());monday.setDate(monday.getDate()-(monday.getDay()+6)%7);const key=[monday.getFullYear(),String(monday.getMonth()+1).padStart(2,"0"),String(monday.getDate()).padStart(2,"0")].join("-");await page.addInitScript(({key})=>localStorage.setItem("maxgym_v2",JSON.stringify({version:2,checksByWeek:{[key]:{"0-1":true}},habitsByDate:{},migratedFromV1:false})),{key});await page.goto("/");await page.locator("#weekNav button").first().click();await expect(page.locator("#exerciseList input").nth(1)).toBeChecked();const stored=await page.evaluate(()=>({old:localStorage.getItem("maxgym_v2"),next:JSON.parse(localStorage.getItem("maxgym_v3"))}));expect(stored.old).not.toBeNull();expect(stored.next.checksByWeek[key]["0-1"]).toBe(true)});
test("Alle Bereiche bleiben auf schmalen Mobilansichten ohne Seitenüberlauf",async({page})=>{await page.setViewportSize({width:360,height:800});await page.goto("/");for(const name of ["calendar","library","habits","timer","nutrition","health"]){await page.locator('[data-view="'+name+'"]').click();const sizes=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));expect(sizes.scroll).toBeLessThanOrEqual(sizes.width)}});

test("Gesundheitsbereich erklärt im Browser die Android-Voraussetzung",async({page})=>{await page.goto("/");await page.locator('[data-view="health"]').click();await expect(page.locator("#view-health")).toHaveClass(/active/);await expect(page.locator("#healthStatus")).toContainText("Android-App")});

test("Nicht freigegebene Health-Connect-Werte erscheinen nicht als Null",async({page})=>{
  await page.addInitScript(()=>{
    window.MaxGymAndroid={
      isAvailable:()=>true,
      refresh:()=>setTimeout(()=>window.onMaxGymHealthData({
        heartRateBpm:null,steps:null,activeCaloriesKcal:null,sleepMinutes:null,
        exerciseSessionsCount:null,heartRateSamples:[],lastUpdated:new Date().toISOString()
      }),0),
      connect:()=>{},
      openSamsungHealth:()=>{}
    };
  });
  await page.goto("/");
  await page.locator('[data-view="health"]').click();
  await expect(page.locator("#healthSteps")).toHaveText("–");
  await expect(page.locator("#healthCalories")).toHaveText("–");
  await expect(page.locator("#healthWorkouts")).toHaveText("–");
});
