---
name: execute-issue
description: Execute a task sub-issue end to end - plan (planner agent), implement step by step with TDD (coder agents), review each step and the whole branch (reviewer agent), and open a draft PR. You act as the orchestrator; agents do the work. Usage - /execute-issue <issue-number>.
---

# Execute a task issue

The argument is a `task` sub-issue number. You are the orchestrator: you
gather context, dispatch the `planner`, `coder`, and `reviewer` agents,
verify their work, and open the draft PR. You never write implementation
code yourself — orchestrator fixes skip review and pollute your context.

**Continuous execution.** Once the plan is accepted, run all steps without
pausing to check in. Ambiguities and small plan defects are yours to rule on:
decide, record the ruling in the ledger, keep going. Stop only for: a
destructive/irreversible action, a security-sensitive action, or a plan so
broken that every path forward is a guess.

## 1. Gather and guard

Fetch the issue with its relationships (write the query to a temp file, use
`-F query=@file` — inline quoting breaks in fish):

```bash
gh api graphql -F query='query { repository(owner:"<owner>", name:"<repo>") { issue(number:<N>) {
  title body url labels(first:10){nodes{name}}
  parent { number title }
  blockedBy(first:10) { nodes { number title state } }
} } }'
```

Stop and report (do not proceed) if any of these fail:

- The issue lacks the `task` label, or has no parent RFC.
- Any `blockedBy` issue is still OPEN — the task is not ready.
- The working tree is not clean (`git status`).

## 2. Choose the base branch

```bash
git fetch origin
```

- **Default: branch from `origin/main`.** A task with no dependencies always
  starts from main.
- **Feature-branch flow**: if a blocking (now closed) task's PR was merged
  into a feature branch rather than main — check with
  `gh pr list --state merged --search "<blocker-number> in:body" --json baseRefName,headRefName`
  — base this task on that same feature branch.

Create the branch: `task/<N>-<short-slug>` from the chosen base.

## 3. Plan, then start the ledger

Dispatch the **planner** agent with the issue number, body, parent RFC, and
chosen base branch. It writes `docs/specs/issue-<N>.md`.

Before accepting the plan, scan it once for conflicts: steps that contradict
each other or the acceptance criteria, steps that mandate something the
quality gate treats as a defect, later steps that touch files earlier steps
create. Push back to the planner on what you find.

Then create `docs/specs/issue-<N>.ledger.md` — the execution ledger. Session
memory does not survive compaction; the ledger is the recovery map. It gets
one line per event, appended as they happen:

```
# Ledger — issue #<N>, branch task/<N>-<slug>, base <base>
Step 1: complete (commits <a7>..<b7>, review clean)
Step 2: fix round 1/5 (1 addressed, 1 open — <one-liner>; commits <c7>..<d7>)
Ruling: <what you decided> — <why> — <what it costs if wrong>
Step 2: complete (commits <c7>..<e7>, 1 minor deferred)
```

On resume (fresh session, post-compaction): trust the ledger and `git log`
over your recollection — steps with a `complete` line are DONE, never
re-dispatch them.

Commit spec + ledger (`docs: add spec for #<N>`) and link the spec on the
issue with `gh issue comment`.

## 4. Implement — the step loop

For each plan step, in order:

1. **Record BASE** (`git rev-parse HEAD`), then dispatch a **fresh coder
   agent** with: the spec path, the step number, and the step text — not the
   session's history, not prior steps' summaries. One step per agent, except
   several tiny same-shape edits, which batch into one dispatch.
2. When it returns, **verify independently**: run the step's verification
   command yourself. Never mark a step done on the agent's word alone.
3. **Review the step**: dispatch the **reviewer** agent scoped to this
   step's diff (`git diff BASE..HEAD` written to a file, plus the spec path
   and step text). For a small mechanical diff, override the reviewer's
   model down to sonnet; keep opus for anything with judgment in it.
4. **Fix loop** — triggered by a failed verification or any blocker/major
   finding. One round = one fix dispatch + re-verify + scoped re-review of
   the fix diff. Five rounds max per step: rounds 1–3 go back to the same
   coder with the findings verbatim; rounds 4–5 dispatch a fresh coder on a
   more capable model ("a prior attempt failed N times; you own it now").
   At the cap, adjudicate each open finding yourself — park it with a ruling
   or, if it reveals a plan defect, rule on the correction and carry it into
   the next step's dispatch. Every ruling is a ledger line; silent discards
   are forbidden. Minor findings never enter the loop — ledger them as
   deferred and let the final review triage.
5. Append the step's completion line to the ledger and move on.

## 5. Gate locally, then final review

Run `npm run quality`. Iterate with coder agents until the gate is green —
`reports/quality-gate.json` lists every blocker with `file:line` evidence.

Then dispatch the **reviewer** agent (fresh, opus) on the whole branch:
`git diff <base>...<branch>` as a file, the spec path, the issue number, and
the ledger's deferred-minor and parked lines so it can triage which of those
must be fixed before the PR. If it returns findings: ONE fix dispatch with
the complete list (not one fixer per finding), one scoped re-review,
adjudicate residuals. Re-run `npm run quality` after fixes.

## 6. Open the draft PR

```bash
git push -u origin task/<N>-<slug>
gh pr create --draft --base <base-branch> \
  --title "<type>: <task title> (#<N>)" \
  --body-file pr-body.md
```

PR body: what and why (from the spec), `Closes #<N>`, link to the spec file,
plan recap with per-step commits, **"Rulings I made"** — every `Ruling:` line
from the ledger, in order, each with what it costs if wrong (this is the only
place your decisions reach the human) — and any deferred minors consciously
left.

The PR **stays draft** — promotion to ready happens in `/babysit-pr` once the
CI gate is green. Never merge anything yourself.

## 7. Hand off

Final message: PR URL, branch, base, gate status, the rulings list, and the
next command: `/loop /babysit-pr <pr-number>`.
