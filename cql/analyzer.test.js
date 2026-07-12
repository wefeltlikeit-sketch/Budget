/*
 * Test suite for the CQL Clarity analysis engine.
 * Run with:  node --test cql/analyzer.test.js   (or: npm test)
 *
 * Cases follow the acceptance criteria in the enhancement guide (§2, §5, §7,
 * §8, §18): define extraction edge cases, dependencies, unresolved & circular
 * references, boolean structure, timing, and safety (HTML rendered as text).
 */
const test = require('node:test');
const assert = require('node:assert');
const CQL = require('./analyzer.js');

const OMW = `library OMW_FractureManagement version '1.0.0'

using FHIR version '4.0.1'

include FHIRHelpers version '4.0.1' called FHIRHelpers

parameter MeasurementPeriod default Interval[@2025-01-01, @2026-01-01)

context Patient

define "Initial Population":
  AgeInYearsAt(start of MeasurementPeriod) in Interval[67, 85]
    and Patient.gender = 'female'

define "Index Fracture":
  [Condition: "Fragility Fracture"] F
    where F.clinicalStatus ~ "active"
      and F.onset during MeasurementPeriod

define "BMD Test After Fracture":
  exists (
    [Observation: "Bone Mineral Density Test"] B
      where B.effective during Interval[start of "Index Fracture".onset, start of "Index Fracture".onset + 6 months]
  )

define "Osteoporosis Medication":
  exists (
    [MedicationRequest: "Osteoporosis Medication"] M
      where M.authoredOn during Interval[start of "Index Fracture".onset, start of "Index Fracture".onset + 6 months]
  )

define "Numerator":
  "BMD Test After Fracture" or "Osteoporosis Medication"`;

test('escapeHTML neutralizes script and img payloads', () => {
  assert.strictEqual(CQL.escapeHTML('<script>alert(1)</script>'),
    '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.strictEqual(CQL.escapeHTML('<img src=x onerror=alert(1)>'),
    '&lt;img src=x onerror=alert(1)&gt;');
});

test('analysis output never carries an unescaped payload into expression text', () => {
  const malicious = 'define "Evil":\n  <img src=x onerror=alert(1)>';
  const a = CQL.analyze(malicious);
  // The raw expression is stored verbatim; the UI is responsible for escaping.
  // Confirm escapeHTML on that value produces inert text.
  const rendered = CQL.escapeHTML(a.definitions[0].expression);
  assert.ok(rendered.indexOf('<img') === -1);
  assert.ok(rendered.indexOf('&lt;img') !== -1);
});

test('detects all defines including the final one (no \\Z bug)', () => {
  const a = CQL.analyze(OMW);
  const names = a.definitions.map(d => d.name);
  assert.deepStrictEqual(names, [
    'Initial Population', 'Index Fracture', 'BMD Test After Fracture',
    'Osteoporosis Medication', 'Numerator',
  ]);
});

test('final define at end of file is captured with content', () => {
  const a = CQL.analyze(OMW);
  const num = a.definitions.find(d => d.name === 'Numerator');
  assert.ok(num.expression.includes('BMD Test After Fracture'));
  assert.ok(num.expression.includes('Osteoporosis Medication'));
});

test('multiline defines keep their body and correct source lines', () => {
  const a = CQL.analyze(OMW);
  const ip = a.definitions.find(d => d.name === 'Initial Population');
  assert.strictEqual(ip.sourceStartLine, 11);
  assert.ok(ip.expression.includes('AgeInYearsAt'));
  assert.ok(ip.expression.includes('female'));
});

test('functions after defines do not merge into the previous expression', () => {
  const src = `define "A":\n  1 + 1\n\ndefine function "Helper"(x Integer):\n  x * 2`;
  const a = CQL.analyze(src);
  const A = a.definitions.find(d => d.name === 'A');
  assert.ok(!/Helper/.test(A.expression));
  const h = a.definitions.find(d => d.name === 'Helper');
  assert.strictEqual(h.kind, 'function');
});

test('comments containing "define" are not parsed as declarations', () => {
  const src = `// define "Fake": should be ignored\ndefine "Real":\n  true`;
  const a = CQL.analyze(src);
  const names = a.definitions.map(d => d.name);
  assert.deepStrictEqual(names, ['Real']);
});

test('strings containing keywords do not create phantom retrieves', () => {
  const src = `define "Note":\n  'this text mentions define and exists'`;
  const a = CQL.analyze(src);
  assert.strictEqual(a.definitions.length, 1);
  assert.strictEqual(a.definitions[0].retrieves.length, 0);
});

