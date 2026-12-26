// node test.js
const a = require('assert'), L = require('./logic.js');
const S = () => ({ cfg: { deadline: '07:30', subjects: { 0: ['א', 'ב'], 1: ['ב', 'ג'], 2: ['א'], 3: ['א'], 4: ['א'], 5: ['ד'] }, gifts: [{ n: 4, text: 'שני' }, { n: 2, text: 'ראשון' }, { n: 9, text: ' ' }] }, log: {} });
const at = (k, h, m) => { const [y, mo, d] = k.split('-').map(Number); return +new Date(y, mo - 1, d, h, m); };
const day = (k, h, m, solo) => ({ done: { wake: at(k, 6, 45), eat: 1 }, end: at(k, h, m), solo, mood: true, bag: ['א'] });

// bag: the difference only; first time everything goes in
a.deepEqual(L.bagDiff(['א', 'ב'], ['ב', 'ג']), { out: ['א'], in: ['ג'], stay: ['ב'] });
a.deepEqual(L.bagDiff(null, ['א', 'א']), { out: [], in: ['א'], stay: [] });
let s = S(); s.log['2026-12-25'] = { bag: ['ה'] };
a.deepEqual(L.lastBag(s, '2026-12-27'), ['ה'], 'Sunday compares with what was packed on Friday');
a.deepEqual(L.lastBag(S(), '2026-12-27'), ['ד'], 'nothing marked: Friday\'s timetable');
s.log['2026-12-28'] = { off: true };
a.deepEqual(L.lastBag(s, '2026-12-29'), ['א', 'ב'], 'a day off is skipped');

// school days
a.equal(L.weekday('2026-12-26'), 6); a.equal(L.isSchool(s, '2026-12-26'), false);
a.equal(L.nextSchool(s, '2026-12-26'), '2026-12-27');
a.equal(L.addDays('2026-12-31', 1), '2027-01-01');

// weather
const w = (t, r) => L.readWeather({ apparent_temperature: Array(24).fill(t), precipitation_probability: Array(24).fill(r) }).kind;
a.deepEqual([w(8, 0), w(15, 0), w(15, 60), w(22, 0)], ['coat', 'hood', 'coat', 'none']);
a.throws(() => L.readWeather({ apparent_temperature: [], precipitation_probability: [] }));

// gifts: open in order on mornings done alone, and a missed day moves the closed ones
s = S(); s.log['2026-12-01'] = day('2026-12-01', 7, 10, true); a.equal(L.giftFor(s, '2026-12-01'), null);
s.log['2026-12-02'] = day('2026-12-02', 7, 40, true); a.equal(L.giftFor(s, '2026-12-02'), 'ראשון'); s.log['2026-12-02'].gift = 'ראשון';
const closed = (t) => L.monthView(s, 2026, 11, t).filter(d => d.gift === 'closed').map(d => [d.k, d.left]);
a.deepEqual(closed('2026-12-03'), [['2026-12-04', 2]]);
a.deepEqual(closed('2026-12-04'), [['2026-12-06', 2]]);
s.log['2027-01-03'] = day('2027-01-03', 7, 0, true); a.equal(L.giftFor(s, '2027-01-03'), null, 'a new month starts from zero');

// week
const v = L.weekView(s, '2026-12-05');
a.deepEqual([v.days.length, v.done, v.solo, v.early, v.avg, L.hm(v.best)], [6, 2, 2, 1, 40, '7:10']);
a.equal(L.inTime(s.cfg, day('2026-12-02', 7, 30, true)), false, '7:30 itself is not before 7:30');

// no parent approval, no score: the times are still measured
for (const mood of [undefined, false]) {
  s = S(); for (const k of ['2026-12-01', '2026-12-02']) s.log[k] = { ...day(k, 7, 10, true), mood };
  const u = L.weekView(s, '2026-12-05');
  a.deepEqual([u.done, u.solo, u.early, u.goals, u.avg], [0, 0, 0, 0, 25]);
  a.equal(L.giftFor(s, '2026-12-02'), null);
  a.deepEqual(L.unapproved(s, '2026-12-02'), ['2026-12-02']);
  s.log['2026-12-02'].mood = true; a.equal(L.giftFor(s, '2026-12-02'), null, 'one of two approved');
  s.log['2026-12-01'].mood = true; a.equal(L.giftFor(s, '2026-12-01'), 'ראשון', 'a late approval opens the gift');
  a.deepEqual(L.unapproved(s, '2026-12-01'), []);
}

// surprises: stable per date, on some mornings only
const n = Array.from({ length: 300 }, (_, i) => L.surprise(L.addDays('2026-12-27', i))).filter(Boolean).length;
a.ok(n > 60 && n < 140, 'surprises ' + n); a.equal(L.surprise('2027-01-05'), L.surprise('2027-01-05'));
console.log('ok, surprises in 300 days:', n);
