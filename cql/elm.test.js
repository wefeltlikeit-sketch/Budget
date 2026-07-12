/*
 * Tests for the ELM ingestion adapter (elm.js). Run: npm test.
 * Uses a compact, representative ELM library modeled on the OMW measure.
 */
const test = require('node:test');
const assert = require('node:assert');
const ELM = require('./elm.js');
const SPEC = require('./spec.js');

// ---- ELM building helpers (keep the fixture readable) ----------------------
const lit = (v, t) => ({ type: 'Literal', valueType: t || '{urn:hl7-org:elm-types:r1}Integer', value: v });
const prop = (path, srcName) => ({ type: 'Property', path: path, scope: srcName });
const vsref = (name) => ({ type: 'ValueSetRef', name: name });
const retrieve = (rt, vs) => ({ type: 'Retrieve', dataType: '{http://hl7.org/fhir}' + rt, codes: vsref(vs) });
const exprRef = (name) => ({ type: 'ExpressionRef', name: name });
const query = (alias, rt, vs, where) => ({ type: 'Query', source: [{ alias: alias, expression: retrieve(rt, vs) }], where: where });
const exists = (op) => ({ type: 'Exists', operand: op });
const includedIn = (a, b) => ({ type: 'IncludedIn', operand: [a, b] });
const equal = (a, b) => ({ type: 'Equal', operand: [a, b] });
const equiv = (a, b) => ({ type: 'Equivalent', operand: [a, b] });
const and = (arr) => ({ type: 'And', operand: arr });
const or = (arr) => ({ type: 'Or', operand: arr });
const ageIn = (lo, hi) => ({ type: 'In', operand: [{ type: 'CalculateAgeAt', operand: [] }, { type: 'Interval', low: lit(lo), high: lit(hi) }] });
const start = (op) => ({ type: 'Start', operand: op });
const add = (a, q) => ({ type: 'Add', operand: [a, q] });
const qty = (v, u) => ({ type: 'Quantity', value: v, unit: u });

const fractureOnset = prop('onset', 'F');
const sixMonthWindow = { type: 'Interval', low: start(prop('onset', 'IF')), high: add(start(prop('onset', 'IF')), qty(6, 'month')) };

const ELM_LIB = {
  library: {
    identifier: { id: 'OMW', version: '1.0.0' },
    schemaIdentifier: { id: 'urn:hl7-org:elm', version: 'r1' },
    usings: { def: [
      { localIdentifier: 'System', uri: 'urn:hl7-org:elm-types:r1' },
      { localIdentifier: 'FHIR', uri: 'http://hl7.org/fhir', version: '4.0.1' },
    ] },
    includes: { def: [{ localIdentifier: 'FHIRHelpers', path: 'FHIRHelpers', version: '4.0.1' }] },
    parameters: { def: [{ name: 'MeasurementPeriod' }] },
    valueSets: { def: [
      { name: 'Fragility Fracture', id: 'urn:oid:1' },
      { name: 'Bone Mineral Density Test', id: 'urn:oid:2' },
      { name: 'Osteoporosis Medication', id: 'urn:oid:3' },
    ] },
    contexts: { def: [{ name: 'Patient' }] },
    statements: { def: [
      { name: 'Patient', context: 'Patient', expression: { type: 'SingletonFrom', operand: retrieve('Patient', '') } },
      {
        name: 'Initial Population', context: 'Patient', locator: '6:1-7:40',
        annotation: [{ type: 'Annotation', s: { s: [{ value: ['define "Initial Population":\n  '] }, { value: ['AgeInYearsAt(...) in Interval[67, 85]\n    and Patient.gender = \'female\''] }] } }],
        expression: and([ ageIn(67, 85), equal(prop('gender', 'Patient'), lit('female', '{urn:hl7-org:elm-types:r1}String')) ]),
      },
      {
        name: 'Index Fracture', context: 'Patient', locator: '9:1-12:40',
        expression: query('F', 'Condition', 'Fragility Fracture',
          and([ equiv(prop('clinicalStatus', 'F'), lit('active', '{urn:hl7-org:elm-types:r1}String')), includedIn(fractureOnset, { type: 'ParameterRef', name: 'MeasurementPeriod' }) ])),
      },
      {
        name: 'BMD Test After Fracture', context: 'Patient',
        expression: exists(query('B', 'Observation', 'Bone Mineral Density Test', includedIn(prop('effective', 'B'), sixMonthWindow))),
      },
      {
        name: 'Osteoporosis Medication', context: 'Patient',
        expression: exists(query('M', 'MedicationRequest', 'Osteoporosis Medication', includedIn(prop('authoredOn', 'M'), sixMonthWindow))),
      },
      {
        name: 'Numerator', context: 'Patient',
        annotation: [{ type: 'Annotation', s: { s: [{ value: ['define "Numerator":\n  "BMD Test After Fracture" or "Osteoporosis Medication"'] }] } }],
        expression: or([ exprRef('BMD Test After Fracture'), exprRef('Osteoporosis Medication') ]),
      },
    ] },
  },
};