test('dependency graph: Numerator depends on the two compliance defines', () => {
  const a = CQL.analyze(OMW);
  assert.deepStrictEqual(a.dependencyGraph['Numerator'].sort(),
    ['BMD Test After Fracture', 'Osteoporosis Medication']);
});

test('value-set names inside retrieves are not treated as references', () => {
  const a = CQL.analyze(OMW);
  const idx = a.definitions.find(d => d.name === 'Index Fracture');
  assert.deepStrictEqual(idx.references, []);
  assert.strictEqual(idx.retrieves[0].valueSet, 'Fragility Fracture');
});

test('unresolved references are detected and flagged', () => {
  const src = `define "Numerator":\n  "Does Not Exist" or "Also Missing"`;
  const a = CQL.analyze(src);
  const names = a.unresolvedReferences.map(u => u.name).sort();
  assert.deepStrictEqual(names, ['Also Missing', 'Does Not Exist']);
  assert.ok(a.reviewFlags.some(f => /Unresolved reference/.test(f.message)));
});

test('circular dependencies produce a High-severity flag', () => {
  const src = `define "A":\n  "B"\n\ndefine "B":\n  "A"`;
  const a = CQL.analyze(src);
  assert.ok(a.cycles.length >= 1);
  assert.ok(a.reviewFlags.some(f => f.severity === 'High' && /Circular/.test(f.message)));
});

test('boolean structure: AND renders as ALL of, with age & gender humanized', () => {
  const a = CQL.analyze(OMW);
  const ip = a.definitions.find(d => d.name === 'Initial Population');
  const text = ip.booleanLines.join('\n');
  assert.ok(/ALL of the following/.test(text));
  assert.ok(/between 67 and 85/.test(text));
  assert.ok(/Patient is female/.test(text));
});

test('boolean structure: OR renders as AT LEAST ONE of', () => {
  const a = CQL.analyze(OMW);
  const num = a.definitions.find(d => d.name === 'Numerator');
  const text = num.booleanLines.join('\n');
  assert.ok(/AT LEAST ONE of/.test(text));
  assert.ok(/BMD Test After Fracture/.test(text));
});

test('not exists renders as a NONE / "There is NO" clause', () => {
  const src = `define "No Hospice":\n  not exists ([Condition: "Hospice"] H)`;
  const a = CQL.analyze(src);
  const text = a.definitions[0].booleanLines.join('\n');
  assert.ok(/There is NO/.test(text));
});

test('temporal window (six-month follow-up) is extracted', () => {
  const a = CQL.analyze(OMW);
  const win = a.temporalFlows.find(w => w.definition === 'BMD Test After Fracture');
  assert.ok(win, 'expected a temporal window for the BMD define');
  assert.ok(/6 months/.test(win.windowEnds));
});

test('Last() without sort raises a Review flag; with sort it does not', () => {
  const noSort = CQL.analyze(`define "X":\n  Last([Observation: "HbA1c"] O)`);
  assert.ok(noSort.reviewFlags.some(f => /without an explicit sort/.test(f.message)));
  const withSort = CQL.analyze(`define "X":\n  Last([Observation: "HbA1c"] O sort by effective desc)`);
  assert.ok(!withSort.reviewFlags.some(f => /without an explicit sort/.test(f.message)));
});

test('CRLF and LF line endings produce identical definition counts', () => {
  const lf = OMW;
  const crlf = OMW.replace(/\n/g, '\r\n');
  assert.strictEqual(CQL.analyze(lf).definitions.length,
    CQL.analyze(crlf).definitions.length);
});

test('population flow orders roles and builds a narrative', () => {
  const a = CQL.analyze(OMW);
  const roles = a.populationFlow.steps.map(s => s.role);
  assert.deepStrictEqual(roles, ['Initial Population', 'Numerator']);
  assert.ok(/Initial Population/.test(a.populationFlow.narrative));
});

test('library metadata and confidence are populated', () => {
  const a = CQL.analyze(OMW);
  assert.strictEqual(a.library.name, 'OMW_FractureManagement');
  assert.strictEqual(a.library.context, 'Patient');
  assert.strictEqual(a.library.model, 'FHIR');
  assert.strictEqual(a.summary.confidence, 'High');
});

test('empty input does not throw and yields no definitions', () => {
  const a = CQL.analyze('');
  assert.strictEqual(a.definitions.length, 0);
  assert.strictEqual(a.validation.structure, 'No definitions found');
});
