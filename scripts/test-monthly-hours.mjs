import assert from 'node:assert/strict';
import Planning from '../planning.js';
import Portfolio from '../portfolio.js';
import { assessDraft, prepare, projectMonth } from '../benchmark/scale-controls.mjs';

const sample = Planning.demo('reference');
const person = sample.profiles[0];
const retained = { '2026-12-22': person.id, '2026-12-29': person.id };
const plan = () => Planning.plan(sample.request, sample, retained);
assert.equal(plan().covered, 240);
assert.ok(plan().rows[0].rejected.some(v => v.code === 'monthly_cap'));
delete retained['2026-12-29'];
assert.ok(plan().rows[0].options.some(v => v.id === person.id));
assert.equal(Planning.monthBalance(person, '2027-01', 0), null);
assert.equal(Planning.monthBalance(person, '2026-12', 300, 240).remaining, 0);
assert.equal(Planning.monthBalance(person, '2026-12', 300, 241).remaining, -1);

const catalog = { clients: Portfolio.CLIENTS, cases: Portfolio.CASES, profiles: Portfolio.PROFILES };
const solve = cases => projectMonth({ ...catalog, cases }, '2026-12', Portfolio.snapshot);
assert.deepEqual(solve(catalog.cases).days.map(d => d.draft.covered), [300, 240, 390, 90]);
const first = structuredClone(catalog.cases.find(f => f.id === 'delais'));
first.visits = first.visits.filter(v => v.id === 'D3');
const next = structuredClone(first);
next.date = '2026-12-29';
next.visits[0] = { ...next.visits[0], id: 'second', client: 'second-client' };
next.trips = [['DEP-118', 'second-client', 16]];
catalog.clients = [...catalog.clients, { ...catalog.clients.find(c => c.id === 'C-12'), id: 'second-client' }];
assert.equal(solve([next, first]).staff['INT-118'], 90);

const team = prepare(Portfolio.snapshot(catalog.cases.find(f => f.id === 'collectivite')));
const assignment = [{ visitId: 'C1', staffIds: ['INT-110', 'INT-139'] }];
const member = team.profilesById.get('INT-139');
member.monthlyContracts = { '2026-12': { target: 120, max: 120, otherBooked: 1 } };
assert.ok(assessDraft(team, assignment).issues.some(v => v.staff === member.id && v.code === 'monthly_cap'));
delete member.monthlyContracts;
assert.ok(assessDraft(team, assignment).issues.some(v => v.staff === member.id && v.code === 'monthly_unknown'));
