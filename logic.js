// Pure rules of the morning game: no DOM, no storage. Checked by test.js.
const dateKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return dateKey(d); };
const weekday = k => fromKey(k).getDay();
const hm = ts => { const d = new Date(ts); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
const minutesOfDay = ts => { const d = new Date(ts); return d.getHours() * 60 + d.getMinutes(); };
const deadlineMinutes = cfg => { const [h, m] = cfg.deadline.split(':').map(Number); return h * 60 + m; };
const inTime = (cfg, rec) => minutesOfDay(rec.end) < deadlineMinutes(cfg);
const prepMinutes = rec => Math.round((rec.end - rec.done.wake) / 60000);

// A weekday with no subjects is a day without school.
const isSchool = (s, k) => !!(s.cfg.subjects[weekday(k)] || []).length && !s.log[k]?.off;
const nextSchool = (s, k) => { for (let i = 1; i < 60; i++) if (isSchool(s, addDays(k, i))) return addDays(k, i); return null; };

// The previous school day's bag: as packed if it was marked, otherwise as that day's timetable says.
const lastBag = (s, k) => { for (let i = 1; i < 60; i++) { const p = addDays(k, -i); if (isSchool(s, p)) return s.log[p]?.bag || s.cfg.subjects[weekday(p)]; } return null; };
function bagDiff(prev, today) {
  const t = [...new Set(today)], p = [...new Set(prev || [])];
  return { out: p.filter(x => !t.includes(x)), in: t.filter(x => !p.includes(x)), stay: t.filter(x => p.includes(x)) };
}

// hourly: Open-Meteo arrays for one day, index = hour
function readWeather(hourly) {
  const feels = Math.round(Math.min(...hourly.apparent_temperature.slice(7, 10)));
  const rain = Math.max(...hourly.precipitation_probability.slice(7, 15));
  if (!Number.isFinite(feels) || !Number.isFinite(rain)) throw new Error('bad weather data');
  return { feels, rain, kind: feels < 10 || rain >= 50 ? 'coat' : feels < 18 ? 'hood' : 'none' };
}

// A morning scores (goals, win, alone, gift) only after a parent approved its mood: mood is true, false, or missing while it waits.
const soloDay = r => !!(r?.solo && r.mood);
const unapproved = (s, since) => Object.keys(s.log).filter(k => k >= since && s.log[k].end && !s.log[k].mood).sort();

const giftList = s => s.cfg.gifts.filter(g => g.text.trim() && g.n > 0).sort((a, b) => a.n - b.n);
// Gifts open in order, by the number of mornings done alone this month.
function giftFor(s, k) {
  const month = Object.keys(s.log).filter(x => x.slice(0, 7) === k.slice(0, 7));
  const solo = month.filter(x => soloDay(s.log[x])).length;
  const given = month.filter(x => x !== k && s.log[x].gift).length;
  const g = giftList(s)[given];
  return g && g.n <= solo ? g.text : null;
}

// Closed gifts sit on the day they open if every coming morning is done alone, so a missed day moves them.
function monthView(s, y, m, today) {
  const days = [], gifts = giftList(s);
  const keys = Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => dateKey(new Date(y, m, i + 1)));
  let solo = keys.filter(k => soloDay(s.log[k])).length, given = keys.filter(k => s.log[k]?.gift).length, ahead = 0;
  for (const k of keys) {
    const rec = s.log[k], d = { k, rec, school: isSchool(s, k), gift: null };
    if (rec?.gift) d.gift = 'open';
    else if (k >= today && d.school && !rec?.end) {
      solo++; ahead++;
      if (gifts[given] && gifts[given].n <= solo) { d.gift = 'closed'; d.left = ahead; given++; }
    }
    days.push(d);
  }
  return days;
}

function weekView(s, k) {
  const sun = addDays(k, -weekday(k));
  const days = Array.from({ length: 7 }, (_, i) => addDays(sun, i)).filter(x => isSchool(s, x) || s.log[x]?.end)
    .map(x => ({ k: x, rec: s.log[x]?.end ? s.log[x] : null }));
  const done = days.filter(d => d.rec).map(d => d.rec), ok = done.filter(r => r.mood);
  return {
    days, done: ok.length, solo: ok.filter(soloDay).length, early: ok.filter(r => inTime(s.cfg, r)).length,
    goals: ok.reduce((n, r) => n + Object.keys(r.done).length, 0),
    avg: done.length ? Math.round(done.reduce((n, r) => n + prepMinutes(r), 0) / done.length) : null,
    best: done.length ? done.reduce((a, r) => minutesOfDay(r.end) < minutesOfDay(a.end) ? r : a).end : null,
  };
}

const SURPRISES = ['לתת חיבוק בוקר למישהו בבית', '10 קפיצות כוכב', 'לסדר את המיטה', 'להגיד בוקר טוב בקול של שדר כדורגל', 'לשתות כוס מים שלמה', 'לשים את הפיג\'מה במקום', 'לעמוד 20 שניות על רגל אחת', 'להגיד משהו נחמד למישהו בבית', 'ריצה במקום, 30 שניות', 'להמציא חגיגת גול חדשה'];
// About one morning in three, fixed per date so a reload does not change it.
function surprise(k) {
  let h = 7; for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  return h % 3 === 0 ? SURPRISES[Math.floor(h / 3) % SURPRISES.length] : null;
}

if (typeof module !== 'undefined') module.exports = { dateKey, addDays, weekday, isSchool, nextSchool, lastBag, bagDiff, readWeather, soloDay, unapproved, giftFor, monthView, weekView, surprise, hm, inTime };
