# From CQL Translator to a C++ Implementation — Architecture Note

**Status:** Thinking document / discussion draft
**Date:** 2026-07-12
**Audience:** Engineering + quality-measure stakeholders
**Context:** We have a working CQL Clarity tool that ingests CQL *or* compiled ELM
and produces plain-English explanations, audience-tuned spec documents, and a
line-level provenance/coverage view. This note sketches how that work could grow
into the beginnings of a **CQL → C++ path** for our performance platform —
*without* committing to building a full CQL engine.

---

## TL;DR

- **Don't build a CQL engine, and don't generate C++ from CQL text.** Generate
  from **ELM** — the compiled, type-resolved AST that the mature reference
  translator already produces.
- The end state is a **transpiler**: ELM → C++ that calls into a small **C++ CQL
  runtime library** and **data/terminology adapters** we own.
- Our existing tool already walks ELM and computes dependency order; a code
  generator is *the same traversal with a C++ backend*. Its plain-English +
  provenance output doubles as the human-readable spec for each generated
  function.
- The real work — and the real value — is the **runtime library** (CQL
  semantics) and **differential testing** against the reference engine, not the
  code generation itself.

---

## The core decision: generate from ELM, not CQL

CQL is designed to be compiled to **ELM** (Expression Logical Model), a
normalized JSON AST in which references are resolved, types are known, and syntax
is gone. The reference `cql-to-elm` translator (Java, well-maintained) does this
today.

Implication: the hard, error-prone work of parsing and type-checking CQL is a
**solved, offline, build-time step** we should not reimplement. Our platform only
needs to consume ELM. That is exactly what the CQL Clarity tool already does.

```
   CQL ──(cql-to-elm, offline build step)──▶  ELM JSON
                                                  │
                        ┌─────────────────────────┼───────────────────────────┐
                        ▼                                                       ▼
             (our code generator)                                    (CQL Clarity tool)
                        │                                                       │
                        ▼                                                       ▼
        C++ that calls the CQL runtime                       plain-English + provenance
                        │                                    = the spec of what that C++ must do
                        ▼
             our performance platform
```

---

## Target architecture: three separable layers

Keeping these three concerns apart is what makes the effort tractable and
testable.

### 1. Code generator (ELM → C++)
Mechanical tree-walk. Each ELM `define` becomes a C++ function; the dependency
graph (which our tool already extracts and topologically orders) determines
evaluation order and where to memoize. This layer is the *smallest* of the three.

### 2. C++ CQL runtime library (the semantics)
Generated code should **not** emit raw C++ operators. It should call a runtime
that faithfully implements CQL semantics:
- **Three-valued logic** (`true` / `false` / **null**) and null propagation
- **Intervals** with open/closed boundaries; **date/time** with precision and
  timezone
- **Quantities / UCUM units**
- **Lists vs. singletons**, and aggregates (`exists`, `Count`, `First`, `Last`)

This library is the heart of the project and the main source of correctness risk.

### 3. Data + terminology adapters (the platform boundary)
- **Retrieves** (`[Condition: "Fragility Fracture"]`) resolve through a
  `DataProvider` interface that returns a patient's resources.
- **Value-set membership** resolves through a terminology service (expansion).

Generated logic calls these interfaces; the platform team implements them once.
This is the clean seam between portable measure logic and our infrastructure.

### Illustrative (not production) — generated C++ for one define
```cpp
// define "Initial Population"
cql::Boolean InitialPopulation(const PatientContext& ctx) {
    return cql::And(
        cql::In(cql::AgeInYearsAt(ctx.patient, cql::start(ctx.measurementPeriod)),
                cql::Interval<int>(67, 85, /*lowClosed*/true, /*highClosed*/true)),
        cql::Equal(ctx.patient.gender, cql::Code("female")));   // yields true / false / null
}
```

---

## What the existing tool already contributes

The CQL Clarity work is a running start, not a throwaway:

- **A proven ELM tree-walk.** The adapter that reads ELM into a structured model
  is the same traversal a code generator needs.
- **Dependency graph + evaluation order.** Already computed; directly reusable
  for ordering and memoizing generated functions.
- **Provenance + plain-English.** Becomes the human-readable acceptance spec that
  sits beside each generated function — "this is what this code is supposed to
  do," line-by-line.
- **An operator inventory capability (small extension).** The walker can be
  pointed at our real measure library to enumerate exactly which ELM operators we
  use — which *scopes the runtime library precisely* (see roadmap).

---

## Problems to respect up front

These are where transpilation projects get into trouble; budget for them:

1. **Three-valued logic / null propagation** — pervasive and subtle; must live in
   the runtime.
2. **Temporal & interval semantics** — day vs. dateTime precision, boundary
   inclusivity, timezones. The #1 source of "the numbers don't match."
3. **Quantities and UCUM units.**
4. **Query semantics** — multi-source queries, `with` / `without` / `such that`,
   `sort`, `let`, aggregates.
5. **Operator breadth** — ELM's operator set is large. Implement the subset our
   measures actually use, not the whole specification.

---

## How we prove it's faithful

**Differential testing.** Run the reference CQL engine and our generated C++ over
the same sample FHIR bundles and diff the population results (Initial Population,
Denominator, Numerator, Exclusions). Any divergence is a runtime bug or a
codegen gap. This is the objective, ongoing correctness gate — and it aligns with
the "prove every line" principle already in the tool.

---

## Suggested phased roadmap

| Phase | Goal | Output |
|------|------|--------|
| 0 | **Scope** | Point the ELM walker at our real measures → an operator-coverage report (which ELM node types, how often). Defines the runtime's build order. |
| 1 | **Runtime skeleton** | `cql_runtime` C++ library covering the top operators from Phase 0: three-valued logic, comparisons, basic intervals, `exists`. Unit-tested in isolation. |
| 2 | **Adapters** | `DataProvider` + terminology interfaces against our platform (retrieves, value-set membership). |
| 3 | **Codegen PoC** | Generate one full measure (e.g. OMW) end-to-end; pass differential tests vs. the reference engine on sample bundles. |
| 4 | **Broaden** | Expand operator coverage and measures, guided by Phase 0 frequencies and failing diffs. |

Each phase is independently valuable and independently verifiable.

---

## Recommended first step

**Phase 0 — the operator-coverage report.** It is cheap (extends the existing ELM
walker), and it converts an open-ended "build a transpiler" question into a
concrete, bounded work list: *the exact set of ELM operators our measures require,
ranked by frequency.* Nothing else should be scoped until that list exists.

---

### Appendix — glossary

- **CQL** — Clinical Quality Language; the human-authored measure logic.
- **ELM** — Expression Logical Model; the compiled, type-resolved JSON AST of CQL.
- **cql-to-elm** — the reference (Java) translator that produces ELM from CQL.
- **Transpiler** — source-to-source compiler; here, ELM → C++.
- **DataProvider / terminology service** — platform interfaces the generated code
  calls to read patient data and test value-set membership.
