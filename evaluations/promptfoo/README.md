# Promptfoo agent metrics

The six cases in `../datasets/promptfoo_tool_selection.yaml` pair a question
with an expected MCP tool and its required arguments. Only the question goes to the agent.

Run from the repository root with the project virtual environment configured
in `promptfooconfig.yaml`. Set OPENAI_API_KEY in .env. Each case uses the agent
and two GPT-4.1 mini grading requests. The graders receive trajectory summaries
or tool evidence and the answer. Live runs incur model charges.

```powershell
$env:LANGFUSE_TIMEOUT = '30'
npx.cmd promptfoo@0.125.1 eval --env-file .env -c evaluations/promptfoo/promptfooconfig.yaml --no-cache
```

Each completed functional run saves a standalone HTML report under `results/promptfoo/functional/`.
Older reports remain in `results/promptfoo/`. The [red teaming suite](redteam/README.md)
has its own configuration and reserved results folder.
The filename includes a UTC timestamp and a unique suffix. Open it in a browser
and expand any case to see its answer, scores and grading reasons. Reports are
ignored by Git. Review their contents before sharing.

Promptfoo fetches Langfuse observations using the trace ID passed to the agent.
Set LANGFUSE_BASE_URL, LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY in the root
.env for the same Langfuse project. The endpoint must support v2 observations.
The built-in `trajectory:tool-used` assertion checks whether the expected tool
appears. Extra calls are allowed.

ToolArgumentMatch uses `trajectory:tool-args-match`. The expected_args.cjs
helper passes typed values to Promptfoo, which checks that at least one call
to the expected tool matches all listed arguments. Extra fields such as top_k
are allowed. Search cases request exact phrases because string matching is literal.

| Additional metric | What passes |
| --- | --- |
| ToolExecution | Every call has a matching successful result by ID and name, with no reported errors. Uses provider metadata. |
| ToolSequence | The trace contains exactly the listed calls in order, with no extras. |
| AgentGoal | The trajectory and response satisfy the case goal according to the model grader. |
| FinalAnswer | The answer meets the case rubric using actual tool results as evidence. |

For the two-step conversion, ToolArgumentMatch checks the initial lookup.
The goal grader evaluates reuse of the returned rate. ToolSequence checks order.
The five-second query delay reduces the risk of incomplete Langfuse traces.
If a trace appears empty, compare it with provider metadata before diagnosing agent behavior.

Run `node evaluations/promptfoo/metrics.test.cjs` for offline helper checks.
The previous manual assertions and adversarial fixtures are inactive.
