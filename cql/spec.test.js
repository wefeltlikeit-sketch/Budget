/*
 * Tests for the Spec Document Generator (spec.js) and the analyzer's
 * data-element extraction. Run: node --test cql/spec.test.js (or npm test).
 */
const test = require('node:test');
const assert = require('node:assert');
const CQL = require('./analyzer.js');
const SPEC = require('./spec.js');

const OMW = `library OMW_FractureManagement version '1.0.0'
using FHIR version '4.0.1'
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

define "Numerator":
  "BMD Test After Fracture"`;

test('analyzer extracts FHIR attributes read per definition', () => {
  const a = CQL.analyze(OMW);
  const idx = a.definitions.find(d => d.name === 'Index Fracture');
  assert.ok(idx.attributesRead.includes('clinicalStatus'));
  assert.ok(idx.attributesRead.includes('onset'));
  const bmd = a.definitions.find(d => d.name === 'BMD Test After Fracture');
  assert.ok(bmd.attributesRead.includes('effective'));
});

test('business spec has narrative sections and no CQL code blocks', () => {
  const a = CQL.analyze(OMW);
  const spec = SPEC.buildSpec(a, 'business');
  const md = SPEC.specToMarkdown(spec);
  assert.ok(/Measure Specification/.test(spec.title));
  assert.ok(/## Purpose/.test(md));
  assert.ok(/## Who is measured/.test(md));
  assert.ok(/## Eligibility & criteria/.test(md));
  // Business doc must not dump raw CQL fences.
  assert.ok(!/```cql/.test(md));
  // But must contain the humanized logic.
  assert.ok(/between 67 and 85/.test(md));
});

test('business spec surfaces value-set caveat under assumptions', () => {
  const a = CQL.analyze(OMW);
  const md = SPEC.specToMarkdown(SPEC.buildSpec(a, 'business'));
  assert.ok(/Assumptions & things to confirm/.test(md));
  assert.ok(/Value-set membership is asserted/i.test(md));
});

test('engineer brief includes code, data matrix, and gotchas', () => {
  const a = CQL.analyze(OMW);
  const spec = SPEC.buildSpec(a, 'engineer');
  const md = SPEC.specToMarkdown(spec);
  assert.ok(/Engineering Intent Brief/.test(spec.title));
  assert.ok(/```cql/.test(md));                     // has code
  assert.ok(/## Data requirements/.test(md));        // has matrix
  assert.ok(/Fragility Fracture/.test(md));          // value set in matrix
  assert.ok(/clinicalStatus/.test(md));              // attributes in matrix
  assert.ok(/## Review flags/.test(md));
});

test('engineer brief proposes a dependency-first evaluation order', () => {
  const a = CQL.analyze(OMW);
  const md = SPEC.specToMarkdown(SPEC.buildSpec(a, 'engineer'));
  // BMD depends on Index Fracture, so Index Fracture must appear before it.
  const idxPos = md.indexOf('Index Fracture →') >= 0 ? md.indexOf('Index Fracture') : md.search(/evaluation order[^\n]*Index Fracture/);
  assert.ok(/evaluation order/i.test(md));
  const order = md.match(/evaluation order[^\n]*/i)[0];
  assert.ok(order.indexOf('Index Fracture') < order.indexOf('BMD Test After Fracture'));
});

test('topoOrder places dependencies before dependents', () => {
  const order = SPEC._internals.topoOrder({ A: ['B'], B: [], C: ['A'] });
  assert.ok(order.indexOf('B') < order.indexOf('A'));
  assert.ok(order.indexOf('A') < order.indexOf('C'));
});

test('HTML rendering escapes untrusted content', () => {
  const a = CQL.analyze('define "Evil":\n  <img src=x onerror=alert(1)>');
  const html = SPEC.specToHTML(SPEC.buildSpec(a, 'engineer'));
  assert.ok(html.indexOf('<img src=x') === -1);
  assert.ok(html.indexOf('&lt;img src=x') !== -1);
});

test('standalone HTML is a full document with a print button', () => {
  const a = CQL.analyze(OMW);
  const doc = SPEC.toStandaloneHTML(SPEC.buildSpec(a, 'business'));
  assert.ok(/^<!doctype html>/i.test(doc));
  assert.ok(/window\.print\(\)/.test(doc));
  assert.ok(/<title>/.test(doc));
});

test('markdown tree uses indentation for nested boolean logic', () => {
  const a = CQL.analyze(OMW);
  const md = SPEC.specToMarkdown(SPEC.buildSpec(a, 'business'));
  assert.ok(/ALL of the following/.test(md));
  assert.ok(/- {2}- |\n {2}- /.test(md) || /\n {2}- /.test(md)); // some indented sub-item
});
