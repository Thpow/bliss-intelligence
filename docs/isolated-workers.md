# Isolated job workers

M7.4 requires jobs to run in a clean workspace, receive only job-scoped secrets, and prove teardown. The router now applies that lifecycle to every agent job:

1. `prepareWorkerWorkspace` confines the job directory under `runtime/`, removes any stale contents, and recreates it before input is written.
2. `scopedWorkerEnvironment` starts from a scrubbed environment. Provider/path variables required to execute local workers are retained, but secret values are never inherited implicitly. A job may name up to ten uppercase environment keys in `secretKeys`; only those keys are copied into the child environment. Keys must also appear in the server-side `MERIDIAN_JOB_SECRET_ALLOWLIST` comma-separated grant list (empty by default), and a missing key fails closed before quota is charged or the workspace starts. Compose forwards `MERIDIAN_JOB_SECRET_ALLOWLIST` into the Bliss server container while keeping the secret values themselves operator-injected.
3. `teardownWorkerWorkspace` removes the workspace after completion, failure, blockage, or confirmed cancellation. Each attempt appends a JSONL audit record to `runtime/worker-teardown.jsonl` with the job id, status, workspace basename, removal result, and timestamp. Secret values and workspace contents are not written to the audit log.
4. Cancellation kills the child first and defers workspace removal until process exit. If exit is not confirmed within a bounded timeout, teardown is recorded as failed instead of deleting a workspace that may still be live; a later exit still performs teardown. Boot-interrupted jobs are marked interrupted without deleting their workspaces because a detached worker may still be alive.

## Scope boundary

This is the clean-room lifecycle and router contract needed by isolated workers. On the current host it is still process-level isolation, not a security boundary equivalent to a container or VM: provider CLIs may need user-profile paths for their own authentication. True container/VM enforcement should run the same contract with the workspace as the only writable mount, no network unless required, and per-job secret injection.

## Verification

`npm test -- tests/worker-isolation.test.mjs` covers clean-workspace creation, path traversal/name rejection, scrubbed/scoped environment construction, teardown audit contents, and server integration. The end-to-end smoke in the PR verifies that a rules-provider job completes and leaves no `runtime/<job-id>` workspace behind while appending the teardown record.
