# Habitual: Daily Habit Tracker

A small, fast web app that helps you build better daily routines. Add habits like *Drink water*, *Read 20 minutes* or *Code for 1 hour*, tick them off each day, and see your progress at a glance.

**Built with plain HTML, CSS and JavaScript: no frameworks, no build step, no dependencies.**

| Light | Dark | Mobile |
|---|---|---|
| ![Light mode](docs/screenshot-light.png) | ![Dark mode](docs/screenshot-dark.png) | ![Mobile](docs/screenshot-mobile.png) |

## Features

A multi-page app with a sidebar on desktop and a bottom tab bar on mobile, light and dark themes, and an add/edit dialog.

| Page | What it does |
|---|---|
| **Dashboard** | Time-of-day greeting, today’s progress ring, key stats (today, current streak, weekly consistency with change from last week, monthly check-ins), today’s habits grouped by Morning / Afternoon / Evening / Anytime, a 7-day chart, top streaks, a quick note for today and a daily quote. |
| **My Habits** | Create, edit, pause/resume and delete habits (deleting can be undone). Search, filter by status or category, and sort by date, time of day, name, streak or consistency. Each card shows streak, best streak, 30-day rate, schedule, progress toward the weekly goal, and the last 7 days (tap a day to fix a missed check-in). |
| **Calendar** | A monthly heatmap (darker = more completed) for all habits or a single one, with completion rate, perfect days and note count. Pick a day to see each habit’s status and write a daily note. |
| **Analytics** | 7 / 30 / 90-day ranges: completion rate compared with the previous period, check-ins, missed habits, perfect days, a daily trend line with the average marked, results by day of the week (strongest/weakest day) and by category, a 6-month view, and a consistency ranking that flags habits that need attention. |
| **Goals** | A monthly completion target, with how many check-ins are still needed to reach it, plus weekly goals for each habit (“3× per week”) marked Achieved / On track / Behind. |
| **My Journey** | A timeline of milestones: habits started, new streak records (7, 21, 30, 66, 100… days) and check-in totals, plus the closest upcoming milestone for each habit. |
| **Settings** | Your name, theme (light / dark / system), which day the week starts on, reminders, CSV report export, JSON backup and restore, and deleting all data. |

**Habits have:** a name, an icon, a category (Health, Fitness, Learning, Career, Personal, Mindfulness, Finance, Social), time of day, difficulty (Easy / Medium / Challenging), the weekdays it repeats on, a weekly goal and an optional reminder time.

**Details**
- **Smart streaks:** rest days and paused days are skipped, so only a missed *scheduled* day breaks a streak.
- **Reminders** use browser notifications (or an in-app message if notifications are blocked) while the app is open in a tab.
- Press **N** anywhere to add a habit. Hover over any chart bar or calendar day to see exact numbers.
- Everything is saved in localStorage and stays in sync across open tabs. At midnight the app moves to the new day automatically.
- Accessible: keyboard friendly, visible focus outlines, ARIA labels, proper dialog semantics and reduced-motion support.
- Corrupted or edited saved data is repaired on load instead of crashing the app.

## How streaks work
- **Current streak:** the number of consecutive scheduled days completed. Unscheduled rest days and paused days are skipped. Before you complete today’s habit, your streak still counts from the previous scheduled day.
- **Best streak:** the longest run of consecutive scheduled days ever.
- Dates use your **local** calendar (not UTC), so "today" changes at your midnight.

## Run it

No installation needed. Either:

- **Double-click `index.html`** to open it in your browser, or
- serve the folder: `npm start` (uses `npx serve`) and open the URL it prints.

### Run the tests
The habit logic (streaks, dates, weekly stats, data validation) is unit-tested with Node's built-in test runner. Node 18+ is required, with no packages to install.

```bash
npm test
```

## Deploy to GitHub Pages
1. Push this folder to a GitHub repository.
2. Go to **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, then **Save**.
3. Your tracker will be live at `https://<your-username>.github.io/<repo-name>/` within a minute or two.

## Project structure

```
index.html        App shell: sidebar, views, dialog, icon sprite
styles.css        Design tokens, light/dark themes, components, responsive layout
js/habits.js      Pure logic: dates, streaks, pauses, goals, analytics, journey, CSV, validation
js/app.js         UI: routing, rendering, events, dialog, reminders, storage, theme
tests/            Unit tests for js/habits.js (node --test)
docs/             Screenshots
```

**Data format** (localStorage key `habit-tracker:v1`):

```json
{
  "version": 1,
  "habits": [
    {
      "id": "h_…", "name": "Drink water", "emoji": "💧", "category": "Health",
      "weekdays": [0, 1, 2, 3, 4, 5, 6], "timeOfDay": "morning", "difficulty": "easy",
      "weeklyGoal": 7, "reminder": "08:00", "createdAt": "2026-11-01",
      "completions": ["2026-11-29", "2026-11-30"],
      "pauses": [{ "from": "2026-11-10", "to": "2026-11-14" }]
    }
  ],
  "notes": { "2026-11-30": "Felt focused today." },
  "settings": { "name": "Faith", "monthlyGoal": 80, "reminders": false, "weekStart": 1 }
}
```

Completions are stored as a list of dates, kept separate from the habit’s settings, so editing a habit never loses its history. Streaks, charts and goals are all calculated from that one list.
`weekdays` uses JavaScript weekday numbers (`0` is Sunday). In `pauses`, `"to": null` means the habit is still paused. Data saved by older versions loads with sensible defaults.

## License

MIT
