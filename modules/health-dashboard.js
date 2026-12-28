const formatTime = value => {
  if (!value) return "Keine Messung";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Zeitpunkt unbekannt";
  return new Intl.DateTimeFormat("de-DE", { hour:"2-digit", minute:"2-digit", day:"2-digit", month:"2-digit" }).format(date);
};
const ageLabel = value => {
  if (!value) return "Noch keine Messung";
  const age = Math.max(0, Date.now() - new Date(value).getTime());
  if (!Number.isFinite(age)) return "Zeitpunkt unbekannt";
  const minutes = Math.floor(age / 60000);
  if (minutes < 1) return "gerade gemessen";
  if (minutes < 60) return "vor " + minutes + " Min.";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return "vor " + hours + " Std.";
  return "vor " + Math.floor(hours / 24) + " Tagen";
};
const number = value => value == null || value === "" ? "–" : Number.isFinite(Number(value)) ? Math.round(Number(value)).toLocaleString("de-DE") : "–";

export function createHealthDashboard(root) {
  if (!root) return { refresh(){}, connect(){} };
  let data = null;
  let status = { kind:"checking", message:"Prüfe die Android-Verbindung …" };
  root.innerHTML = `
    <div class="health-intro panel">
      <div class="health-intro-copy">
        <span class="health-eyebrow">SAMSUNG HEALTH · GALAXY FIT3</span>
        <h3>Deine Gesundheitsdaten</h3>
        <p class="note">Deine Fit3 synchronisiert mit Samsung Health. Trainify liest freigegebene Werte über Health Connect.</p>
      </div>
      <div class="health-actions">
        <button class="primary" type="button" data-health-action="connect">Health Connect verbinden</button>
        <button class="secondary" type="button" data-health-action="refresh">Aktualisieren</button>
      </div>
      <p class="health-status" id="healthStatus" role="status" aria-live="polite"></p>
    </div>
    <div class="health-grid">
      <article class="panel health-card health-heart">
        <div class="health-card-head"><span>HERZFREQUENZ</span><span class="health-dot"></span></div>
        <div class="health-value"><strong id="healthHeartRate">–</strong><span>BPM</span></div>
        <p class="health-sub" id="healthHeartTime">Noch keine Messung</p>
        <div class="health-chart" id="healthHeartChart" aria-label="Herzfrequenzverlauf der letzten 24 Stunden"></div>
        <p class="health-foot" id="healthHeartSource">Noch keine Datenquelle</p>
        <span class="health-live-note">Live-Puls wird separat geprüft</span>
      </article>
      <article class="panel health-card">
        <div class="health-card-head"><span>SCHRITTE HEUTE</span><span>↗</span></div>
        <div class="health-value"><strong id="healthSteps">–</strong></div>
        <p class="health-sub">Aus Samsung Health / Health Connect</p>
        <div class="health-mini-track"><span id="healthStepsBar"></span></div>
      </article>
      <article class="panel health-card">
        <div class="health-card-head"><span>AKTIVE KALORIEN</span><span>🔥</span></div>
        <div class="health-value"><strong id="healthCalories">–</strong><span>kcal</span></div>
        <p class="health-sub">Heute aufgezeichnet</p>
      </article>
      <article class="panel health-card">
        <div class="health-card-head"><span>LETZTER SCHLAF</span><span>☾</span></div>
        <div class="health-value"><strong id="healthSleep">–</strong><span>Std.</span></div>
        <p class="health-sub" id="healthSleepTime">Noch keine Schlafdaten</p>
      </article>
      <article class="panel health-card health-wide">
        <div class="health-card-head"><span>TRAINING HEUTE</span><span>🏋</span></div>
        <div class="health-value"><strong id="healthWorkouts">–</strong><span>Einheiten</span></div>
        <p class="health-sub" id="healthWorkoutTime">Noch keine Trainingsdaten</p>
      </article>
    </div>
    <div class="panel health-privacy">
      <strong>Datenschutz & Aktualität</strong>
      <p class="note" id="healthLastUpdated">Es wurden noch keine Gesundheitsdaten abgerufen.</p>
      <p class="note">Trainify fordert nur Leserechte an. Die Werte werden auf diesem Gerät verarbeitet und nicht an einen Trainify-Server gesendet. Health-Connect-Daten können zeitverzögert eintreffen und sind nicht automatisch Live-Messwerte.</p>
      <button class="secondary" type="button" data-health-action="samsung">Samsung Health öffnen</button>
    </div>
  `;

  const setText = (id, value) => {
    const element = root.querySelector("#" + id);
    if (element) element.textContent = value;
  };
  function renderChart(samples = []) {
    const chart = root.querySelector("#healthHeartChart");
    chart.replaceChildren();
    const recent = samples.slice(-24);
    if (!recent.length) {
      const empty = document.createElement("span");
      empty.className = "health-chart-empty";
      empty.textContent = "Noch kein Verlauf verfügbar";
      chart.append(empty);
      return;
    }
    const values = recent.map(item => Number(item.bpm)).filter(Number.isFinite);
    const min = Math.min(50, ...values);
    const max = Math.max(100, ...values);
    recent.forEach(item => {
      const bpm = Number(item.bpm);
      if (!Number.isFinite(bpm)) return;
      const bar = document.createElement("span");
      bar.className = "health-chart-bar";
      bar.style.height = Math.max(8, Math.min(100, ((bpm - min) / Math.max(1, max - min)) * 76 + 16)) + "%";
      bar.title = bpm + " BPM · " + formatTime(item.time);
      chart.append(bar);
    });
  }
  function render() {
    setText("healthStatus", status.message);
    const connected = status.kind === "connected" && data;
    root.querySelector('[data-health-action="connect"]').textContent = connected ? "Berechtigungen verwalten" : "Health Connect verbinden";
    if (!connected) {
      ["healthHeartRate","healthSteps","healthCalories","healthSleep","healthWorkouts"].forEach(id => setText(id, "–"));
      setText("healthHeartTime", "Noch keine Messung");
      setText("healthHeartSource", "Noch keine Datenquelle");
      setText("healthSleepTime", "Noch keine Schlafdaten");
      setText("healthWorkoutTime", "Noch keine Trainingsdaten");
      setText("healthLastUpdated", "Es wurden noch keine Gesundheitsdaten abgerufen.");
      renderChart();
      return;
    }
    setText("healthHeartRate", data.heartRateBpm == null ? "–" : number(data.heartRateBpm));
    setText("healthHeartTime", data.heartRateAt ? ageLabel(data.heartRateAt) + " · " + formatTime(data.heartRateAt) : "Noch keine Messung");
    setText("healthHeartSource", data.heartRateSource || data.sourceLabel || "Quelle nicht angegeben");
    setText("healthSteps", number(data.steps));
    setText("healthCalories", number(data.activeCaloriesKcal));
    setText("healthSleep", data.sleepMinutes == null ? "–" : (data.sleepMinutes / 60).toFixed(1).replace(".", ","));
    setText("healthSleepTime", data.sleepStart && data.sleepEnd ? formatTime(data.sleepStart) + " – " + formatTime(data.sleepEnd) : "Noch keine Schlafdaten");
    setText("healthWorkouts", number(data.exerciseSessionsCount));
    setText("healthWorkoutTime", data.lastExerciseAt ? "Letzte Einheit: " + formatTime(data.lastExerciseAt) : "Heute keine Einheit aufgezeichnet");
    setText("healthLastUpdated", "Daten zuletzt abgerufen: " + formatTime(data.lastUpdated) + ". Die Messzeitpunkte der einzelnen Werte können älter sein.");
    const stepsBar = root.querySelector("#healthStepsBar");
    if (stepsBar) stepsBar.style.width = Math.min(100, Math.max(0, Number(data.steps || 0) / 8000 * 100)) + "%";
    renderChart(data.heartRateSamples || []);
  }
  function onData(next) {
    data = next && typeof next === "object" ? next : null;
    status = { kind:"connected", message:"Health Connect ist verbunden. Angezeigt werden ausschließlich tatsächlich gelesene Messwerte." };
    render();
  }
  function onStatus(next) {
    status = next && typeof next === "object" ? next : { kind:"error", message:"Die Gesundheitsverbindung konnte nicht geprüft werden." };
    render();
  }
  window.onMaxGymHealthData = onData;
  window.onMaxGymHealthStatus = onStatus;
  root.addEventListener("click", event => {
    const button = event.target.closest("[data-health-action]");
    if (!button) return;
    const action = button.dataset.healthAction;
    const bridge = window.MaxGymAndroid;
    if (!bridge) {
      onStatus({ kind:"unavailable", message:"Die Gesundheitsdaten können nur in der Android-App von Trainify gelesen werden. Im normalen Browser bleibt die restliche App nutzbar." });
      return;
    }
    if (action === "connect") bridge.connect();
    if (action === "refresh") bridge.refresh();
    if (action === "samsung") bridge.openSamsungHealth();
  });
  if (window.MaxGymAndroid?.isAvailable?.()) {
    status = { kind:"checking", message:"Android-Verbindung erkannt. Lade freigegebene Gesundheitsdaten …" };
    render();
    window.MaxGymAndroid.refresh();
  } else {
    status = { kind:"unavailable", message:"Die Gesundheitsintegration benötigt die Android-App von Trainify. Die Browser-Version funktioniert weiterhin ohne Wearable-Verbindung." };
    render();
  }
  return {
    refresh() {
      if (!window.MaxGymAndroid?.isAvailable?.()) return;
      status = { kind:"checking", message:"Lese neue Daten aus Health Connect …" };
      render();
      window.MaxGymAndroid.refresh();
    },
    connect() {
      if (window.MaxGymAndroid?.isAvailable?.()) window.MaxGymAndroid.connect();
    }
  };
}
