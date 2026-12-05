# Port rules

Behavior the user has corrected. Every unit keeps these. Add a rule as soon as a correction is
made.

1. Keep the error envelope `{code, message, fieldErrors}` and the existing Indonesian messages.
   Do not invent a new code when an existing one fits.
2. Money is `i64` rupiah everywhere. No floats.
3. Timestamps are stored and compared in UTC. Local dates use the user's IANA timezone.
4. User-facing errors must not leak SQL, stack traces or internal paths.
5. Do not change `docs/openapi.json` or the generated web client during the port.
6. Do not modify `api/` (the Java reference) except to read it.
7. A missing session is anonymous, never a 500. An undecodable session row is anonymous.
8. `Retry-After` is present on every `RATE_LIMITED` response.
9. Validation failures use `VALIDATION_ERROR` with `fieldErrors`.
10. Never weaken a test or the recorded contract to make a check pass.
