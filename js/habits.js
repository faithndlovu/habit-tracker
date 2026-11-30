/**
 * Pure habit logic (no DOM): dates, streaks, toggling and weekly stats.
 * Works in the browser (window.Habits) and in Node for tests (module.exports).
 */
(function (root) {
  const DAY_MS = 24 * 60 * 60 * 1000;

  /** Local calendar date as "YYYY-MM-DD" (not UTC, so midnight matches the user's clock). */
  function toKey(date = new Date()) {
    const d = new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function fromKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  /** Adds whole days safely across daylight-saving changes. */
  function addDays(key, n) {
    const d = fromKey(key);
    d.setDate(d.getDate() + n);
    return toKey(d);
  }

  /** The last `n` days ending with `today`, oldest first. */
  function lastNDays(n, today = toKey()) {
    return Array.from({ length: n }, (_, i) => addDays(today, i - (n - 1)));
  }

  function isDone(habit, key) {
    return habit.completions.includes(key);
  }

  /** True when `key` falls inside one of the habit's pause ranges ({ from, to }, `to: null` = still paused). */
  function isPaused(habit, key) {
    return Array.isArray(habit.pauses) && habit.pauses.some((p) => key >= p.from && (!p.to || key <= p.to));
  }

  /** Scheduled = on one of the habit's weekdays and not paused. Paused days never break a streak. */
  function isScheduled(habit, key) {
    const onWeekday = !Array.isArray(habit.weekdays) || habit.weekdays.includes(fromKey(key).getDay());
    return onWeekday && !isPaused(habit, key);
  }

  /** Pauses the habit from `today` onwards (immutable). */
  function pause(habit, today = toKey()) {
    if (isPaused(habit, today)) return habit;
    return { ...habit, pauses: [...(habit.pauses || []), { from: today, to: null }] };
  }

  /** Ends any pause covering `today`, so the habit is active again from today (immutable). */
  function resume(habit, today = toKey()) {
    const pauses = (habit.pauses || []).flatMap((p) => {
      if (p.to && p.to < today) return [p];
      if (p.from >= today) return [];
      return [{ from: p.from, to: addDays(today, -1) }];
    });
    return { ...habit, pauses };
  }

  /** One habit's status on a day: done, paused, rest, pending (today, not yet done), missed, or none (outside its life). */
  function dayStatus(habit, key, today = toKey()) {
    if (key < habit.createdAt || key > today) return 'none';
    if (isDone(habit, key)) return 'done';
    if (isPaused(habit, key)) return 'paused';
    if (!isScheduled(habit, key)) return 'rest';
    return key === today ? 'pending' : 'missed';
  }

  /** Every day of a month (month is 0-based) as keys. */
  function monthDays(year, month) {
    const count = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: count }, (_, i) => toKey(new Date(year, month, i + 1)));
  }

  /** Whole-day result across all habits: future, none, full, partial, pending or missed. */
  function dayLevel(habits, key, today = toKey()) {
    if (key > today) return { level: 'future', done: 0, total: 0 };
    const { done, total } = todaySummary(habits, key);
    if (!total) return { level: 'none', done, total };
    const level = done === total ? 'full' : done > 0 ? 'partial' : key === today ? 'pending' : 'missed';
    return { level, done, total };
  }

  /** CSV export: one row per habit per day since it was created. Guards against spreadsheet formula injection. */
  function toCSV(habits, notes = {}, today = toKey()) {
    const cell = (v) => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = [['date', 'habit', 'category', 'status', 'day_note']];
    const start = habits.reduce((min, h) => (h.createdAt < min ? h.createdAt : min), today);
    for (let day = today; day >= start; day = addDays(day, -1)) {
      for (const h of habits) {
        const status = dayStatus(h, day, today);
        if (status !== 'none') rows.push([day, h.name, h.category, status, notes[day] || '']);
      }
    }
    return rows.map((r) => r.map(cell).join(',')).join('\r\n');
  }

  function previousScheduledDay(habit, key) {
    let day = addDays(key, -1);
    while (day >= habit.createdAt) {
      if (isScheduled(habit, day)) return day;
      day = addDays(day, -1);
    }
    return null;
  }

  /**
   * Current streak counts scheduled days only. An incomplete scheduled day
   * breaks the streak; unscheduled days are skipped.
   */
  function currentStreak(habit, today = toKey()) {
    const done = new Set(habit.completions);
    let day = isScheduled(habit, today) && done.has(today) ? today : previousScheduledDay(habit, today);
    let streak = 0;
    while (day && day >= habit.createdAt && done.has(day)) {
      streak++;
      day = previousScheduledDay(habit, day);
    }
    return streak;
  }

  /** Longest run of completed scheduled days ever. */
  function bestStreak(habit) {
    const days = [...new Set(habit.completions)].filter((day) => isScheduled(habit, day)).sort();
    let best = 0;
    let run = 0;
    let prev = null;
    for (const day of days) {
      let hasMissedScheduledDay = false;
      if (prev) {
        let between = addDays(prev, 1);
        while (between < day) {
          if (isScheduled(habit, between)) {
            hasMissedScheduledDay = true;
            break;
          }
          between = addDays(between, 1);
        }
      }
      run = prev && !hasMissedScheduledDay ? run + 1 : 1;
      best = Math.max(best, run);
      prev = day;
    }
    return best;
  }

  const CATEGORIES = ['Health', 'Fitness', 'Learning', 'Career', 'Personal', 'Mindfulness', 'Finance', 'Social'];
  const TIMES = ['morning', 'afternoon', 'evening', 'anytime'];
  const DIFFICULTIES = ['easy', 'medium', 'hard'];
  const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

  function cleanName(name) {
    const clean = String(name || '').trim().replace(/\s+/g, ' ');
    if (!clean) throw new Error('Please enter a habit name.');
    if (clean.length > 60) throw new Error('Keep the habit name under 60 characters.');
    return clean;
  }

  function cleanWeekdays(weekdays) {
    const schedule = [...new Set((weekdays || []).map(Number).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))].sort();
    if (!schedule.length) throw new Error('Choose at least one day for this habit.');
    return schedule;
  }

  /** Optional settings shared by create, edit and load: always returns valid values. */
  function cleanOptions(o = {}, weekdays = [0, 1, 2, 3, 4, 5, 6]) {
    const goal = Number(o.weeklyGoal);
    return {
      timeOfDay: TIMES.includes(o.timeOfDay) ? o.timeOfDay : 'anytime',
      difficulty: DIFFICULTIES.includes(o.difficulty) ? o.difficulty : 'medium',
      // Times per week; can't exceed the number of scheduled days.
      weeklyGoal: Number.isInteger(goal) && goal >= 1 ? Math.min(goal, weekdays.length) : weekdays.length,
      reminder: TIME_RE.test(o.reminder) ? o.reminder : '',
    };
  }

  function createHabit(name, emoji = '✨', now = new Date(), category = 'Personal', weekdays = [0, 1, 2, 3, 4, 5, 6], options = {}) {
    const clean = cleanName(name);
    const schedule = cleanWeekdays(weekdays);
    return {
      id: `h_${now.getTime().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      name: clean,
      emoji: typeof emoji === 'string' && emoji ? emoji : '✨',
      category: CATEGORIES.includes(category) ? category : 'Personal',
      weekdays: schedule,
      ...cleanOptions(options, schedule),
      createdAt: toKey(now),
      completions: [],
      pauses: [],
    };
  }

  /** Applies edits to a habit, validating every field. History (completions, pauses) is kept. */
  function editHabit(habit, changes) {
    const name = cleanName(changes.name ?? habit.name);
    const weekdays = cleanWeekdays(changes.weekdays ?? habit.weekdays);
    const category = changes.category ?? habit.category;
    const emoji = changes.emoji ?? habit.emoji;
    return {
      ...habit,
      name,
      emoji: typeof emoji === 'string' && emoji ? emoji : '✨',
      category: CATEGORIES.includes(category) ? category : 'Personal',
      weekdays,
      ...cleanOptions({ ...habit, ...changes }, weekdays),
    };
  }

  // ---------- Analytics ----------
  const pct = (done, total) => (total ? Math.round((done / total) * 100) : 0);

  /** Completion across all habits for every scheduled habit-day between two keys (inclusive). */
  function rangeStats(habits, from, to) {
    let done = 0;
    let total = 0;
    for (let day = from; day <= to; day = addDays(day, 1)) {
      for (const h of habits) {
        if (h.createdAt <= day && isScheduled(h, day)) {
          total++;
          if (isDone(h, day)) done++;
        }
      }
    }
    return { done, total, percent: pct(done, total) };
  }

  /** Per-day completion for the last `n` days (oldest first). */
  function dailyStats(habits, n, today = toKey()) {
    return lastNDays(n, today).map((day) => ({ day, ...todaySummary(habits, day) }));
  }

  /** Start of the week containing `key` (weekStart: 1 = Monday, 0 = Sunday). */
  function weekStartOf(key, weekStart = 1) {
    const offset = (fromKey(key).getDay() - weekStart + 7) % 7;
    return addDays(key, -offset);
  }

  /** This week's progress for one habit toward its weekly goal. */
  function weekProgress(habit, today = toKey(), weekStart = 1) {
    const start = weekStartOf(today, weekStart);
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    const done = days.filter((d) => d <= today && isDone(habit, d)).length;
    const remaining = days.filter((d) => d >= today && d >= habit.createdAt && isScheduled(habit, d) && !isDone(habit, d)).length;
    const goal = habit.weeklyGoal || (habit.weekdays || []).length || 7;
    let status = 'behind';
    if (done >= goal) status = 'achieved';
    else if (done + remaining >= goal) status = 'on-track';
    return { done, goal, remaining, percent: Math.min(100, pct(done, goal)), status };
  }

  /** Completion rate per weekday (index 0 = Sunday) over the last `n` days. */
  function weekdayStats(habits, today = toKey(), n = 90) {
    const out = Array.from({ length: 7 }, (_, weekday) => ({ weekday, done: 0, total: 0, percent: 0 }));
    for (const day of lastNDays(n, today)) {
      if (day === today) continue; // today isn't finished yet
      const s = todaySummary(habits, day);
      const w = out[fromKey(day).getDay()];
      w.done += s.done;
      w.total += s.total;
    }
    out.forEach((w) => { w.percent = pct(w.done, w.total); });
    return out;
  }

  /** Completion rate per category over the last `n` days. */
  function categoryStats(habits, today = toKey(), n = 30) {
    const from = addDays(today, -(n - 1));
    return CATEGORIES
      .map((category) => ({ category, ...rangeStats(habits.filter((h) => h.category === category), from, today) }))
      .filter((c) => c.total);
  }

  /** Completion rate for each of the last `months` calendar months (oldest first). */
  function monthlyStats(habits, today = toKey(), months = 6) {
    const t = fromKey(today);
    return Array.from({ length: months }, (_, i) => {
      const first = new Date(t.getFullYear(), t.getMonth() - (months - 1 - i), 1);
      const from = toKey(first);
      const last = toKey(new Date(first.getFullYear(), first.getMonth() + 1, 0));
      return { month: from.slice(0, 7), ...rangeStats(habits, from, last < today ? last : today) };
    });
  }

  /** Days in a range where every scheduled habit was completed. */
  function perfectDays(habits, from, to) {
    let count = 0;
    for (let day = from; day <= to; day = addDays(day, 1)) {
      const s = todaySummary(habits, day);
      if (s.total && s.done === s.total) count++;
    }
    return count;
  }

  // ---------- My Journey ----------
  const STREAK_MILESTONES = [7, 21, 30, 66, 100, 200, 365];
  const TOTAL_MILESTONES = [1, 10, 50, 100, 250, 500, 1000];

  /** Milestones reached so far, newest first: habits started, streak milestones and completion totals. */
  function journey(habits, today = toKey()) {
    const events = [];
    for (const h of habits) {
      events.push({ date: h.createdAt, type: 'start', habitId: h.id, title: `Started “${h.name}”`, emoji: h.emoji });
      let run = 0;
      let best = 0;
      for (let day = h.createdAt; day <= today; day = addDays(day, 1)) {
        if (!isScheduled(h, day)) continue;
        if (isDone(h, day)) {
          run++;
          // Only new personal records count, so a restarted streak doesn't repeat old milestones.
          const isRecord = run > best;
          best = Math.max(best, run);
          if (isRecord && STREAK_MILESTONES.includes(run)) {
            events.push({ date: day, type: 'streak', habitId: h.id, value: run, title: `${run}-day streak on “${h.name}”`, emoji: h.emoji });
          }
        } else if (day !== today) run = 0;
      }
    }
    const all = habits.flatMap((h) => h.completions.filter((d) => d >= h.createdAt && d <= today)).sort();
    TOTAL_MILESTONES.forEach((m) => {
      if (all.length >= m) events.push({ date: all[m - 1], type: 'total', value: m, title: m === 1 ? 'First check-in completed' : `${m} check-ins completed`, emoji: '🏅' });
    });
    const order = { total: 0, streak: 1, start: 2 };
    return events.sort((a, b) => (a.date === b.date ? order[a.type] - order[b.type] : a.date < b.date ? 1 : -1));
  }

  function defaultSettings() {
    return { name: '', monthlyGoal: 80, reminders: false, weekStart: 1 };
  }

  /** Returns a new habit with `key` ticked or unticked (immutable). */
  function toggle(habit, key = toKey()) {
    if (!isScheduled(habit, key)) throw new Error('This habit is not scheduled for that day.');
    const completions = isDone(habit, key)
      ? habit.completions.filter((d) => d !== key)
      : [...habit.completions, key].sort();
    return { ...habit, completions };
  }

  /** Share of habits completed on each of the last 7 days (only counting habits that existed that day). */
  function weeklyStats(habits, today = toKey()) {
    return lastNDays(7, today).map((day) => {
      const active = habits.filter((h) => h.createdAt <= day && isScheduled(h, day));
      const done = active.filter((h) => isDone(h, day)).length;
      return { day, done, total: active.length, percent: active.length ? Math.round((done / active.length) * 100) : 0 };
    });
  }

  function todaySummary(habits, today = toKey()) {
    const scheduled = habits.filter((h) => h.createdAt <= today && isScheduled(h, today));
    const done = scheduled.filter((h) => isDone(h, today)).length;
    return { done, total: scheduled.length, percent: scheduled.length ? Math.round((done / scheduled.length) * 100) : 0 };
  }

  function adherence(habit, today = toKey(), range = 30) {
    const days = lastNDays(range, today).filter((day) => day >= habit.createdAt && isScheduled(habit, day));
    const done = days.filter((day) => isDone(habit, day)).length;
    return { done, total: days.length, percent: days.length ? Math.round((done / days.length) * 100) : 0 };
  }

  /** Validates data loaded from localStorage so corrupt data can't break the app. */
  function sanitize(data) {
    if (!data || !Array.isArray(data.habits)) return { habits: [], notes: {}, settings: sanitizeSettings(data && data.settings) };
    const KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
    const seen = new Set();
    const habits = data.habits
      .filter((h) => h && typeof h.id === 'string' && typeof h.name === 'string' && h.name.trim() && !seen.has(h.id) && seen.add(h.id))
      .map((h) => {
        let weekdays = Array.isArray(h.weekdays)
          ? [...new Set(h.weekdays.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))].sort()
          : [0, 1, 2, 3, 4, 5, 6];
        if (!weekdays.length) weekdays = [0, 1, 2, 3, 4, 5, 6];
        return {
        id: h.id,
        name: h.name.trim().replace(/\s+/g, ' ').slice(0, 60),
        emoji: typeof h.emoji === 'string' && h.emoji ? h.emoji.slice(0, 8) : '✨',
        category: CATEGORIES.includes(h.category) ? h.category : 'Personal',
        weekdays,
        ...cleanOptions(h, weekdays),
        createdAt: KEY_RE.test(h.createdAt) ? h.createdAt : toKey(),
        completions: Array.isArray(h.completions) ? [...new Set(h.completions.filter((d) => KEY_RE.test(d)))].sort() : [],
        pauses: Array.isArray(h.pauses)
          ? h.pauses
            .filter((p) => p && KEY_RE.test(p.from) && (p.to === null || (KEY_RE.test(p.to) && p.to >= p.from)))
            .map((p) => ({ from: p.from, to: p.to }))
          : [],
        };
      });
    const notes = {};
    if (data.notes && typeof data.notes === 'object' && !Array.isArray(data.notes)) {
      for (const [key, text] of Object.entries(data.notes)) {
        if (KEY_RE.test(key) && typeof text === 'string' && text.trim()) notes[key] = text.slice(0, 1000);
      }
    }
    return { habits, notes, settings: sanitizeSettings(data.settings) };
  }

  function sanitizeSettings(s) {
    const d = defaultSettings();
    if (!s || typeof s !== 'object') return d;
    const goal = Number(s.monthlyGoal);
    return {
      name: typeof s.name === 'string' ? s.name.trim().slice(0, 30) : d.name,
      monthlyGoal: Number.isInteger(goal) && goal >= 10 && goal <= 100 ? goal : d.monthlyGoal,
      reminders: s.reminders === true,
      weekStart: s.weekStart === 0 ? 0 : 1,
    };
  }

  const api = {
    DAY_MS, CATEGORIES, TIMES, DIFFICULTIES, toKey, fromKey, addDays, lastNDays, isDone, isScheduled, isPaused, pause, resume,
    dayStatus, monthDays, dayLevel, toCSV, currentStreak, bestStreak, createHabit, editHabit, toggle, weeklyStats, todaySummary,
    adherence, rangeStats, dailyStats, weekStartOf, weekProgress, weekdayStats, categoryStats, monthlyStats, perfectDays, journey,
    defaultSettings, sanitize, sanitizeSettings,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Habits = api;
})(typeof window !== 'undefined' ? window : globalThis);
