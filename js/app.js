/* Habitual: UI layer. All habit rules live in js/habits.js (window.Habits). */
(function () {
  'use strict';

  const H = window.Habits;
  const STORAGE_KEY = 'habit-tracker:v1';
  const THEME_KEY = 'habit-tracker:theme';
  const REMINDED_KEY = 'habit-tracker:reminded';
  const RING_LENGTH = 2 * Math.PI * 52;
  const EMOJIS = ['✨', '💧', '📚', '💻', '🏃', '🧘', '🥗', '😴', '✍️', '🎸', '🌱', '💊', '🏋️', '🚶', '🧠', '💰', '🎨', '📵', '🙏', '🦷', '☀️', '🍎', '🎯', '📞'];
  const TIME_LABELS = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', anytime: 'Anytime' };
  const TIME_ORDER = ['morning', 'afternoon', 'evening', 'anytime'];
  const DIFF_LABELS = { easy: 'Easy', medium: 'Medium', hard: 'Challenging' };
  const STATUS = {
    done: { text: 'Done', icon: 'check' },
    missed: { text: 'Missed', icon: 'x' },
    pending: { text: 'Not done yet', icon: 'clock' },
    rest: { text: 'Rest day', icon: 'moon' },
    paused: { text: 'Paused', icon: 'pause' },
  };
  const STREAK_MILESTONES = [7, 21, 30, 66, 100, 200, 365];
  const SUGGESTIONS = [
    { name: 'Drink 2L of water', emoji: '💧', category: 'Health', timeOfDay: 'anytime', difficulty: 'easy' },
    { name: 'Read for 20 minutes', emoji: '📚', category: 'Learning', timeOfDay: 'evening', difficulty: 'medium' },
    { name: 'Code for 1 hour', emoji: '💻', category: 'Career', timeOfDay: 'afternoon', difficulty: 'hard' },
    { name: 'Exercise for 30 minutes', emoji: '🏃', category: 'Fitness', timeOfDay: 'morning', difficulty: 'hard' },
    { name: 'Meditate for 10 minutes', emoji: '🧘', category: 'Mindfulness', timeOfDay: 'morning', difficulty: 'easy' },
    { name: 'No phone after 10pm', emoji: '📵', category: 'Personal', timeOfDay: 'evening', difficulty: 'medium' },
    { name: 'Track my spending', emoji: '💰', category: 'Finance', timeOfDay: 'evening', difficulty: 'easy' },
    { name: 'Message a friend', emoji: '📞', category: 'Social', timeOfDay: 'anytime', difficulty: 'easy' },
  ];
  const QUOTES = [
    'Small steps every day add up to big results.',
    'You don’t have to be perfect, just consistent.',
    'Show up today. Future you will be grateful.',
    'Progress, not perfection.',
    'Missing once is an accident. Missing twice is the start of a new habit. Get back on track today.',
    'Make it easy to start. The rest follows.',
    'Every check mark is a vote for the person you want to become.',
    'Motivation gets you going. Habit keeps you going.',
    'Done is better than perfect.',
    'Be proud of how far you’ve come, and keep going.',
    'The best time to start was yesterday. The next best time is now.',
    'Focus on the streak, not the finish line.',
  ];
  const NAV = [
    { id: 'dashboard', label: 'Dashboard', short: 'Home', icon: 'home' },
    { id: 'habits', label: 'My Habits', short: 'Habits', icon: 'list' },
    { id: 'calendar', label: 'Calendar', short: 'Calendar', icon: 'calendar' },
    { id: 'analytics', label: 'Analytics', short: 'Stats', icon: 'chart' },
    { id: 'goals', label: 'Goals', short: 'Goals', icon: 'target' },
    { id: 'journey', label: 'My Journey', short: 'Journey', icon: 'flag' },
    { id: 'settings', label: 'Settings', short: 'Settings', icon: 'settings' },
  ];

  // ---------- Helpers ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (name, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const pad = (n) => String(n).padStart(2, '0');
  const fmt = (key, opts) => H.fromKey(key).toLocaleDateString(undefined, opts);
  const longDate = (key) => fmt(key, { weekday: 'long', day: 'numeric', month: 'long' });
  const shortDate = (key) => fmt(key, { day: 'numeric', month: 'short' });
  const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const WEEKDAY_LONG = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
  const weekOrder = () => (state.settings.weekStart === 0 ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0]);
  const scheduleText = (h) => (h.weekdays.length === 7 ? 'Every day'
    : h.weekdays.join() === '1,2,3,4,5' ? 'Weekdays'
      : h.weekdays.join() === '0,6' ? 'Weekends'
        : weekOrder().filter((d) => h.weekdays.includes(d)).map((d) => WEEKDAY_SHORT[d]).join(', '));

  // ---------- State & persistence ----------
  let state = load();
  let today = H.toKey();
  let view = 'dashboard';
  let selectedDay = today;
  let calView = monthOf(today);
  let calHabit = 'all';
  let analyticsRange = 30;
  let journeyAll = false;
  const filters = { q: '', status: 'all', category: 'all', sort: 'custom' };
  let editingId = null;
  let dialogEmoji = '✨';
  let undo = null;
  let toastTimer = null;

  function monthOf(key) { const d = H.fromKey(key); return { year: d.getFullYear(), month: d.getMonth() }; }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return H.sanitize(raw ? JSON.parse(raw) : null);
    } catch (e) {
      return H.sanitize(null);
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, habits: state.habits, notes: state.notes, settings: state.settings }));
      $('storage-warning').hidden = true;
    } catch (e) {
      $('storage-warning').hidden = false;
    }
  }

  function commit(next) {
    state = { ...state, ...next };
    save();
    render();
  }
  const update = (habits) => commit({ habits });
  const updateSettings = (changes) => commit({ settings: { ...state.settings, ...changes } });

  function saveNote(key, text) {
    const notes = { ...state.notes };
    if (text.trim()) notes[key] = text.slice(0, 1000);
    else delete notes[key];
    state = { ...state, notes };
    save();
  }

  // ---------- Small UI builders ----------
  function kpi({ label, value, sub = '', icon, tone = 'primary' }) {
    return `<div class="kpi">
      <div class="kpi__icon kpi__icon--${tone}">${ic(icon)}</div>
      <div class="kpi__body"><span class="kpi__label">${esc(label)}</span><strong class="kpi__value">${esc(value)}</strong>${sub ? `<span class="kpi__sub">${sub}</span>` : ''}</div>
    </div>`;
  }

  function trend(delta, unit = 'pts') {
    if (delta === null || Number.isNaN(delta)) return '';
    if (delta === 0) return '<span class="trend">No change</span>';
    return `<span class="trend trend--${delta > 0 ? 'up' : 'down'}">${ic(delta > 0 ? 'up' : 'down')}${Math.abs(delta)} ${unit}</span>`;
  }

  function emptyBlock(title, text, action = '') {
    return `<div class="empty-block"><div class="empty-block__icon">${ic('spark')}</div><strong>${esc(title)}</strong><p>${esc(text)}</p>${action}</div>`;
  }
  const newHabitBtn = (label = 'Create your first habit') => `<button type="button" class="btn btn--primary btn--sm" data-action="new-habit">${ic('plus')}${esc(label)}</button>`;

  /** Vertical bar chart. Single series, so one hue and no legend; values are 0–100%. */
  function vchart(items, { avg = null, labelEvery = 1 } = {}) {
    if (!items.some((it) => !it.empty)) return emptyBlock('No data yet', 'Complete a few check-ins and your chart will appear here.');
    const cols = items.map((it) => `<div class="vchart__col${it.current ? ' is-current' : ''}" data-tip="${esc(it.tip)}">
        <div class="vchart__bar${it.empty ? ' is-empty' : ''}" style="height:${it.empty ? 0 : Math.max(it.value, 1.5)}%"></div>
      </div>`).join('');
    const labels = items.map((it, i) => `<span class="${it.current ? 'is-current' : ''}">${i % labelEvery === 0 || it.current ? esc(it.label) : ''}</span>`).join('');
    return `<div class="vchart" style="--cols:${items.length}">
      <div class="vchart__y" aria-hidden="true"><span>100%</span><span>50%</span><span>0%</span></div>
      <div class="vchart__plot">
        <div class="vchart__grid" aria-hidden="true"><i></i><i></i><i></i></div>
        ${avg !== null ? `<div class="vchart__avg" style="bottom:${avg}%" aria-hidden="true"><span>Avg ${avg}%</span></div>` : ''}
        <div class="vchart__bars${items.length > 40 ? ' is-dense' : ''}">${cols}</div>
      </div>
      <span></span>
      <div class="vchart__x" aria-hidden="true">${labels}</div>
    </div>`;
  }

  /** Horizontal bar list (label, bar, value). */
  function hbars(rows) {
    return `<div class="hbars">${rows.map((r) => `<div class="hbar" data-tip="${esc(r.tip || '')}">
      <div class="hbar__label">${r.label}</div>
      <div class="hbar__track"><i style="width:${r.value}%"></i></div>
      <strong class="hbar__value">${esc(r.valueText)}</strong>
    </div>`).join('')}</div>`;
  }

  function meter(percent, extraClass = '') {
    return `<div class="meter ${extraClass}"><i style="width:${Math.min(100, Math.max(0, percent))}%"></i></div>`;
  }

  // ---------- Rendering ----------
  function render() {
    const sum = H.todaySummary(state.habits, today);
    $('topbar-date').textContent = longDate(today);
    $('side-progress-bar').style.width = `${sum.percent}%`;
    $('side-progress-text').textContent = sum.total ? `${sum.done} of ${sum.total} done · ${sum.percent}%` : 'Nothing scheduled today';
    const left = sum.total - sum.done;
    document.querySelectorAll('[data-badge="dashboard"]').forEach((b) => { b.textContent = left > 0 ? String(left) : ''; b.hidden = left <= 0; });
    const name = state.settings.name;
    const avatar = $('avatar');
    avatar.innerHTML = name ? esc(name.trim().charAt(0).toUpperCase()) : ic('settings');

    ({ dashboard: renderDashboard, habits: renderHabits, calendar: renderCalendar, analytics: renderAnalytics,
      goals: renderGoals, journey: renderJourney, settings: renderSettings })[view]();
  }

  // ----- Dashboard -----
  function greetingWord() {
    const hour = new Date().getHours();
    if (hour < 5) return 'Up late';
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }

  function renderDashboard() {
    const { habits, settings } = state;
    const sum = H.todaySummary(habits, today);
    const name = settings.name;
    $('dash-date').textContent = longDate(today);
    $('dash-greeting').textContent = `${greetingWord()}${name ? `, ${name}` : ''} 👋`;
    let headline;
    if (!habits.length) headline = 'Welcome to Habitual. Create a habit to get started.';
    else if (!sum.total) headline = 'Nothing scheduled today. Enjoy your rest day.';
    else if (sum.done === sum.total) headline = 'Perfect day! Every habit is done. 🎉';
    else headline = `Here’s your progress for today: ${sum.total - sum.done} left to go.`;
    $('dash-headline').textContent = headline;
    const dayNumber = Math.floor(H.fromKey(today).getTime() / H.DAY_MS);
    $('dash-quote').textContent = `“${QUOTES[((dayNumber % QUOTES.length) + QUOTES.length) % QUOTES.length]}”`;
    $('ring-value').style.strokeDashoffset = String(RING_LENGTH * (1 - sum.percent / 100));
    $('ring-percent').textContent = `${sum.percent}%`;
    $('dash-ring').setAttribute('aria-label', `${sum.done} of ${sum.total} habits done today`);

    // KPIs
    const thisWeek = H.rangeStats(habits, H.addDays(today, -6), today);
    const lastWeek = H.rangeStats(habits, H.addDays(today, -13), H.addDays(today, -7));
    const bestActive = habits.reduce((m, h) => Math.max(m, H.currentStreak(h, today)), 0);
    const bestEver = habits.reduce((m, h) => Math.max(m, H.bestStreak(h)), 0);
    const monthStart = `${today.slice(0, 7)}-01`;
    const monthDone = habits.reduce((n, h) => n + h.completions.filter((d) => d >= monthStart && d <= today).length, 0);
    const perfect = H.perfectDays(habits, monthStart, today);
    $('dash-kpis').innerHTML = [
      kpi({ label: 'Completed today', value: `${sum.done}/${sum.total}`, sub: `${sum.percent}% of today’s habits`, icon: 'check', tone: 'success' }),
      kpi({ label: 'Current streak', value: plural(bestActive, 'day'), sub: `Best ever: ${plural(bestEver, 'day')}`, icon: 'flame', tone: 'flame' }),
      kpi({ label: 'Weekly consistency', value: `${thisWeek.percent}%`, sub: lastWeek.total ? `${trend(thisWeek.percent - lastWeek.percent)} vs last week` : 'Last 7 days', icon: 'chart', tone: 'primary' }),
      kpi({ label: 'Check-ins this month', value: String(monthDone), sub: `${plural(perfect, 'perfect day')}`, icon: 'trophy', tone: 'violet' }),
    ].join('');

    // Today's habits grouped by time of day
    const scheduled = habits.filter((h) => h.createdAt <= today && H.isScheduled(h, today));
    const paused = habits.filter((h) => H.isPaused(h, today)).length;
    const off = habits.length - scheduled.length - paused;
    $('dash-today-sub').textContent = habits.length
      ? `${sum.done} of ${sum.total} completed${off ? ` · ${off} not scheduled today` : ''}${paused ? ` · ${paused} paused` : ''}`
      : 'No habits yet';
    if (!habits.length) {
      $('dash-today').innerHTML = emptyBlock('Start your first habit', 'Small daily wins add up to big changes. Pick something simple to begin.', newHabitBtn());
    } else if (!scheduled.length) {
      $('dash-today').innerHTML = emptyBlock('Rest day', 'None of your habits are scheduled for today.');
    } else {
      $('dash-today').innerHTML = TIME_ORDER.map((t) => {
        const group = scheduled.filter((h) => h.timeOfDay === t);
        if (!group.length) return '';
        return `<div class="today-group"><h3>${TIME_LABELS[t]}</h3><ul class="today-list">${group.map((h) => {
          const done = H.isDone(h, today);
          const streak = H.currentStreak(h, today);
          return `<li class="today-item${done ? ' is-done' : ''}" data-id="${h.id}">
            <button type="button" class="check" data-action="toggle-today" aria-pressed="${done}" aria-label="${done ? 'Unmark' : 'Mark'} ${esc(h.name)} as done">${ic('check')}</button>
            <span class="today-item__emoji" aria-hidden="true">${esc(h.emoji)}</span>
            <span class="today-item__text"><strong>${esc(h.name)}</strong><small>${esc(h.category)} · ${TIME_LABELS[h.timeOfDay]}${h.reminder ? ` · ${h.reminder}` : ''}</small></span>
            ${streak ? `<span class="streak-pill" title="Current streak">${ic('flame')}${streak}</span>` : ''}
          </li>`;
        }).join('')}</ul></div>`;
      }).join('');
    }

    // Last 7 days
    const week = H.dailyStats(habits, 7, today);
    $('dash-week-sub').textContent = `${thisWeek.percent}% of scheduled habits completed`;
    $('dash-week').innerHTML = vchart(week.map((d) => ({
      value: d.percent, empty: !d.total, current: d.day === today,
      label: d.day === today ? 'Today' : fmt(d.day, { weekday: 'short' }),
      tip: `${longDate(d.day)}: ${d.total ? `${d.done} of ${d.total} done (${d.percent}%)` : 'nothing scheduled'}`,
    })));
    $('dash-week').setAttribute('role', 'img');
    $('dash-week').setAttribute('aria-label', week.map((d) => `${fmt(d.day, { weekday: 'long' })}: ${d.percent}%`).join(', '));

    // Top streaks
    const top = habits.map((h) => ({ h, s: H.currentStreak(h, today) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 5);
    $('dash-streaks').innerHTML = top.length
      ? `<ol class="rank-list">${top.map(({ h, s }, i) => `<li><span class="rank-list__n">${i + 1}</span><span class="rank-list__emoji" aria-hidden="true">${esc(h.emoji)}</span><span class="rank-list__name">${esc(h.name)}</span><span class="streak-pill">${ic('flame')}${plural(s, 'day')}</span></li>`).join('')}</ol>`
      : '<p class="muted small">Complete a habit two days in a row to start a streak.</p>';

    if (document.activeElement !== $('dash-note')) $('dash-note').value = state.notes[today] || '';
  }

  // ----- My Habits -----
  function renderHabits() {
    const { habits } = state;
    const q = filters.q;
    let list = habits.filter((h) => {
      if (q && !`${h.name} ${h.category}`.toLowerCase().includes(q)) return false;
      if (filters.category !== 'all' && h.category !== filters.category) return false;
      const paused = H.isPaused(h, today);
      switch (filters.status) {
        case 'todo': return H.isScheduled(h, today) && !H.isDone(h, today);
        case 'done': return H.isDone(h, today);
        case 'active': return !paused;
        case 'paused': return paused;
        default: return true;
      }
    });
    const rate = (h) => H.adherence(h, today, 30).percent;
    if (filters.sort === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    if (filters.sort === 'streak') list = [...list].sort((a, b) => H.currentStreak(b, today) - H.currentStreak(a, today));
    if (filters.sort === 'rate') list = [...list].sort((a, b) => rate(b) - rate(a));
    if (filters.sort === 'time') list = [...list].sort((a, b) => TIME_ORDER.indexOf(a.timeOfDay) - TIME_ORDER.indexOf(b.timeOfDay));

    $('habit-count').textContent = habits.length ? `Showing ${list.length} of ${plural(habits.length, 'habit')}` : '';
    const empty = $('habits-empty');
    empty.hidden = list.length > 0;
    empty.innerHTML = habits.length
      ? emptyBlock('No matching habits', 'Try a different search or filter.')
      : emptyBlock('No habits yet', 'Create your first habit to start building a routine.', newHabitBtn());

    $('habit-list').innerHTML = list.map((h) => {
      const done = H.isDone(h, today);
      const paused = H.isPaused(h, today);
      const scheduledToday = H.isScheduled(h, today);
      const streak = H.currentStreak(h, today);
      const best = H.bestStreak(h);
      const adh = H.adherence(h, today, 30);
      const wk = H.weekProgress(h, today, state.settings.weekStart);
      const name = esc(h.name);
      const dots = H.lastNDays(7, today).map((key) => {
        const status = H.dayStatus(h, key, today);
        const can = status === 'done' || status === 'missed' || status === 'pending';
        const label = `${longDate(key)}: ${status === 'none' ? 'before this habit started' : STATUS[status].text}`;
        return `<button type="button" class="dot dot--${status}${key === today ? ' is-today' : ''}" data-action="toggle-day" data-day="${key}"
          aria-pressed="${status === 'done'}" aria-label="${esc(label)}" data-tip="${esc(label)}" ${can ? '' : 'disabled'}>
          <span class="dot__label" aria-hidden="true">${key === today ? 'Today' : fmt(key, { weekday: 'narrow' })}</span>
          <span class="dot__box">${ic(status === 'paused' ? 'pause' : 'check')}</span>
        </button>`;
      }).join('');
      return `<li class="hcard${done ? ' is-done' : ''}${paused ? ' is-paused' : ''}" data-id="${h.id}">
        <div class="hcard__top">
          <div class="hcard__emoji" aria-hidden="true">${esc(h.emoji)}</div>
          <div class="hcard__info">
            <h3 class="hcard__name">${name}</h3>
            <div class="tags">
              <span class="tag tag--cat">${esc(h.category)}</span>
              <span class="tag">${ic('clock')}${TIME_LABELS[h.timeOfDay]}</span>
              <span class="tag tag--diff tag--${h.difficulty}" title="Difficulty"><i></i><i></i><i></i>${DIFF_LABELS[h.difficulty]}</span>
              ${h.reminder ? `<span class="tag" title="Reminder">${ic('bell')}${esc(h.reminder)}</span>` : ''}
              ${paused ? `<span class="tag tag--paused">${ic('pause')}Paused</span>` : ''}
            </div>
          </div>
          <button type="button" class="check check--lg" data-action="toggle-today" aria-pressed="${done}" ${scheduledToday ? '' : 'disabled'}
            aria-label="${scheduledToday ? `${done ? 'Unmark' : 'Mark'} ${name} as done today` : `${name} is ${paused ? 'paused' : 'not scheduled today'}`}"
            data-tip="${scheduledToday ? (done ? 'Done today. Click to undo.' : 'Mark as done') : paused ? 'Paused' : 'Not scheduled today'}">${ic('check')}</button>
        </div>
        <dl class="hcard__stats">
          <div><dt>Streak</dt><dd class="${streak ? 'is-flame' : ''}">${streak ? ic('flame') : ''}${plural(streak, 'day')}</dd></div>
          <div><dt>Best</dt><dd>${plural(best, 'day')}</dd></div>
          <div><dt>30-day rate</dt><dd>${adh.total ? `${adh.percent}%` : '—'}</dd></div>
          <div><dt>Schedule</dt><dd>${esc(scheduleText(h))}</dd></div>
        </dl>
        <div class="hcard__goal">
          <span>This week</span>
          ${meter(wk.percent, wk.status === 'achieved' ? 'meter--success' : '')}
          <strong>${wk.done}/${wk.goal}</strong>
        </div>
        <div class="hcard__foot">
          <div class="dots" role="group" aria-label="Last 7 days for ${name}">${dots}</div>
          <div class="hcard__actions">
            <button type="button" class="icon-btn icon-btn--sm icon-btn--plain" data-action="edit" aria-label="Edit ${name}" data-tip="Edit">${ic('edit')}</button>
            <button type="button" class="icon-btn icon-btn--sm icon-btn--plain" data-action="${paused ? 'resume' : 'pause'}" aria-label="${paused ? 'Resume' : 'Pause'} ${name}" data-tip="${paused ? 'Resume' : 'Pause (streak stays safe)'}">${ic(paused ? 'play' : 'pause')}</button>
            <button type="button" class="icon-btn icon-btn--sm icon-btn--plain icon-btn--danger" data-action="remove" aria-label="Delete ${name}" data-tip="Delete">${ic('trash')}</button>
          </div>
        </div>
      </li>`;
    }).join('');
  }

  // ----- Calendar -----
  function heatClass(done, total, key) {
    if (!total) return 'h0';
    if (done === total) return 'h4';
    if (key === today) return 'h-pending';
    const r = done / total;
    return r === 0 ? 'h1' : r < 0.5 ? 'h2' : 'h3';
  }

  function renderCalendar() {
    const { year, month } = calView;
    const subject = calHabit === 'all' ? state.habits : state.habits.filter((h) => h.id === calHabit);
    const sel = $('cal-habit');
    sel.innerHTML = `<option value="all">All habits</option>${state.habits.map((h) => `<option value="${h.id}">${esc(h.emoji)} ${esc(h.name)}</option>`).join('')}`;
    if (!subject.length && calHabit !== 'all') calHabit = 'all';
    sel.value = calHabit;

    const days = H.monthDays(year, month);
    const order = weekOrder();
    $('cal-weekdays').innerHTML = order.map((d) => `<span>${WEEKDAY_SHORT[d]}</span>`).join('');
    const leading = order.indexOf(H.fromKey(days[0]).getDay());
    $('cal-month').textContent = new Date(year, month, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    $('cal-next').disabled = days[0].slice(0, 7) >= today.slice(0, 7);

    const cells = days.map((key) => {
      const future = key > today;
      const { done, total } = future ? { done: 0, total: 0 } : H.todaySummary(subject, key);
      const cls = future ? 'is-future' : heatClass(done, total, key);
      const label = `${longDate(key)}: ${future ? 'upcoming' : total ? `${done} of ${total} done` : 'nothing scheduled'}${state.notes[key] ? ' · has a note' : ''}`;
      return `<button type="button" class="cal-day ${cls}${key === today ? ' is-today' : ''}${key === selectedDay ? ' is-selected' : ''}"
        data-day="${key}" aria-label="${esc(label)}" aria-pressed="${key === selectedDay}" data-tip="${esc(label)}" ${future ? 'disabled' : ''}>
        <span>${H.fromKey(key).getDate()}</span>${state.notes[key] ? '<i class="cal-day__note" aria-hidden="true"></i>' : ''}
      </button>`;
    });
    $('cal-grid').innerHTML = '<span></span>'.repeat(leading) + cells.join('');

    const last = days[days.length - 1] < today ? days[days.length - 1] : today;
    const inRange = days[0] <= today;
    const stats = inRange ? H.rangeStats(subject, days[0], last) : { percent: 0, total: 0 };
    const perfect = inRange ? H.perfectDays(subject, days[0], last) : 0;
    const notes = days.filter((d) => state.notes[d]).length;
    $('cal-caption').textContent = calHabit === 'all' ? 'All habits' : `${subject[0].emoji} ${subject[0].name}`;
    $('cal-stats').innerHTML = `
      <div><span>Completion</span><strong>${stats.total ? `${stats.percent}%` : '—'}</strong></div>
      <div><span>Perfect days</span><strong>${perfect}</strong></div>
      <div><span>Notes</span><strong>${notes}</strong></div>`;
    renderDayPanel();
  }

  function renderDayPanel() {
    $('day-title').textContent = selectedDay === today ? 'Today' : fmt(selectedDay, { weekday: 'long' });
    $('day-sub').textContent = fmt(selectedDay, { day: 'numeric', month: 'long', year: 'numeric' });
    const rows = state.habits.map((h) => ({ h, status: H.dayStatus(h, selectedDay, today) })).filter(({ status }) => status !== 'none');
    $('day-list').innerHTML = rows.length
      ? rows.map(({ h, status }) => `<li class="st-${status}"><span class="status-list__name"><span aria-hidden="true">${esc(h.emoji)}</span>${esc(h.name)}</span><span class="status-pill status-pill--${status}">${ic(STATUS[status].icon)}${STATUS[status].text}</span></li>`).join('')
      : '<li class="status-list__empty">No habits were tracked on this day.</li>';
    if (document.activeElement !== $('day-note')) $('day-note').value = state.notes[selectedDay] || '';
  }

  // ----- Analytics -----
  function renderAnalytics() {
    const { habits } = state;
    const n = analyticsRange;
    const from = H.addDays(today, -(n - 1));
    const range = H.rangeStats(habits, from, today);
    const prev = H.rangeStats(habits, H.addDays(from, -n), H.addDays(from, -1));
    const perfect = H.perfectDays(habits, from, today);
    const bestEver = habits.reduce((m, h) => Math.max(m, H.bestStreak(h)), 0);
    const td = H.todaySummary(habits, today);
    const missed = range.total - range.done - (td.total - td.done); // today's unfinished habits aren't "missed" yet

    document.querySelectorAll('#an-range [data-range]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.range) === n)));
    $('an-kpis').innerHTML = [
      kpi({ label: 'Completion rate', value: `${range.percent}%`, sub: prev.total ? `${trend(range.percent - prev.percent)} vs previous ${n} days` : `Last ${n} days`, icon: 'chart' }),
      kpi({ label: 'Check-ins', value: String(range.done), sub: `of ${range.total} scheduled`, icon: 'check', tone: 'success' }),
      kpi({ label: 'Missed', value: String(Math.max(0, missed)), sub: `Scheduled but not done`, icon: 'alert', tone: 'danger' }),
      kpi({ label: 'Perfect days', value: String(perfect), sub: `Longest streak: ${plural(bestEver, 'day')}`, icon: 'trophy', tone: 'violet' }),
    ].join('');

    const daily = H.dailyStats(habits, n, today);
    const active = daily.filter((d) => d.total);
    const avg = active.length ? Math.round(active.reduce((a, d) => a + d.percent, 0) / active.length) : null;
    $('an-trend-sub').textContent = active.length ? `Average ${avg}% per day over the last ${n} days` : `Last ${n} days`;
    $('an-trend').innerHTML = vchart(daily.map((d) => ({
      value: d.percent, empty: !d.total, current: d.day === today,
      label: n === 7 ? fmt(d.day, { weekday: 'short' }) : shortDate(d.day),
      tip: `${longDate(d.day)}: ${d.total ? `${d.done} of ${d.total} done (${d.percent}%)` : 'nothing scheduled'}`,
    })), { avg, labelEvery: n === 7 ? 1 : n === 30 ? 5 : 15 });

    // Weekday
    const wd = H.weekdayStats(habits, today, Math.max(n, 28));
    const ordered = weekOrder().map((d) => wd[d]);
    const withData = ordered.filter((w) => w.total);
    if (withData.length >= 2) {
      const best = withData.reduce((a, b) => (b.percent > a.percent ? b : a));
      const worst = withData.reduce((a, b) => (b.percent < a.percent ? b : a));
      $('an-weekday-sub').textContent = best.percent === worst.percent ? 'Equally consistent every day' : `Strongest on ${WEEKDAY_LONG[best.weekday]}, weakest on ${WEEKDAY_LONG[worst.weekday]}`;
    } else $('an-weekday-sub').textContent = `Based on the last ${Math.max(n, 28)} days`;
    $('an-weekday').innerHTML = vchart(ordered.map((w) => ({
      value: w.percent, empty: !w.total, label: WEEKDAY_SHORT[w.weekday],
      tip: `${WEEKDAY_LONG[w.weekday]}: ${w.total ? `${w.percent}% (${w.done} of ${w.total})` : 'no data'}`,
    })));

    // Categories
    const cats = H.categoryStats(habits, today, n).sort((a, b) => b.percent - a.percent);
    $('an-cat-sub').textContent = `Completion rate · last ${n} days`;
    $('an-cats').innerHTML = cats.length
      ? hbars(cats.map((c) => ({ label: `<span>${esc(c.category)}</span>`, value: c.percent, valueText: `${c.percent}%`, tip: `${c.category}: ${c.done} of ${c.total} done` })))
      : emptyBlock('No data yet', 'Category results appear after your first check-ins.');

    // Months
    const months = H.monthlyStats(habits, today, 6);
    $('an-months').innerHTML = vchart(months.map((m) => {
      const label = new Date(Number(m.month.slice(0, 4)), Number(m.month.slice(5)) - 1, 1).toLocaleDateString(undefined, { month: 'short' });
      return { value: m.percent, empty: !m.total, current: m.month === today.slice(0, 7), label,
        tip: `${label}: ${m.total ? `${m.percent}% (${m.done} of ${m.total})` : 'no habits yet'}` };
    }));

    // Ranking
    const ranked = habits.map((h) => ({ h, a: H.adherence(h, today, n) })).filter((x) => x.a.total)
      .sort((a, b) => b.a.percent - a.a.percent || b.a.done - a.a.done);
    $('an-rank-sub').textContent = `Completion across scheduled days · last ${n} days`;
    $('an-rank').innerHTML = ranked.length
      ? hbars(ranked.map(({ h, a }) => ({
        label: `<span class="hbar__emoji" aria-hidden="true">${esc(h.emoji)}</span><span class="hbar__name">${esc(h.name)}${a.percent < 50 ? `<em class="flag-weak">${ic('alert')}Needs attention</em>` : ''}</span>`,
        value: a.percent, valueText: `${a.percent}%`, tip: `${h.name}: ${a.done} done, ${a.total - a.done} missed`,
      })))
      : emptyBlock('No data yet', 'Your habits will be ranked here once you start checking in.');
  }

  // ----- Goals -----
  function renderGoals() {
    const { habits, settings } = state;
    const goal = settings.monthlyGoal;
    const t = H.fromKey(today);
    const first = `${today.slice(0, 7)}-01`;
    const last = H.toKey(new Date(t.getFullYear(), t.getMonth() + 1, 0));
    const sofar = H.rangeStats(habits, first, today);
    let remaining = 0;
    for (let d = H.addDays(today, 1); d <= last; d = H.addDays(d, 1)) remaining += habits.filter((h) => h.createdAt <= d && H.isScheduled(h, d)).length;
    const td = H.todaySummary(habits, today);
    const canDo = remaining + (td.total - td.done);
    const needed = Math.ceil((goal / 100) * (sofar.total + remaining)) - sofar.done;
    const daysLeft = Math.round((H.fromKey(last) - H.fromKey(today)) / H.DAY_MS) + 1;
    let message;
    let tone = 'primary';
    if (!habits.length) message = 'Create a habit to start working toward your monthly goal.';
    else if (needed <= 0) { message = 'Goal secured for this month. Fantastic consistency! 🎉'; tone = 'success'; }
    else if (needed > canDo) { message = 'Your goal is out of reach this month. Finish strong anyway, because every check-in still counts.'; tone = 'danger'; }
    else message = `Complete ${needed} of your ${canDo} remaining check-ins this month (${Math.round((needed / canDo) * 100)}%) to reach your goal.`;
    const options = Array.from({ length: 11 }, (_, i) => 50 + i * 5).map((v) => `<option value="${v}" ${v === goal ? 'selected' : ''}>${v}%</option>`).join('');

    $('goal-month').innerHTML = `
      <div class="goal-month__head">
        <div>
          <p class="eyebrow">${t.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })} · ${plural(daysLeft, 'day')} left</p>
          <h2 class="goal-month__title">Monthly completion goal</h2>
        </div>
        <label class="select-field select-field--inline"><span>Target</span><select id="goal-target">${options}</select></label>
      </div>
      <div class="goal-month__body">
        <div class="goal-month__value"><strong>${sofar.total ? `${sofar.percent}%` : '—'}</strong><span>completed so far · target ${goal}%</span></div>
        <div class="goal-bar" role="img" aria-label="${sofar.percent}% completed, target ${goal}%">
          <i class="goal-bar__fill${sofar.percent >= goal ? ' is-met' : ''}" style="width:${sofar.percent}%"></i>
          <span class="goal-bar__target" style="left:${goal}%"><b>Target</b></span>
        </div>
        <p class="goal-month__msg goal-month__msg--${tone}">${ic(tone === 'danger' ? 'alert' : tone === 'success' ? 'trophy' : 'target')}${esc(message)}</p>
      </div>`;

    const ws = settings.weekStart;
    const start = H.weekStartOf(today, ws);
    const list = habits.filter((h) => !H.isPaused(h, today)).map((h) => ({ h, p: H.weekProgress(h, today, ws) }));
    const achieved = list.filter((x) => x.p.status === 'achieved').length;
    $('goal-week-sub').textContent = list.length ? `${achieved} of ${list.length} achieved · week of ${shortDate(start)}` : `Week of ${shortDate(start)}`;
    const label = { achieved: ['Achieved', 'trophy'], 'on-track': ['On track', 'check'], behind: ['Behind', 'alert'] };
    $('goal-week').innerHTML = list.length
      ? `<ul class="goal-list">${list.map(({ h, p }) => `<li data-id="${h.id}">
          <span class="goal-list__emoji" aria-hidden="true">${esc(h.emoji)}</span>
          <div class="goal-list__main">
            <div class="goal-list__row"><strong>${esc(h.name)}</strong><span class="status-pill status-pill--${p.status}">${ic(label[p.status][1])}${label[p.status][0]}</span></div>
            <div class="goal-list__row">${meter(p.percent, p.status === 'achieved' ? 'meter--success' : p.status === 'behind' ? 'meter--danger' : '')}<span class="goal-list__count">${p.done}/${p.goal}</span></div>
            <small class="muted">Goal: ${p.goal}× per week · ${esc(scheduleText(h))}${p.status !== 'achieved' ? ` · ${plural(p.remaining, 'chance')} left this week` : ''}</small>
          </div>
          <button type="button" class="icon-btn icon-btn--sm icon-btn--plain" data-action="edit" aria-label="Edit goal for ${esc(h.name)}" data-tip="Edit goal">${ic('edit')}</button>
        </li>`).join('')}</ul>`
      : emptyBlock('No active habits', 'Weekly goals appear for each active habit.', habits.length ? '' : newHabitBtn());
  }

  // ----- Journey -----
  function renderJourney() {
    const { habits } = state;
    const events = H.journey(habits, today);
    const startDay = habits.reduce((m, h) => (h.createdAt < m ? h.createdAt : m), today);
    const daysIn = habits.length ? Math.round((H.fromKey(today) - H.fromKey(startDay)) / H.DAY_MS) + 1 : 0;
    const total = habits.reduce((n, h) => n + h.completions.length, 0);
    const milestones = events.filter((e) => e.type !== 'start').length;
    const bestEver = habits.reduce((m, h) => Math.max(m, H.bestStreak(h)), 0);
    $('jr-kpis').innerHTML = [
      kpi({ label: 'Days on your journey', value: String(daysIn), sub: habits.length ? `Since ${fmt(startDay, { day: 'numeric', month: 'long', year: 'numeric' })}` : 'Starts with your first habit', icon: 'flag' }),
      kpi({ label: 'Total check-ins', value: String(total), sub: 'All time', icon: 'check', tone: 'success' }),
      kpi({ label: 'Milestones reached', value: String(milestones), sub: 'Streaks & totals', icon: 'trophy', tone: 'violet' }),
      kpi({ label: 'Longest streak', value: plural(bestEver, 'day'), sub: 'Your personal best', icon: 'flame', tone: 'flame' }),
    ].join('');

    if (!events.length) {
      $('jr-list').innerHTML = `<li class="timeline__empty">${emptyBlock('Your story starts here', 'Create a habit and your milestones will appear on this timeline.', newHabitBtn())}</li>`;
    } else {
      let month = '';
      const shown = journeyAll ? events : events.slice(0, 15);
      $('jr-list').innerHTML = shown.map((e) => {
        const m = e.date.slice(0, 7);
        const head = m !== month ? `<li class="timeline__month">${fmt(e.date, { month: 'long', year: 'numeric' })}</li>` : '';
        month = m;
        const kind = { start: ['spark', 'Started'], streak: ['flame', 'Streak'], total: ['trophy', 'Milestone'] }[e.type];
        return `${head}<li class="timeline__item timeline__item--${e.type}">
          <span class="timeline__icon">${ic(kind[0])}</span>
          <div><strong>${esc(e.title)}</strong><small>${esc(kind[1])} · ${longDate(e.date)}</small></div>
          <span class="timeline__emoji" aria-hidden="true">${esc(e.emoji)}</span>
        </li>`;
      }).join('') + (events.length > 15
        ? `<li class="timeline__more"><button type="button" class="btn btn--ghost btn--sm" data-action="journey-more">${journeyAll ? 'Show less' : `Show all ${events.length} milestones`}</button></li>`
        : '');
    }

    const next = habits.filter((h) => !H.isPaused(h, today)).map((h) => {
      const s = H.currentStreak(h, today);
      const target = STREAK_MILESTONES.find((m) => m > s) || s + 100;
      return { h, s, target, left: target - s };
    }).sort((a, b) => a.left - b.left).slice(0, 6);
    $('jr-next').innerHTML = next.length
      ? `<ul class="next-list">${next.map(({ h, s, target, left }) => `<li>
          <div class="next-list__row"><span><span aria-hidden="true">${esc(h.emoji)}</span> ${esc(h.name)}</span><strong>${target}-day streak</strong></div>
          ${meter((s / target) * 100)}
          <small class="muted">${s ? `${plural(s, 'day')} so far · ` : ''}${plural(left, 'more day')} to go</small>
        </li>`).join('')}</ul>`
      : '<p class="muted small">Active habits and their next milestone will show here.</p>';
  }

  // ----- Settings -----
  function renderSettings() {
    const s = state.settings;
    if (document.activeElement !== $('set-name')) $('set-name').value = s.name;
    $('set-weekstart').value = String(s.weekStart);
    const choice = readTheme();
    document.querySelectorAll('[data-theme-choice]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeChoice === choice)));
    $('set-reminders').setAttribute('aria-checked', String(s.reminders));
    const withReminder = state.habits.filter((h) => h.reminder).length;
    let status = `${plural(withReminder, 'habit')} with a reminder time.`;
    if (s.reminders) {
      if (!('Notification' in window)) status += ' This browser doesn’t support notifications, so reminders show inside the app.';
      else if (Notification.permission === 'denied') status += ' Notifications are blocked, so reminders show inside the app.';
      else if (Notification.permission === 'granted') status += ' Desktop notifications are on.';
    } else status += ' Turn on to get nudged when a habit is due.';
    $('set-remind-status').textContent = status;
  }

  // ---------- Navigation ----------
  function renderNav() {
    const item = (n, cls) => `<a href="#/${n.id}" class="${cls}" data-nav="${n.id}">${ic(n.icon)}<span>${cls === 'tab' ? n.short : n.label}</span>${n.id === 'dashboard' ? '<b class="badge" data-badge="dashboard" hidden></b>' : ''}</a>`;
    $('nav').innerHTML = NAV.map((n) => item(n, 'nav__item')).join('');
    $('tabbar').innerHTML = NAV.filter((n) => n.id !== 'settings').map((n) => item(n, 'tab')).join('');
  }

  function routeFromHash() {
    const id = location.hash.replace(/^#\/?/, '');
    return NAV.some((n) => n.id === id) ? id : 'dashboard';
  }

  function setView(id, focus) {
    view = id;
    document.querySelectorAll('.view').forEach((v) => { v.hidden = v.dataset.view !== id; });
    document.querySelectorAll('[data-nav]').forEach((a) => {
      if (a.dataset.nav === id) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    const nav = NAV.find((n) => n.id === id);
    $('topbar-title').textContent = nav.label;
    document.title = id === 'dashboard' ? 'Habitual: Daily Habit Tracker' : `${nav.label} · Habitual`;
    render();
    if (focus) {
      window.scrollTo(0, 0);
      const h1 = document.querySelector(`.view[data-view="${id}"] [tabindex="-1"]`);
      if (h1) h1.focus({ preventScroll: true });
    }
  }

  // ---------- Toast & tooltip ----------
  function showToast(message, undoFn) {
    undo = undoFn || null;
    $('toast-text').textContent = message;
    $('toast-undo').hidden = !undoFn;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, undoFn ? 6000 : 3500);
  }
  function hideToast() { $('toast').hidden = true; undo = null; }

  const tooltip = $('tooltip');
  let tipTarget = null;
  function showTip(el) {
    tipTarget = el;
    if (!el || !el.dataset.tip) { tooltip.hidden = true; return; }
    tooltip.textContent = el.dataset.tip;
    tooltip.hidden = false;
    const r = el.getBoundingClientRect();
    const tw = tooltip.offsetWidth;
    const th = tooltip.offsetHeight;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), window.innerWidth - tw - 8);
    const top = r.top - th - 8 < 8 ? r.bottom + 8 : r.top - th - 8;
    tooltip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }
  document.addEventListener('mouseover', (e) => { const t = e.target.closest('[data-tip]'); if (t !== tipTarget) showTip(t); });
  document.addEventListener('focusin', (e) => { const t = e.target.closest('[data-tip]'); if (t !== tipTarget) showTip(t); });
  document.addEventListener('focusout', () => showTip(null));
  window.addEventListener('scroll', () => showTip(null), { passive: true });

  // ---------- Habit dialog ----------
  const dialog = $('habit-dialog');
  const form = $('habit-form');

  function checkedDays() {
    return [...$('f-days').querySelectorAll('input:checked')].map((i) => Number(i.value));
  }

  function renderGoalOptions(selected) {
    const n = Math.max(1, checkedDays().length);
    const value = Math.min(selected || n, n);
    $('f-goal').innerHTML = Array.from({ length: n }, (_, i) => i + 1)
      .map((v) => `<option value="${v}" ${v === value ? 'selected' : ''}>${v === n ? `Every scheduled day (${v}×)` : `${v}× per week`}</option>`).join('');
  }

  function renderEmojiGrid() {
    const list = EMOJIS.includes(dialogEmoji) ? EMOJIS : [dialogEmoji, ...EMOJIS];
    $('f-emoji').innerHTML = list.map((e) =>
      `<button type="button" class="emoji" role="radio" aria-checked="${e === dialogEmoji}" aria-label="Icon ${e}" data-emoji="${e}">${e}</button>`).join('');
  }

  function fillForm(src) {
    $('f-name').value = src.name;
    dialogEmoji = src.emoji;
    renderEmojiGrid();
    $('f-category').value = src.category;
    $('f-time').value = src.timeOfDay;
    form.querySelectorAll('input[name="difficulty"]').forEach((r) => { r.checked = r.value === src.difficulty; });
    $('f-days').querySelectorAll('input').forEach((i) => { i.checked = src.weekdays.includes(Number(i.value)); });
    renderGoalOptions(src.weeklyGoal);
    $('f-reminder').value = src.reminder || '';
  }

  function openDialog(habit) {
    editingId = habit ? habit.id : null;
    $('dialog-title').textContent = habit ? 'Edit habit' : 'New habit';
    $('f-submit').textContent = habit ? 'Save changes' : 'Create habit';
    $('suggestions').hidden = Boolean(habit);
    $('f-error').hidden = true;
    $('f-name').removeAttribute('aria-invalid');
    fillForm(habit || { name: '', emoji: '✨', category: 'Personal', timeOfDay: 'anytime', difficulty: 'medium', weekdays: [0, 1, 2, 3, 4, 5, 6], weeklyGoal: 7, reminder: '' });
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    $('f-name').focus();
  }

  function closeDialog() {
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  function showFormError(message) {
    $('f-error').textContent = message;
    $('f-error').hidden = false;
    if (/name/i.test(message)) { $('f-name').setAttribute('aria-invalid', 'true'); $('f-name').focus(); }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const values = {
      name: $('f-name').value,
      emoji: dialogEmoji,
      category: $('f-category').value,
      timeOfDay: $('f-time').value,
      difficulty: (form.querySelector('input[name="difficulty"]:checked') || {}).value,
      weekdays: checkedDays(),
      weeklyGoal: Number($('f-goal').value),
      reminder: $('f-reminder').value,
    };
    try {
      const clean = String(values.name).trim().replace(/\s+/g, ' ').toLowerCase();
      if (state.habits.some((h) => h.id !== editingId && h.name.toLowerCase() === clean)) throw new Error('You already have a habit with that name.');
      if (editingId) {
        update(state.habits.map((h) => (h.id === editingId ? H.editHabit(h, values) : h)));
        showToast('Changes saved');
      } else {
        const habit = H.createHabit(values.name, values.emoji, new Date(), values.category, values.weekdays, values);
        update([...state.habits, habit]);
        showToast(`Created “${habit.name}”`);
      }
      if (values.reminder && !state.settings.reminders) setTimeout(() => showToast('Tip: turn on reminders in Settings to get notified.'), 3600);
      closeDialog();
    } catch (err) {
      showFormError(err.message);
    }
  });

  $('f-name').addEventListener('input', () => { $('f-error').hidden = true; $('f-name').removeAttribute('aria-invalid'); });
  $('f-emoji').addEventListener('click', (e) => {
    const b = e.target.closest('[data-emoji]');
    if (!b) return;
    dialogEmoji = b.dataset.emoji;
    renderEmojiGrid();
    $('f-emoji').querySelector('[aria-checked="true"]').focus();
  });
  $('f-days').addEventListener('change', () => renderGoalOptions(Number($('f-goal').value)));
  const setDays = (days) => {
    const wasMax = Number($('f-goal').value) === Math.max(1, checkedDays().length);
    $('f-days').querySelectorAll('input').forEach((i) => { i.checked = days.includes(Number(i.value)); });
    renderGoalOptions(wasMax ? 7 : Number($('f-goal').value));
  };
  $('f-days-all').addEventListener('click', () => setDays([0, 1, 2, 3, 4, 5, 6]));
  $('f-days-week').addEventListener('click', () => setDays([1, 2, 3, 4, 5]));
  $('suggestion-chips').innerHTML = SUGGESTIONS.map((s, i) => `<button type="button" class="chip" data-suggest="${i}">${s.emoji} ${esc(s.name)}</button>`).join('');
  $('suggestion-chips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-suggest]');
    if (!b) return;
    const s = SUGGESTIONS[Number(b.dataset.suggest)];
    fillForm({ ...s, weekdays: checkedDays().length ? checkedDays() : [0, 1, 2, 3, 4, 5, 6], weeklyGoal: 7, reminder: $('f-reminder').value });
    $('f-error').hidden = true;
  });
  $('f-category').innerHTML = H.CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join('');
  // Click on the backdrop closes the dialog.
  dialog.addEventListener('click', (e) => { if (e.target === dialog) closeDialog(); });

  // ---------- Actions ----------
  function toggleDay(id, day) {
    const habit = state.habits.find((h) => h.id === id);
    if (!habit || !H.isScheduled(habit, day) || day > today || day < habit.createdAt) return;
    const wasDone = H.isDone(habit, day);
    update(state.habits.map((h) => (h.id === id ? H.toggle(h, day) : h)));
    if (!wasDone && day === today) {
      const sum = H.todaySummary(state.habits, today);
      if (sum.total && sum.done === sum.total) showToast('🎉 Perfect day! Every habit is done.');
      else {
        const s = H.currentStreak(state.habits.find((h) => h.id === id), today);
        if (STREAK_MILESTONES.includes(s)) showToast(`🔥 ${s}-day streak on “${habit.name}”!`);
      }
    }
  }

  function removeHabit(id) {
    const index = state.habits.findIndex((h) => h.id === id);
    const removed = state.habits[index];
    if (!removed) return;
    update(state.habits.filter((h) => h.id !== id));
    showToast(`Deleted “${removed.name}”`, () => {
      const habits = [...state.habits];
      habits.splice(index, 0, removed);
      update(habits);
    });
  }

  function setPaused(id, paused) {
    const habit = state.habits.find((h) => h.id === id);
    if (!habit) return;
    update(state.habits.map((h) => (h.id === id ? (paused ? H.pause(h, today) : H.resume(h, today)) : h)));
    showToast(paused ? `Paused “${habit.name}”. Your streak is safe.` : `Welcome back to “${habit.name}”!`);
  }

  function download(filename, text, type) {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportCSV() {
    if (!state.habits.length) { showToast('Add a habit first. There’s nothing to export yet.'); return; }
    download(`habitual-report-${today}.csv`, '﻿' + H.toCSV(state.habits, state.notes, today), 'text/csv;charset=utf-8');
    showToast('Progress report downloaded');
  }

  function exportJSON() {
    const data = { app: 'habitual', version: 1, exportedAt: new Date().toISOString(), habits: state.habits, notes: state.notes, settings: state.settings };
    download(`habitual-backup-${today}.json`, JSON.stringify(data, null, 2), 'application/json');
    showToast('Backup downloaded');
  }

  $('import-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data || !Array.isArray(data.habits)) throw new Error('bad');
      const next = H.sanitize(data);
      const ok = window.confirm(`Restore ${plural(next.habits.length, 'habit')} and ${plural(Object.keys(next.notes).length, 'note')} from this backup?\n\nThis replaces the data currently in this browser.`);
      if (!ok) return;
      const previous = state;
      commit(next);
      showToast('Backup restored', () => commit(previous));
    } catch (err) {
      showToast('That file isn’t a valid Habitual backup.');
    }
  });

  function resetAll() {
    if (!window.confirm('Delete all habits, notes and settings from this browser?')) return;
    const previous = state;
    commit({ habits: [], notes: {}, settings: H.defaultSettings() });
    showToast('All data deleted', () => commit(previous));
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn || btn.disabled) return;
    const holder = btn.closest('[data-id]');
    const id = holder && holder.dataset.id;
    switch (btn.dataset.action) {
      case 'new-habit': openDialog(null); break;
      case 'close-dialog': closeDialog(); break;
      case 'toggle-today': toggleDay(id, today); break;
      case 'toggle-day': toggleDay(id, btn.dataset.day); break;
      case 'edit': openDialog(state.habits.find((h) => h.id === id)); break;
      case 'remove': removeHabit(id); break;
      case 'pause': setPaused(id, true); break;
      case 'resume': setPaused(id, false); break;
      case 'export-csv': exportCSV(); break;
      case 'export-json': exportJSON(); break;
      case 'import-json': $('import-file').click(); break;
      case 'reset': resetAll(); break;
      case 'journey-more': journeyAll = !journeyAll; renderJourney(); break;
    }
  });

  // Habit filters
  $('habit-search').addEventListener('input', (e) => { filters.q = e.target.value.trim().toLowerCase(); renderHabits(); });
  $('filter-status').addEventListener('change', (e) => { filters.status = e.target.value; renderHabits(); });
  $('filter-sort').addEventListener('change', (e) => { filters.sort = e.target.value; renderHabits(); });
  $('filter-category').innerHTML = `<option value="all">All categories</option>${H.CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join('')}`;
  $('filter-category').addEventListener('change', (e) => { filters.category = e.target.value; renderHabits(); });

  // Calendar
  $('cal-prev').addEventListener('click', () => {
    calView = calView.month === 0 ? { year: calView.year - 1, month: 11 } : { ...calView, month: calView.month - 1 };
    renderCalendar();
  });
  $('cal-next').addEventListener('click', () => {
    calView = calView.month === 11 ? { year: calView.year + 1, month: 0 } : { ...calView, month: calView.month + 1 };
    renderCalendar();
  });
  $('cal-today').addEventListener('click', () => { calView = monthOf(today); selectedDay = today; renderCalendar(); });
  $('cal-habit').addEventListener('change', (e) => { calHabit = e.target.value; renderCalendar(); });
  $('cal-grid').addEventListener('click', (e) => {
    const b = e.target.closest('[data-day]');
    if (!b || b.disabled) return;
    selectedDay = b.dataset.day;
    $('day-note-saved').textContent = '';
    renderCalendar();
  });

  // Notes: autosave while typing. The day is captured on focus so switching days never saves to the wrong date.
  function bindNote(textarea, hint, getDay) {
    let timer = null;
    let day = null;
    const flush = () => {
      if (!timer) return;
      clearTimeout(timer);
      timer = null;
      saveNote(day, textarea.value);
      hint.textContent = 'Saved';
    };
    textarea.addEventListener('focus', () => { day = getDay(); hint.textContent = ''; });
    textarea.addEventListener('input', () => {
      day = day || getDay();
      clearTimeout(timer);
      hint.textContent = 'Saving…';
      timer = setTimeout(() => { timer = null; saveNote(day, textarea.value); hint.textContent = 'Saved'; render(); }, 600);
    });
    textarea.addEventListener('blur', flush);
  }
  bindNote($('dash-note'), $('dash-note-saved'), () => today);
  bindNote($('day-note'), $('day-note-saved'), () => selectedDay);

  // Analytics range
  $('an-range').addEventListener('click', (e) => {
    const b = e.target.closest('[data-range]');
    if (!b) return;
    analyticsRange = Number(b.dataset.range);
    renderAnalytics();
  });

  // Goals target
  document.addEventListener('change', (e) => {
    if (e.target.id === 'goal-target') updateSettings({ monthlyGoal: Number(e.target.value) });
  });

  // Settings
  $('set-name').addEventListener('change', (e) => { updateSettings({ name: e.target.value.trim().slice(0, 30) }); showToast('Name saved'); });
  $('set-weekstart').addEventListener('change', (e) => updateSettings({ weekStart: Number(e.target.value) }));
  $('set-theme').addEventListener('click', (e) => {
    const b = e.target.closest('[data-theme-choice]');
    if (!b) return;
    writeTheme(b.dataset.themeChoice);
    renderSettings();
  });
  $('set-reminders').addEventListener('click', async () => {
    const on = !state.settings.reminders;
    if (on && 'Notification' in window && Notification.permission === 'default') {
      try { await Notification.requestPermission(); } catch (e) { /* ignore */ }
    }
    if (on) markDueAsReminded();
    updateSettings({ reminders: on });
    showToast(on ? 'Reminders turned on' : 'Reminders turned off');
  });

  // ---------- Theme ----------
  const media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function readTheme() {
    try { const t = localStorage.getItem(THEME_KEY); return t === 'light' || t === 'dark' ? t : 'system'; } catch (e) { return 'system'; }
  }
  function applyTheme() {
    const choice = readTheme();
    const dark = choice === 'system' ? Boolean(media && media.matches) : choice === 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    $('theme-toggle').setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    document.querySelector('meta[name="theme-color"]').setAttribute('content', dark ? '#0f1217' : '#465dff');
  }
  function writeTheme(choice) {
    try {
      if (choice === 'system') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, choice);
    } catch (e) { /* ignore */ }
    applyTheme();
  }
  $('theme-toggle').addEventListener('click', () => {
    writeTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    if (view === 'settings') renderSettings();
  });
  if (media && media.addEventListener) media.addEventListener('change', () => { if (readTheme() === 'system') applyTheme(); });

  // ---------- Reminders (while the app is open) ----------
  function nowHHMM() { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
  function readReminded() {
    try { const r = JSON.parse(localStorage.getItem(REMINDED_KEY)); if (r && r.date === today && Array.isArray(r.ids)) return r; } catch (e) { /* ignore */ }
    return { date: today, ids: [] };
  }
  function writeReminded(r) { try { localStorage.setItem(REMINDED_KEY, JSON.stringify(r)); } catch (e) { /* ignore */ } }
  const toMinutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
  function dueHabits(log) {
    const now = toMinutes(nowHHMM());
    return state.habits.filter((h) => h.reminder && h.createdAt <= today && H.isScheduled(h, today) && !H.isDone(h, today)
      && !log.ids.includes(h.id) && now >= toMinutes(h.reminder) && now - toMinutes(h.reminder) < 60);
  }
  function markDueAsReminded() {
    const log = readReminded();
    dueHabits(log).forEach((h) => log.ids.push(h.id));
    writeReminded(log);
  }
  function checkReminders() {
    if (!state.settings.reminders) return;
    const log = readReminded();
    const due = dueHabits(log);
    if (!due.length) return;
    due.forEach((h) => {
      log.ids.push(h.id);
      const streak = H.currentStreak(h, today);
      const body = streak ? `Keep your ${plural(streak, 'day')} streak going!` : 'A small step today keeps you moving.';
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          const n = new Notification(`${h.emoji} Time for “${h.name}”`, { body, tag: `habitual-${h.id}` });
          n.onclick = () => { window.focus(); n.close(); };
        } catch (e) { /* ignore */ }
      }
    });
    writeReminded(log);
    showToast(due.length === 1 ? `${due[0].emoji} Reminder: time for “${due[0].name}”` : `🔔 ${due.length} habits are due now`);
  }

  // ---------- Global events ----------
  window.addEventListener('hashchange', () => setView(routeFromHash(), true));
  $('toast-undo').addEventListener('click', () => { const fn = undo; hideToast(); if (fn) fn(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'n' && e.key !== 'N') return;
    if (e.ctrlKey || e.metaKey || e.altKey || dialog.open) return;
    if (e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    e.preventDefault();
    openDialog(null);
  });

  // Keep tabs in sync and roll over at midnight.
  window.addEventListener('storage', (e) => { if (e.key === STORAGE_KEY) { state = load(); render(); } });
  function tick() {
    const next = H.toKey();
    if (next !== today) {
      if (selectedDay === today) { selectedDay = next; calView = monthOf(next); }
      today = next;
      render();
    }
    checkReminders();
  }
  setInterval(tick, 30 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

  // ---------- Start ----------
  try { localStorage.setItem('habit-tracker:test', '1'); localStorage.removeItem('habit-tracker:test'); } catch (e) { $('storage-warning').hidden = false; }
  applyTheme();
  renderNav();
  setView(routeFromHash(), false);
  checkReminders();
})();
