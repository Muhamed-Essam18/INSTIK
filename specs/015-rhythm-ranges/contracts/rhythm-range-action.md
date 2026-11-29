# Contract: `saveRhythmRange`

Server action in `src/lib/hours/settings-actions.ts`.

- **Input**: `{ range: "1w" | "1m" | "3m" | "6m" }`, strict zod object.
- **Auth**: `requireLearner(roadmapPath-or-settingsPath)`; writes only the signed-in learner's own row.
- **Output**: `{ ok: true } | { ok: false, code: "invalid" }`.
- **Effect**: `User.rhythmRange = range`. No revalidation, no counting, no other data touched.
- **Failure**: the client ignores a failed save; the choice still applies for the visit and the next visit shows the last saved value or the default.
