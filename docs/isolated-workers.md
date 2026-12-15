# Isolated job workers

M7.4 requires jobs to run in a clean workspace, receive only job-scoped secrets, and prove teardown. The router now applies that lifecycle to every agent job:

1. `prepareWorkerWorkspace` confines the job directory under `runtime/`, removes any stale contents, and recreates it before input is written.
2. `scopedWorkerEnvironment` starts from a scrubbed environment. Provider/path variables required to execute local workers are retained, but secret values are never inherited implicitly. A job may name up to ten uppercase environment keys in `secretKeys`; only those keys are copied into the child environment. Keys must also appear in the server-side `MERIDIAN_JOB_SECRET_ALLOWLIST` comma-separated grant list (empty by default), and a missing key fails closed before quota is charged or the workspace starts. Compose forwards `MERIDIAN_JOB_SECRET_ALLOWLIST` into the Bliss server container while keeping the secret values themselves operator-injected.
3. `teardownWorkerWorkspace` removes the workspace after completion, failure, blockage, or confirmed cancellation. Each attempt appends a JSONL audit record to `runtime/worker-teardown.jsonl` with the job id, status, workspace basename, removal result, and timestamp. Secret values and workspace contents are not written to the audit log.
4. Cancellation kills the child first and defers workspace removal until process exit. If exit is not confirmed within a bounded timeout, teardown is recorded as failed instead of deleting a workspace that may still be live; a later exit still performs teardown. Boot-interrupted jobs are marked interrupted and their workspaces are torn down through the audited teardown path, while the worker-orphan evidence below records whether a detached process can remain alive after that cleanup.

## Scope boundary

This is the clean-room lifecycle and router contract needed by isolated workers. On the current host it is still process-level isolation, not a security boundary equivalent to a container or VM: provider CLIs may need user-profile paths for their own authentication. True container/VM enforcement should run the same contract with the workspace as the only writable mount, no network unless required, and per-job secret injection.

## Verification

`npm test -- tests/worker-isolation.test.mjs` covers clean-workspace creation, path traversal/name rejection, scrubbed/scoped environment construction, teardown audit contents, and server integration. The end-to-end smoke in the PR verifies that a rules-provider job completes and leaves no `runtime/<job-id>` workspace behind while appending the teardown record.

Executable lifecycle evidence runs locally without inference cost or real secrets:

```bash
node tools/verify-worker-isolation.mjs
cat runtime/m7-4-worker-isolation-evidence.json
```

The harness copies the repository source to an isolated temporary root with empty `runtime/`/`vault/` state, symlinks `node_modules`, and spawns the real `server.mjs` there with a minimal environment rather than inheriting operator secrets. It drives the actual job lifecycle over HTTP with the rules provider (real worker child processes, no model inference). It proves: scoped-secret creation fails closed for ungranted, unavailable, and malformed keys before any workspace or quota unit exists; a properly granted key is accepted and the job completes with its workspace removed and a teardown audit record appended; cancelling an active job tears down the workspace after the killed worker exits and records `cancelled`; the dependent job cascades to `blocked` with its own teardown record; and the audit log never carries scoped or ungranted canary secret values. Evidence jobs consume one agent quota unit each inside the isolated runtime, not the operator runtime. Completion vault notes written by evidence jobs are removed after capture; teardown audit records are copied into the evidence artifact before the temporary runtime is deleted.

Interruption-lifecycle evidence covers the server-restart teardown variant:

```bash
node tools/verify-interruption-lifecycle.mjs
cat runtime/m7-4-interruption-lifecycle-evidence.json
```

On boot the server flips every active job (`running`/`queued`/`waiting`) to `interrupted` **and tears down its workspace** through the same audited teardown path used for completion and cancellation, so a server restart cannot leak worker workspaces or their contents. The harness seeds an isolated runtime with a mid-flight running job whose workspace holds canary secret material, a queued dependent, and a completed job, then boots the real server and proves: active jobs flip to interrupted, the completed job is untouched, the orphaned workspace is removed with a teardown audit record (`removed: true`), and the canary never persists into state, the audit trail, or anywhere in the runtime tree. Hits are counts only; canary values never appear in the artifact.

## Worker-orphan survival evidence

Workspace teardown is not the same question as worker-process teardown: on Linux the kernel does not kill child processes when their parent exits, so a mid-flight worker can outlive a crashed or killed server even after its workspace directory is removed. Executable orphan evidence measures that distinction without secrets or model inference:

```bash
node tools/verify-worker-orphan-evidence.mjs
cat runtime/m7-4-worker-orphan-evidence.json
```

The harness runs two probes in an isolated temporary runtime. First, it uses a synthetic `execFile` child with the exact production spawn options, kills the parent mid-life, and proves from a postmortem marker whether the child survives. On Linux the expected evidence is survival: orphaned workers are possible, so production operators must treat process cleanup as a distinct operational concern. Second, it starts the real server, observes a rules-provider job in `running` state, kills the server mid-flight, and records worker-cwd evidence plus workspace-removal behavior. On Linux `/proc` cwd inspection can show a live worker surviving even when recursive removal succeeds, because Linux permits deleting a directory that is still a process cwd. On Windows the cwd lock makes immediate workspace removal a stronger consistency signal.

Production investigation should look for surviving worker commands directly rather than querying children of the already-dead server PID, because orphaned processes are reparented. For example:

```bash
ps -eo pid,ppid,cmd | grep -E 'analyst\.mjs|jcode|devin' | grep -v grep
```

The mitigation is operational containment: run the same lifecycle contract in a container/VM or PID namespace where the worker process tree is destroyed with the job sandbox, then keep boot-time workspace teardown as cleanup rather than relying on it to terminate processes.
