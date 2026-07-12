/*
 * Tests for the provenance / coverage view. Run: npm test.
 */
const test = require('node:test');
const assert = require('node:assert');
const CQL = require('./analyzer.js');
const PROV = require('./provenance.js');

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
  exists ([Observation: "Bone Mineral Density Test"] B
    where B.effective during Interval[start of "Index Fracture".onset, start of "Index Fracture".onset + 6 months])

define "Numerator":
  "BMD Test After Fracture"`;

test('every claim carries a source line anchor', () => {
  const p = PROV.buildProvenance(CQL.analyze(OMW));
  assert.ok(p.claims.length > 0);
  assert.ok(p.claims.every(c => Number.isInteger(c.line) && c.line >= 1));
  assert.strictEqual(p.counts.sourced, p.counts.total);
});

test('retrieve claim is anchored to the value-set line', () => {
  const a = CQL.analyze(OMW);
  const p = PROV.buildProvenance(a);
  const claim = p.claims.find(c => /Fragility Fracture/.test(c.text));
  assert.ok(claim);
  // The value set appears on the [Condition: "Fragility Fracture"] line.
  const lineText = OMW.split('\n')[claim.line - 1];
  assert.ok(/Fragility Fracture/.test(lineText));
});

test('dependency claim is anchored to the referencing line', () => {
  const a = CQL.analyze(OMW);
  const p = PROV.buildProvenance(a);
  const dep = p.claims.find(c => /Depends on "BMD Test After Fracture"/.test(c.text));
  assert.ok(dep);
  const lineText = OMW.split('\n')[dep.line - 1];
  assert.ok(/BMD Test After Fracture/.test(lineText));
});

test('attribute claims are detected (clinicalStatus, onset)', () => {
  const p = PROV.buildProvenance(CQL.analyze(OMW));
  assert.ok(p.claims.some(c => /Uses the clinicalStatus field/.test(c.text) && c.category === 'Detected'));
});

test('population role is reported as Inferred', () => {
  const p = PROV.buildProvenance(CQL.analyze(OMW));
  const role = p.claims.find(c => /Plays the role: Numerator/.test(c.text));
  assert.ok(role);
  assert.strictEqual(role.category, 'Inferred');
});

test('OMW is fully accounted for (100% line coverage, nothing unaccounted)', () => {
  const p = PROV.buildProvenance(CQL.analyze(OMW));
  assert.strictEqual(p.coverage.percent, 100);
  assert.strictEqual(p.coverage.unaccounted.length, 0);
});

test('an unrecognized line is reported as unaccounted', () => {
  const src = `context Patient\n@@@ stray text\ndefine "A":\n  true`;
  const p = PROV.buildProvenance(CQL.analyze(src));
  const un = p.coverage.unaccounted.map(u => u.text);
  assert.ok(un.some(t => /stray text/.test(t)));
  assert.ok(p.coverage.percent < 100);
});

test('ELM analyses mark structural claims as Detected', () => {
  // Minimal ELM through the analyzer-shaped assemble path is covered elsewhere;
  // here just confirm the category flips to Detected when sourceKind is ELM.
  const a = CQL.analyze(OMW);
  a.sourceKind = 'ELM';
  const p = PROV.buildProvenance(a);
  const rt = p.claims.find(c => /^Returns /.test(c.text));
  assert.strictEqual(rt.category, 'Detected');
});
