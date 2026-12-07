const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText;
  module._compile(output, filename);
};
const { createAssessment, currentCard, beginExposure, deferCard, resolveAway, resumeAssessment, isRequiredAnswerExposure, backCard, answerCard, latencyFirmness, chemistryV2, selectVenueTypes, joinerShapeFit, preferenceFit, fillVenues } = require('../src/fullEngine.ts');
const { tabForScreen, footerVisibleForScreen, initialTabHistories } = require('../src/routeKernel.ts');
const { vibeName } = require('../src/algorithms.ts');
const { DemoService } = require('../src/services.ts');
const { MAX_SECURE_STORE_CHUNK_BYTES, splitSecureStoreValue } = require('../src/secureStoreChunks.ts');

function testSecureStoreChunksRespectByteLimitAndPreserveUnicode() {
  const value = `${'SHUFFL nightlife '.repeat(220)}🎶दिल्ली✨`;
  const chunks = splitSecureStoreValue(value);
  assert.ok(chunks.length > 1);
  assert.equal(chunks.join(''), value);
  for (const chunk of chunks) assert.ok(Buffer.byteLength(chunk, 'utf8') <= MAX_SECURE_STORE_CHUNK_BYTES);
}

function testAwayPromptDiscardsTimeoutsAndResumesInPlace() {
  let state = createAssessment();
  const first = currentCard(state);
  state = beginExposure(state, 0);
  state = deferCard(state, 'timeout', 12000);
  state = beginExposure(state, 13000);
  state = deferCard(state, 'timeout', 25000);
  assert.equal(state.awayPrompt, true);
  assert.equal(state.paused, true);
  const resumed = resolveAway(state, 'present');
  assert.equal(resumed.paused, false);
  assert.equal(resumed.awayPrompt, false);
  assert.equal(resumed.exposures.length, 0);
  assert.notEqual(currentCard(resumed).id, first.id);
}
function testAwayChoiceResetsToFirstTimedOutCard() {
  let state = createAssessment();
  const first = currentCard(state);
  state = { ...state, exposures: [{ card: { ...first }, index: 0, startedAt: 1, endedAt: 2, endedBy: 'back', nextCount: 0 }] };
  state = beginExposure(state, 0);
  state = deferCard(state, 'timeout', 12000);
  state = beginExposure(state, 13000);
  state = deferCard(state, 'timeout', 25000);
  const returned = resolveAway(state, 'away');
  assert.equal(currentCard(returned).id, first.id);
  assert.equal(returned.exposures.length, 1);
  assert.equal(returned.exposures[0].endedBy, 'back');
  assert.equal(returned.history.length, 0);
  assert.equal(returned.paused, false);
}
function testUnansweredPauseRequiresExplicitResume() {
  let state = createAssessment();
  const first = currentCard(state);
  state = beginExposure(state, 0);
  state = deferCard(state, 'timeout', 12000);
  state = beginExposure(state, 13000);
  state = deferCard(state, 'timeout', 25000);
  const paused = resolveAway(state, 'unanswered');
  assert.equal(paused.paused, true);
  assert.equal(paused.awayPrompt, false);
  assert.equal(currentCard(paused).id, first.id);
  const resumed = resumeAssessment(paused);
  assert.equal(resumed.paused, false);
  assert.equal(resumeAssessment(resumed), resumed);
}
function testThirdExposureCannotBeDeferred() {
  let state = createAssessment();
  const card = currentCard(state);
  state = { ...state, exposures: [0, 1].map((n) => ({ card, index: n, startedAt: n * 1000, endedAt: n * 1000 + 800, endedBy: 'next', nextCount: n + 1 })) };
  assert.equal(isRequiredAnswerExposure(state), true);
  state = beginExposure(state, 3000);
  assert.equal(isRequiredAnswerExposure(state), true);
  assert.equal(deferCard(state, 'next', 4000), state);
}
function testBackAfterAnsweredCardReturnsToTheCurrentCard() {
  let state = createAssessment();
  const first = currentCard(state);
  state = beginExposure(state, 100);
  state = answerCard(state, 'UP', 200);
  state = beginExposure(state, 300);
  state = backCard(state, 400);
  assert.equal(currentCard(state).id, first.id);
  state = beginExposure(state, 500);
  state = answerCard(state, 'LOVE', 600);
  assert.notEqual(currentCard(state).id, first.id);
}
function testBackRecordsExposureAndReturnsToPreviousCard() {
  let state = createAssessment();
  const first = currentCard(state);
  state = beginExposure(state, 100);
  state = deferCard(state, 'next', 500);
  const current = currentCard(state);
  state = beginExposure(state, 600);
  const returned = backCard(state, 900);
  assert.equal(currentCard(returned).id, first.id);
  const backExposure = returned.exposures.find((exposure) => exposure.card.id === current.id);
  assert.equal(backExposure.endedBy, 'back');
  assert.equal(backExposure.latency, 300);
}
function testOneTimeoutDoesNotOpenAwayPrompt() {
  let state = createAssessment();
  const first = currentCard(state);
  state = beginExposure(state, 0);
  state = deferCard(state, 'timeout', 12000);
  assert.equal(state.awayPrompt, false);
  assert.equal(state.paused, false);
  assert.notEqual(currentCard(state).id, first.id);
}

