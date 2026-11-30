const { test } = require('node:test');
const assert = require('node:assert/strict');
const H = require('../js/habits.js');

const TODAY = '2026-11-30';
const habit = (completions, createdAt = '2026-11-01', weekdays = [0, 1, 2, 3, 4, 5, 6]) => ({ id: 'x', name: 'Read', emoji: '📚', createdAt, completions, weekdays });

test('date helpers handle month and year boundaries', () => {
  assert.equal(H.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(H.addDays('2026-03-01', -1), '2026-02-28');
  assert.deepEqual(H.lastNDays(3, '2026-12-01'), ['2026-11-29', '2026-11-30', '2026-12-01']);
  assert.equal(H.toKey(new Date(2026, 0, 5)), '2026-01-05');
});

test('current streak counts back from today', () => {
  assert.equal(H.currentStreak(habit(['2026-11-28', '2026-11-29', '2026-11-30']), TODAY), 3);
});

test('scheduled streaks skip rest days but break on a missed scheduled day', () => {
  const weekdays = [1, 3, 5];
  const completeRun = habit(['2026-11-23', '2026-11-25', '2026-11-27'], '2026-11-01', weekdays);
  const missedRun = habit(['2026-11-23', '2026-11-27'], '2026-11-01', weekdays);
  assert.equal(H.currentStreak(completeRun, TODAY), 3);
  assert.equal(H.currentStreak(missedRun, TODAY), 1);
  assert.equal(H.bestStreak(completeRun), 3);
  assert.equal(H.isScheduled(completeRun, TODAY), true);
  assert.equal(H.isScheduled(completeRun, '2026-11-29'), false);
});

test('streak stays alive from yesterday when today is not done yet', () => {
  assert.equal(H.currentStreak(habit(['2026-11-28', '2026-11-29']), TODAY), 2);
});

test('a missed day resets the streak', () => {
  assert.equal(H.currentStreak(habit(['2026-11-26', '2026-11-27', '2026-11-30']), TODAY), 1);
  assert.equal(H.currentStreak(habit(['2026-11-27', '2026-11-28']), TODAY), 0);
  assert.equal(H.currentStreak(habit([]), TODAY), 0);
});

test('best streak finds the longest run, including across months', () => {
  assert.equal(H.bestStreak(habit(['2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02', '2026-11-10', '2026-11-11'])), 4);
  assert.equal(H.bestStreak(habit([])), 0);
});

test('toggle marks and unmarks a day without mutating the original', () => {
  const h = habit([]);
  const done = H.toggle(h, TODAY);
  assert.deepEqual(done.completions, [TODAY]);
  assert.deepEqual(h.completions, []);
  assert.deepEqual(H.toggle(done, TODAY).completions, []);
  assert.throws(() => H.toggle(habit([], '2026-11-01', [1]), '2026-11-29'), /not scheduled/);
});

test('createHabit trims and validates names', () => {
  const h = H.createHabit('  Drink   water ', '💧', new Date(2026, 10, 30));
  assert.equal(h.name, 'Drink water');
  assert.equal(h.createdAt, TODAY);
  assert.deepEqual(h.weekdays, [0, 1, 2, 3, 4, 5, 6]);
  const scheduled = H.createHabit('Run', '🏃', new Date(2026, 10, 30), 'Fitness', [1, 3, 5, 5]);
  assert.equal(scheduled.category, 'Fitness');
  assert.deepEqual(scheduled.weekdays, [1, 3, 5]);
  assert.throws(() => H.createHabit('   '), /enter a habit name/);
  assert.throws(() => H.createHabit('x'.repeat(61)), /under 60/);
  assert.throws(() => H.createHabit('Run', '🏃', new Date(2026, 10, 30), 'Fitness', []), /at least one day/);
});

test('weekly stats only count habits that existed on each day', () => {
  const a = habit(['2026-11-29', '2026-11-30'], '2026-11-01');
  const b = { ...habit(['2026-11-30'], '2026-11-30'), id: 'y' };
  const week = H.weeklyStats([a, b], TODAY);
  assert.equal(week.length, 7);
  assert.deepEqual(week[5], { day: '2026-11-29', done: 1, total: 1, percent: 100 });
  assert.deepEqual(week[6], { day: '2026-11-30', done: 2, total: 2, percent: 100 });
  assert.equal(week[0].percent, 0);
});

test('today summary', () => {
  assert.deepEqual(H.todaySummary([habit([TODAY]), habit([])], TODAY), { done: 1, total: 2, percent: 50 });
  assert.deepEqual(H.todaySummary([], TODAY), { done: 0, total: 0, percent: 0 });
});

test('scheduled days determine daily and weekly completion opportunities', () => {
  const weekdays = [1, 3, 5];
  const scheduled = habit(['2026-11-30'], '2026-11-01', weekdays);
  const unscheduled = { ...habit([], '2026-11-01', [0, 6]), id: 'weekend' };
  assert.deepEqual(H.todaySummary([scheduled, unscheduled], TODAY), { done: 1, total: 1, percent: 100 });
  const week = H.weeklyStats([scheduled, unscheduled], TODAY);
  assert.deepEqual(week[5], { day: '2026-11-29', done: 0, total: 1, percent: 0 });
  assert.deepEqual(week[6], { day: TODAY, done: 1, total: 1, percent: 100 });
});

test('adherence reports completions over scheduled days only', () => {
  const mondayHabit = habit(['2026-11-02', '2026-11-30'], '2026-11-01', [1]);
  assert.deepEqual(H.adherence(mondayHabit, TODAY, 30), { done: 2, total: 5, percent: 40 });
});

test('sanitize drops corrupt data from localStorage', () => {
  assert.deepEqual(H.sanitize(null), { habits: [], notes: {}, settings: H.defaultSettings() });
  assert.deepEqual(H.sanitize({ habits: 'nope' }), { habits: [], notes: {}, settings: H.defaultSettings() });
  const out = H.sanitize({ habits: [
    { id: 'a', name: ' Code ', emoji: '', createdAt: 'bad', completions: ['2026-11-30', '2026-11-30', 'junk'] },
    { id: 5, name: 'no id' },
    null,
  ] });
  assert.equal(out.habits.length, 1);
  assert.equal(out.habits[0].name, 'Code');
  assert.equal(out.habits[0].emoji, '✨');
  assert.equal(out.habits[0].category, 'Personal');
  assert.deepEqual(out.habits[0].weekdays, [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(out.habits[0].completions, ['2026-11-30']);
});

test('paused days are skipped, so a pause never breaks a streak', () => {
  // Done 20–23, paused 24–27, done 28–30: one unbroken 7-day streak.
  const h = { ...habit(['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-28', '2026-11-29', '2026-11-30'], '2026-11-20'), pauses: [{ from: '2026-11-24', to: '2026-11-27' }] };
  assert.equal(H.isPaused(h, '2026-11-25'), true);
  assert.equal(H.isScheduled(h, '2026-11-25'), false);
  assert.equal(H.currentStreak(h, TODAY), 7);
  assert.equal(H.bestStreak(h), 7);
  assert.throws(() => H.toggle(h, '2026-11-25'), /not scheduled/);
  assert.deepEqual(H.todaySummary([{ ...habit([]), pauses: [{ from: TODAY, to: null }] }], TODAY), { done: 0, total: 0, percent: 0 });
});

test('pause and resume keep history and do not mutate', () => {
  const h = habit([]);
  const paused = H.pause(h, '2026-11-25');
  assert.deepEqual(paused.pauses, [{ from: '2026-11-25', to: null }]);
  assert.equal(H.pause(paused, TODAY), paused, 'pausing twice is a no-op');
  assert.equal(h.pauses, undefined);
  const resumed = H.resume(paused, TODAY);
  assert.deepEqual(resumed.pauses, [{ from: '2026-11-25', to: '2026-11-29' }]);
  assert.equal(H.isScheduled(resumed, TODAY), true);
  // Pausing and resuming on the same day leaves no trace.
  assert.deepEqual(H.resume(H.pause(h, TODAY), TODAY).pauses, []);
});

test('day status and calendar levels', () => {
  const a = habit(['2026-11-29'], '2026-11-01');
  const b = { ...habit([], '2026-11-01'), id: 'y' };
  assert.equal(H.dayStatus(a, '2026-11-29', TODAY), 'done');
  assert.equal(H.dayStatus(b, '2026-11-29', TODAY), 'missed');
  assert.equal(H.dayStatus(b, TODAY, TODAY), 'pending');
  assert.equal(H.dayStatus(b, '2026-10-31', TODAY), 'none');
  assert.equal(H.dayStatus(habit([], '2026-11-01', [1]), '2026-11-29', TODAY), 'rest');
  assert.equal(H.dayLevel([a, b], '2026-11-29', TODAY).level, 'partial');
  assert.equal(H.dayLevel([a, b], '2026-11-28', TODAY).level, 'missed');
  assert.equal(H.dayLevel([a], '2026-11-29', TODAY).level, 'full');
  assert.equal(H.dayLevel([a], '2026-12-01', TODAY).level, 'future');
  assert.equal(H.monthDays(2028, 1).length, 29);
  assert.equal(H.monthDays(2026, 10)[0], '2026-11-01');
});

test('CSV export escapes values and blocks formula injection', () => {
  const h = { ...habit([TODAY], '2026-11-29'), name: '=HYPERLINK("x")', category: 'Health' };
  const csv = H.toCSV([h], { [TODAY]: 'Felt great, really' }, TODAY).split('\r\n');
  assert.equal(csv[0], 'date,habit,category,status,day_note');
  assert.equal(csv[1], `${TODAY},"'=HYPERLINK(""x"")",Health,done,"Felt great, really"`);
  assert.equal(csv[2], '2026-11-29,"\'=HYPERLINK(""x"")",Health,missed,');
  assert.equal(csv.length, 3);
});

test('sanitize keeps valid pauses and notes only', () => {
  const out = H.sanitize({
    habits: [{ id: 'a', name: 'Run', createdAt: '2026-11-01', completions: [], pauses: [{ from: '2026-11-05', to: null }, { from: '2026-11-10', to: '2026-11-01' }, { from: 'x' }] }],
    notes: { '2026-11-30': 'Good day', bad: 'x', '2026-11-29': '   ', '2026-11-28': 5 },
  });
  assert.deepEqual(out.habits[0].pauses, [{ from: '2026-11-05', to: null }]);
  assert.deepEqual(out.notes, { '2026-11-30': 'Good day' });
});

test('createHabit and editHabit validate options and keep history', () => {
  const h = H.createHabit('Run', '🏃', new Date(2026, 10, 30), 'Fitness', [1, 3, 5], { timeOfDay: 'morning', difficulty: 'hard', weeklyGoal: 9, reminder: '07:30' });
  assert.equal(h.timeOfDay, 'morning');
  assert.equal(h.difficulty, 'hard');
  assert.equal(h.weeklyGoal, 3, 'goal is capped at the number of scheduled days');
  assert.equal(h.reminder, '07:30');
  const d = H.createHabit('Walk', '🚶', new Date(2026, 10, 30), 'Nope', undefined, { timeOfDay: 'noon', reminder: '25:00' });
  assert.deepEqual([d.category, d.timeOfDay, d.difficulty, d.weeklyGoal, d.reminder], ['Personal', 'anytime', 'medium', 7, '']);
  const done = { ...h, completions: ['2026-11-30'] };
  const edited = H.editHabit(done, { name: '  Morning   run ', weekdays: [1], weeklyGoal: 2 });
  assert.equal(edited.name, 'Morning run');
  assert.deepEqual(edited.weekdays, [1]);
  assert.equal(edited.weeklyGoal, 1);
  assert.deepEqual(edited.completions, ['2026-11-30']);
  assert.equal(edited.id, h.id);
  assert.throws(() => H.editHabit(h, { name: ' ' }), /enter a habit name/);
  assert.throws(() => H.editHabit(h, { weekdays: [] }), /at least one day/);
});

test('weekly goal progress', () => {
  // Week of Mon 2026-11-30. Goal 3 on Mon/Wed/Fri; Monday done.
  const h = { ...habit(['2026-11-30'], '2026-11-01', [1, 3, 5]), weeklyGoal: 3 };
  assert.deepEqual(H.weekProgress(h, TODAY), { done: 1, goal: 3, remaining: 2, percent: 33, status: 'on-track' });
  const behind = { ...habit([], '2026-11-01', [1, 3, 5]), weeklyGoal: 3 };
  assert.equal(H.weekProgress(behind, '2026-12-04').status, 'behind');
  assert.equal(H.weekProgress({ ...h, weeklyGoal: 1 }, TODAY).status, 'achieved');
  assert.equal(H.weekStartOf('2026-12-06'), '2026-11-30');
  assert.equal(H.weekStartOf('2026-12-06', 0), '2026-12-06');
});

test('analytics: ranges, weekdays, categories, months and perfect days', () => {
  const a = { ...habit(['2026-11-28', '2026-11-29', '2026-11-30'], '2026-11-28'), category: 'Health' };
  const b = { ...habit(['2026-11-29'], '2026-11-28'), id: 'y', category: 'Career' };
  assert.deepEqual(H.rangeStats([a, b], '2026-11-28', TODAY), { done: 4, total: 6, percent: 67 });
  assert.equal(H.perfectDays([a, b], '2026-11-28', TODAY), 1);
  const wd = H.weekdayStats([a, b], TODAY, 7);
  assert.deepEqual(wd[0], { weekday: 0, done: 2, total: 2, percent: 100 }); // Sunday 29th
  assert.equal(wd[1].total, 0, 'today (Monday) is excluded');
  const cats = H.categoryStats([a, b], TODAY, 30);
  assert.deepEqual(cats.map((c) => [c.category, c.percent]), [['Health', 100], ['Career', 33]]);
  const months = H.monthlyStats([a, b], TODAY, 2);
  assert.deepEqual(months.map((m) => [m.month, m.total]), [['2026-10', 0], ['2026-11', 6]]);
  assert.equal(H.dailyStats([a, b], 3, TODAY)[1].percent, 100);
});

test('journey lists starts, streak milestones and totals, newest first', () => {
  const days = H.lastNDays(7, TODAY);
  const h = habit(days, days[0]);
  const events = H.journey([h], TODAY);
  assert.deepEqual(events.map((e) => e.type), ['streak', 'total', 'start']);
  assert.equal(events[0].date, TODAY);
  assert.equal(events[0].value, 7);
  assert.equal(events[1].title, 'First check-in completed');
});

test('sanitize fills defaults for older data and repairs settings', () => {
  const out = H.sanitize({ habits: [{ id: 'a', name: 'Old', createdAt: '2026-01-01', completions: [], weekdays: [] }, { id: 'a', name: 'dup' }], settings: { name: '  Faith  ', monthlyGoal: 500, reminders: 'yes' } });
  assert.equal(out.habits.length, 1, 'duplicate ids are dropped');
  assert.deepEqual(out.habits[0].weekdays, [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(out.habits[0].weeklyGoal, 7);
  assert.equal(out.habits[0].timeOfDay, 'anytime');
  assert.deepEqual(out.settings, { name: 'Faith', monthlyGoal: 80, reminders: false, weekStart: 1 });
});

test('journey only celebrates new streak records, not repeats after a reset', () => {
  const first = H.lastNDays(7, '2026-11-10');
  const second = H.lastNDays(7, TODAY);
  const h = habit([...first, ...second], first[0]);
  const streaks = H.journey([h], TODAY).filter((e) => e.type === 'streak');
  assert.equal(streaks.length, 1);
  assert.equal(streaks[0].date, '2026-11-10');
});