test('looksLikeELM distinguishes ELM from CQL text', () => {
  assert.ok(ELM.looksLikeELM(ELM_LIB));
  assert.ok(!ELM.looksLikeELM('library Foo version \'1\''));
  assert.ok(!ELM.looksLikeELM({ hello: 'world' }));
});

test('reads library metadata exactly from ELM', () => {
  const a = ELM.analyzeELM(ELM_LIB);
  assert.strictEqual(a.library.name, 'OMW');
  assert.strictEqual(a.library.version, '1.0.0');
  assert.strictEqual(a.library.model, 'FHIR');
  assert.strictEqual(a.library.modelVersion, '4.0.1');
  assert.strictEqual(a.library.context, 'Patient');
  assert.strictEqual(a.sourceKind, 'ELM');
  assert.strictEqual(a.summary.confidence, 'High');
  assert.strictEqual(a.validation.syntax, 'Compiled (ELM provided)');
});

test('skips the compiler-generated Patient context statement', () => {
  const a = ELM.analyzeELM(ELM_LIB);
  const names = a.definitions.map(d => d.name);
  assert.deepStrictEqual(names, [
    'Initial Population', 'Index Fracture', 'BMD Test After Fracture',
    'Osteoporosis Medication', 'Numerator',
  ]);
});

test('resolves exact dependencies from ExpressionRef nodes', () => {
  const a = ELM.analyzeELM(ELM_LIB);
  assert.deepStrictEqual(a.dependencyGraph['Numerator'].sort(),
    ['BMD Test After Fracture', 'Osteoporosis Medication']);
});

test('extracts retrieves, value sets and attributes from the tree', () => {
  const a = ELM.analyzeELM(ELM_LIB);
  const idx = a.definitions.find(d => d.name === 'Index Fracture');
  assert.strictEqual(idx.retrieves[0].resourceType, 'Condition');
  assert.strictEqual(idx.retrieves[0].valueSet, 'Fragility Fracture');
  assert.ok(idx.attributesRead.includes('clinicalStatus'));
  assert.ok(idx.attributesRead.includes('onset'));
});

test('boolean tree: AND with humanized age and gender', () => {
  const a = ELM.analyzeELM(ELM_LIB);
  const ip = a.definitions.find(d => d.name === 'Initial Population');
  const text = ip.booleanLines.join('\n');
  assert.ok(/ALL of the following/.test(text));
  assert.ok(/between 67 and 85/.test(text));
  assert.ok(/Patient is female/.test(text));
});

test('boolean tree: OR of definition references (Numerator)', () => {
  const a = ELM.analyzeELM(ELM_LIB);
  const num = a.definitions.find(d => d.name === 'Numerator');
  const text = num.booleanLines.join('\n');
  assert.ok(/AT LEAST ONE of/.test(text));
  assert.ok(/BMD Test After Fracture/.test(text));
});

test('exists renders as an "at least one … exists" atom', () => {
  const a = ELM.analyzeELM(ELM_LIB);
  const bmd = a.definitions.find(d => d.name === 'BMD Test After Fracture');
  assert.ok(/At least one/.test(bmd.booleanLines.join('\n')));
  assert.ok(/Bone Mineral Density Test/.test(bmd.booleanLines.join('\n')));
});

test('temporal window captures the six-month follow-up', () => {
  const a = ELM.analyzeELM(ELM_LIB);
  const win = a.temporalFlows.find(w => w.definition === 'BMD Test After Fracture');
  assert.ok(win, 'expected a temporal window');
  assert.ok(/6 months/.test(win.windowEnds));
});

test('MedicationRequest raises the order-not-dispense flag', () => {
  const a = ELM.analyzeELM(ELM_LIB);
  assert.ok(a.reviewFlags.some(f => /MedicationRequest represents an order/.test(f.message)));
});

test('ELM output flows into the spec generator (engineer brief)', () => {
  const a = ELM.analyzeELM(ELM_LIB);
  const md = SPEC.specToMarkdown(SPEC.buildSpec(a, 'engineer'));
  assert.ok(/## Data requirements/.test(md));
  assert.ok(/Fragility Fracture/.test(md));
  assert.ok(/clinicalStatus/.test(md));
});

test('accepts a JSON string as well as an object', () => {
  const a = ELM.analyzeELM(JSON.stringify(ELM_LIB));
  assert.strictEqual(a.definitions.length, 5);
});

test('reconstructed source view uses annotation text where present', () => {
  const a = ELM.analyzeELM(ELM_LIB);
  assert.ok(/define "Numerator"/.test(a.rawCode));
  assert.ok(/context Patient/.test(a.rawCode));
});

test('malicious value-set name is escaped when rendered to HTML', () => {
  const evil = JSON.parse(JSON.stringify(ELM_LIB));
  evil.library.statements.def[2].expression.source[0].expression.codes.name = '<img src=x onerror=alert(1)>';
  const a = ELM.analyzeELM(evil);
  const html = SPEC.specToHTML(SPEC.buildSpec(a, 'engineer'));
  assert.ok(html.indexOf('<img src=x') === -1);
  assert.ok(html.indexOf('&lt;img src=x') !== -1);
});
