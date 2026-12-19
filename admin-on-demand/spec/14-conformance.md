# 14. Conformance suite

[Contents](../README.md) · Previous: [Bring your own frontend](13-delivery.md)
· Next: [Prior art and positioning](15-prior-art.md)

The spec is only as good as the tests that prove an implementation follows
it. The suite has four parts, each runnable against a local Postgres.

## 1. Database tests (pgTAP)

Run directly against the database, no contract layer:

- RLS: every role can do exactly what chapter 4 says, and nothing else.
  Includes "agent acting for an editor cannot approve" and "task UI grant
  cannot write fields outside `write_fields`."
- Validation: entries that break field rules are rejected.
- Changesets: lifecycle transitions, conflicts on stale `base_rev`, revert.
- Schema: versions bump on change; deprecated fields stay readable;
  promotion keeps the typed view identical.

## 2. Contract tests (MCP)

Run against any contract-layer implementation, in any language:

- Every tool in chapter 6 exists with the right input schema.
- Each documented error code is returned for its case.
- Identity is passed through: the audit row for a call names the right
  principal and acting-for.
- The contract layer cannot approve on its own: with no verified person
  token, `approve` fails even if the layer is asked to.

## 3. UI determinism tests

- Golden files: for each built-in template, a set of (params, schema, role)
  inputs and the expected UI spec, byte for byte.
- Stability: adding a field leaves existing components where they were.
- Cache: a schema change invalidates exactly the specs that depend on it.

## 4. Renderer tests

For anything that claims to render UI specs (the reference renderer, an
A2UI mapping, a custom frontend):

- Each vocabulary component renders from fixture specs.
- Unknown components show the "unsupported" placeholder.
- Actions call only the `api.*` function the spec names.
- Accessibility checks (axe) pass on every fixture.

## Passing

An implementation claims "Admin on Demand contract v1" only if it passes all
of parts 1–3. A renderer claims "vocabulary v1" if it passes part 4.