function testDailySwipeUsesTwelveCardsWithSeparatedFactorPairs() {
  const state = createAssessment();
  assert.equal(state.queue.length, 12);
  const positions = new Map();
  state.queue.forEach((card, index) => {
    const previous = positions.get(card.factor);
    if (previous !== undefined) assert.ok(index - previous >= 3);
    positions.set(card.factor, index);
  });
}

function testDailySwipeDoesNotInsertDeferredPartnerCards() {
  let state = createAssessment();
  const initialLength = state.queue.length;
  state = beginExposure(state, 100);
  state = deferCard(state, 'next', 200);
  assert.equal(state.queue.length, initialLength);
}
function testVenueTypesUseMaximinTopFactorSatisfaction() {
  const types = selectVenueTypes([{ GAMES: 88 }, { GAMES: 12 }], 6);
  assert.equal(types[0], 'pub');
  assert.equal(types.includes('games bar'), false);
}

function testScoreRoundingAndPoliticalPreferenceParity() {
  assert.equal(chemistryV2([{ AFFIL: 50 }, { AFFIL: 51 }]).vector.AFFIL, 51);
  const venue = { name: 'venue', pol_sense: 'classy', scores: { POL: 100 } };
  const member = { preferences: { POL: 100 }, pol_sense: 'current' };
  assert.equal(preferenceFit(venue, [member]), 125);
  assert.equal(preferenceFit({ ...venue, pol_sense: 'both' }, [member]), 325);
  const preferences = { preferences: { FOOD: 90, LIVE: 90, POL: 0, SCEN: 0, NOV: 0, HERIT: 0 } };
  const pool = [{ name: 'food', type: 'pub', scores: { FOOD: 90, LIVE: 0 } }, { name: 'live', type: 'pub', scores: { FOOD: 0, LIVE: 90 } }];
  assert.deepEqual(fillVenues(['pub', 'pub'], [preferences], pool).map(item => item.name), ['food', 'live']);
  assert.deepEqual(fillVenues(['club'], [{}], [pool[0]]), []);
  const novelty = { preferences: { FOOD: 0, LIVE: 0, POL: 0, SCEN: 0, NOV: 100, HERIT: 0 }, visited_venues: ['known'] };
  assert.equal(preferenceFit({ name: 'known', type: 'pub', scores: {} }, [novelty]), 40);
  assert.equal(preferenceFit({ name: 'new', type: 'pub', scores: {} }, [novelty]), 200);
}

function testCanonicalTabRouting() {
  assert.equal(tabForScreen('discover'), 'HOME');
  assert.equal(tabForScreen('shuffl'), 'SHFFL');
  assert.equal(tabForScreen('rooms'), 'NIGHTS');
  assert.equal(tabForScreen('people'), 'PEOPLE');
  assert.equal(footerVisibleForScreen('welcome'), false);
  assert.equal(footerVisibleForScreen('discover'), true);
  assert.deepEqual(initialTabHistories(), {
    HOME: ['discover'],
    SHFFL: ['shuffl'],
    NIGHTS: ['rooms'],
    PEOPLE: ['people'],
  });
}

function testRoamBendConsensusAndDurationCap() {
  const flexibleLow = chemistryV2([{ ROAM: 92 }, { ROAM: 30 }], 6);
  assert.equal(flexibleLow.roam, 92);
  assert.equal(flexibleLow.stopCount, 3);
  const fastBandOpposition = chemistryV2([{ ROAM: 92 }, { ROAM: 25, latency_firmness: { ROAM: 0.9 } }], 6);
  assert.equal(fastBandOpposition.roamSplit, true);
  assert.equal(fastBandOpposition.stopCount, 2);
  assert.deepEqual(fastBandOpposition.stopDurations, [0.55, 0.45]);
  const shortNight = chemistryV2([{ ROAM: 92 }], 3);
  assert.equal(shortNight.stopCount, 1);
}

