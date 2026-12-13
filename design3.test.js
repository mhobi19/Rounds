const test = require('node:test');
const assert = require('node:assert');
const Logic = require('../logic.js');
const Views = require('../views.js');

test('limitUrgency: kein Limit ist nie dringend', () => {
  assert.strictEqual(Logic.limitUrgency(500, null), 'none');
  assert.strictEqual(Logic.limitUrgency(500, 0), 'none');
  assert.strictEqual(Logic.limitUrgency(500, ''), 'none');
});
test('limitUrgency: Schwellen 80 und 100 Prozent', () => {
  assert.strictEqual(Logic.limitUrgency(7.9, 10), 'none');
  assert.strictEqual(Logic.limitUrgency(8, 10), 'warn');
  assert.strictEqual(Logic.limitUrgency(9.99, 10), 'warn');
  assert.strictEqual(Logic.limitUrgency(10, 10), 'full');
  assert.strictEqual(Logic.limitUrgency(12, 10), 'full');
});
test('limitUrgency: Zahlen als Text und fehlende Werte', () => {
  assert.strictEqual(Logic.limitUrgency('9', '10'), 'warn');
  assert.strictEqual(Logic.limitUrgency(undefined, 10), 'none');
});

function rank(today, lp, lg) {
  return Views.rankView({
    rankMode: 'board', period: 'day', board: [], today: today,
    group: { id: 'g', name: 'Test', daily_limit: lp, alcohol_limit_g: lg },
    members: [], uid: 'u'
  });
}
test('Rangliste: Limit erreicht steht in Worten da', () => {
  const html = rank({ points: 10, grams: 5, count: 3 }, 10, 40);
  assert.match(html, /class="urg full"/);
  assert.match(html, /Punkte-Limit erreicht/);
  assert.doesNotMatch(html, /Alkohol-Limit/);
});
test('Rangliste: fast am Limit nennt den Rest', () => {
  const html = rank({ points: 2, grams: 34, count: 3 }, 10, 40);
  assert.match(html, /class="urg warn"/);
  assert.match(html, /Alkohol-Limit fast erreicht\. Noch 6 g\./);
});
test('Rangliste: ohne Dringlichkeit bleibt der ruhige Hinweis', () => {
  const html = rank({ points: 1, grams: 5, count: 1 }, 10, 40);
  assert.doesNotMatch(html, /class="urg/);
  assert.match(html, /Ab Limit gibt es keine Punkte mehr/);
});
test('Rangliste: ohne Limits kein Hinweis und keine Dringlichkeit', () => {
  const html = rank({ points: 99, grams: 99, count: 9 }, null, null);
  assert.doesNotMatch(html, /class="urg/);
  assert.doesNotMatch(html, /Ab Limit/);
});
