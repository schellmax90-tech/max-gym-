(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.MaxGymLogic = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function dateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return year + "-" + month + "-" + day;
  }

  function weekStartDate(date) {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const daysSinceMonday = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - daysSinceMonday);
    return start;
  }

  function weekKey(date) {
    return dateKey(weekStartDate(date));
  }

  function getWeekdayDate(date, index) {
    const result = weekStartDate(date);
    result.setDate(result.getDate() + index);
    return result;
  }

  function formatDate(date) {
    return new Intl.DateTimeFormat("de-DE", {
      day: "2-digit",
      month: "2-digit"
    }).format(date);
  }

  function createInitialState() {
    return {
      version: 2,
      checksByWeek: {},
      habitsByDate: {},
      migratedFromV1: false
    };
  }

  function normalizeState(raw, now) {
    const date = now instanceof Date ? now : new Date();
    if (isRecord(raw) && raw.version === 2) {
      return {
        version: 2,
        checksByWeek: isRecord(raw.checksByWeek) ? raw.checksByWeek : {},
        habitsByDate: isRecord(raw.habitsByDate) ? raw.habitsByDate : {},
        migratedFromV1: Boolean(raw.migratedFromV1)
      };
    }

    const migrated = createInitialState();
    if (isRecord(raw)) {
      migrated.migratedFromV1 = true;
      if (isRecord(raw.checks)) {
        migrated.checksByWeek[weekKey(date)] = { ...raw.checks };
      }
      if (isRecord(raw.habits)) {
        migrated.habitsByDate[dateKey(date)] = { ...raw.habits };
      }
    }
    return migrated;
  }

  function getChecksForWeek(state, date) {
    const key = weekKey(date);
    const checks = state && state.checksByWeek && state.checksByWeek[key];
    return isRecord(checks) ? checks : {};
  }

  function getHabitsForDate(state, date) {
    const key = dateKey(date);
    const habits = state && state.habitsByDate && state.habitsByDate[key];
    return isRecord(habits) ? habits : {};
  }

  function isDayComplete(items, checks, dayIndex) {
    return items.every((item, itemIndex) =>
      item[2] === true || checks[dayIndex + "-" + itemIndex] === true
    );
  }

  function calculateProgress(days, checks) {
    let total = 0;
    let done = 0;
    let completedDays = 0;

    days.forEach((day, dayIndex) => {
      day.items.forEach((item, itemIndex) => {
        if (item[2] === true) return;
        total += 1;
        if (checks[dayIndex + "-" + itemIndex] === true) done += 1;
      });
      if (isDayComplete(day.items, checks, dayIndex)) completedDays += 1;
    });

    return {
      total,
      done,
      percent: total ? Math.min(100, Math.round((done / total) * 100)) : 0,
      completedDays
    };
  }

  function pruneHistory(state, now) {
    const currentWeek = weekKey(now);
    const currentDate = dateKey(now);
    const weekKeys = Object.keys(state.checksByWeek || {}).sort().reverse();
    const keepWeeks = new Set([currentWeek, ...weekKeys.filter(key => key <= currentWeek).slice(0, 11)]);
    Object.keys(state.checksByWeek || {}).forEach(key => {
      if (!keepWeeks.has(key)) delete state.checksByWeek[key];
    });

    const dateKeys = Object.keys(state.habitsByDate || {}).sort().reverse();
    const keepDates = new Set([currentDate, ...dateKeys.filter(key => key <= currentDate).slice(0, 44)]);
    Object.keys(state.habitsByDate || {}).forEach(key => {
      if (!keepDates.has(key)) delete state.habitsByDate[key];
    });
    return state;
  }

  return {
    dateKey,
    weekStartDate,
    weekKey,
    getWeekdayDate,
    formatDate,
    createInitialState,
    normalizeState,
    getChecksForWeek,
    getHabitsForDate,
    isDayComplete,
    calculateProgress,
    pruneHistory
  };
});