function testLatencyFirmnessUsesPostWarmupAnsweredCards() {
  const factorIds = ['ENRG', 'AFFIL', 'CROWD', 'TALK', 'ROAM', 'MOVE', 'GAMES'];
  const state = createAssessment();
  state.answers = Object.fromEntries(factorIds.map((factor) => [`V-${factor}-A`, 'LOVE']));
  state.exposures = factorIds.map((factor, index) => ({ card: { id: `V-${factor}-A`, factor, side: 'A' }, index: index + 3, startedAt: 0, endedAt: 100, endedBy: 'swiped', nextCount: 0, latency: (index + 1) * 100 }));
  const firmness = latencyFirmness(state);
  assert.equal(firmness.ENRG, 1);
  assert.equal(firmness.GAMES, 0);
}

function testVibeNameV4UsesTheChosenTopAndFactorWeightForSecondTie() {
  const scores = { ENRG: 88, AFFIL: 12, CROWD: 88, TALK: 62, ROAM: 50, MOVE: 50, GAMES: 50 };
  assert.equal(vibeName(scores, {}, 'CROWD'), 'Noise-Seeker Climber');
  assert.equal(vibeName({ ENRG: 88, AFFIL: 88, CROWD: 12, TALK: 50, ROAM: 50, MOVE: 50, GAMES: 50 }), 'Climber Mingler');
  assert.equal(vibeName({ ENRG: 88, AFFIL: 50, CROWD: 50, TALK: 50, ROAM: 50, MOVE: 50, GAMES: 50 }), 'Climber');
}


function testJoinerShapeFitUsesFrozenTypesAndRoamBend() {
  const member = { ENRG: 12, AFFIL: 88, CROWD: 12, TALK: 70, ROAM: 12, MOVE: 12, GAMES: 12 };
  assert.deepEqual(joinerShapeFit(member, ['table for the night'], 1), { eligible: true, reasons: [] });
  const mismatch = joinerShapeFit({ ...member, AFFIL: 12 }, ['table for the night'], 3);
  assert.equal(mismatch.eligible, false);
  assert.ok(mismatch.reasons.some(reason => reason.includes('AFFIL')));
  assert.ok(mismatch.reasons.some(reason => reason.includes('ROAM')));
}

async function testDemoRoomJoinRequestEndToEnd() {
  const room = (await DemoService.listHostedRooms()).find(item => item.id === 'room-demo');
  assert.ok(room);
  const created = await DemoService.requestToJoin(room.id, 'mobile-test-joiner', 'Joining for dinner', { ENRG: 12, AFFIL: 88, CROWD: 12, TALK: 70, ROAM: 12, MOVE: 12, GAMES: 12 });
  const rejectedFit = await DemoService.getRoomEligibility(room.id, { ENRG: 95, AFFIL: 5, CROWD: 5, TALK: 5, ROAM: 95, MOVE: 95, GAMES: 95 });
  assert.equal(rejectedFit.eligible, false);
  assert.equal(created.status, 'pending');
  assert.equal((await DemoService.requestToJoin(room.id, 'mobile-test-joiner', '', { ENRG: 12, AFFIL: 88, CROWD: 12, TALK: 70, ROAM: 12, MOVE: 12, GAMES: 12 })).id, created.id);
  assert.equal((await DemoService.getJoinRequests(room.id)).length, 1);
  const decision = await DemoService.decideJoinRequest(room.id, created.id, 'accepted');
  assert.equal(decision.plan_frozen, true);
  assert.deepEqual(decision.room.members, ['demo-user', 'mobile-test-joiner']);
  assert.equal((await DemoService.getJoinRequests(room.id)).length, 0);
}

for (const test of [testSecureStoreChunksRespectByteLimitAndPreserveUnicode, testDailySwipeUsesTwelveCardsWithSeparatedFactorPairs, testDailySwipeDoesNotInsertDeferredPartnerCards, testOneTimeoutDoesNotOpenAwayPrompt, testAwayPromptDiscardsTimeoutsAndResumesInPlace, testAwayChoiceResetsToFirstTimedOutCard, testUnansweredPauseRequiresExplicitResume, testThirdExposureCannotBeDeferred, testBackRecordsExposureAndReturnsToPreviousCard, testBackAfterAnsweredCardReturnsToTheCurrentCard, testVibeNameV4UsesTheChosenTopAndFactorWeightForSecondTie, testLatencyFirmnessUsesPostWarmupAnsweredCards, testRoamBendConsensusAndDurationCap, testVenueTypesUseMaximinTopFactorSatisfaction, testJoinerShapeFitUsesFrozenTypesAndRoamBend, testScoreRoundingAndPoliticalPreferenceParity, testCanonicalTabRouting]) test();
testDemoRoomJoinRequestEndToEnd().then(() => console.log('17 mobile assessment, naming, plan-chemistry, parity, route, room-flow, and persistence tests passed')).catch(error => { console.error(error); process.exitCode = 1; });
