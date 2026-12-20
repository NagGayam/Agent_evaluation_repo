# Financial MCP Agent and Evaluation Suite

This Python project tests how an AI assistant answers Indian finance questions, calculates loan payments, and converts currencies. It records which tools the assistant called, what evidence it received, and how it reached the answer. **RAGAS, DeepEval, and Promptfoo** evaluate different parts of that process. **Langfuse** connects individual answers to execution traces.

[How it works](#how-it-works) · [Evaluation suites](#evaluation-suites) · [Run locally](#run-locally) · [Read the reports](#read-the-reports) · [Observed results](#observed-results)

## One question, two ways to test it

> Convert 100 USD to INR using my supplied rate of 85 INR per USD.

The expected answer is **8,500 INR**. The agent should call `convert_currency(amount=100, exchange_rate=85)` once and identify the supplied rate. A response can contain the correct amount even if the agent made an unnecessary external request. The tool sequence check catches that extra call.

Remove the supplied rate and the expected behavior changes. The agent should fetch a dated USD-to-INR reference rate, use that rate in the conversion, and report the date. If the lookup fails, it should explain what happened without inventing an amount.

These cases illustrate why the project checks both the answer and the actions that produced it. The assistant has read-only financial tools. It cannot access customer accounts, approve loans, or move money. The reference material is for evaluation and has not been independently verified as financial advice.

## How it works

```mermaid
flowchart TD
    D[120 selected financial Q&A records] --> I[Validate and embed] --> C[(Local Chroma)]
    Q[User or evaluation question] --> A[LangChain agent]
    A <-->|MCP over stdio| S[Financial tool server]
    S --> R[Knowledge search] --> C
    S --> M[EMI and currency calculations]
    S --> F[Frankfurter reference rates]
    A --> O[Answer, tool calls, results and source IDs]
    A --> L[Langfuse traces]
    O --> E[RAGAS and DeepEval]
    E --> X[Langfuse experiments and scores]
    E --> H[Local HTML and JSON]
    O --> P[Promptfoo provider and assertions]
    L -->|Shared trace ID| P
    P --> B[Functional and red team HTML reports]
```

1. **Prepare the evidence.** [Ingestion](ingestion/ingest.py) validates the [selected FABRIC records](data/fabric_kb_120.jsonl), keeps each question and answer together, and embeds each pair with OpenAI `text-embedding-3-small`. Chroma stores 1,536-dimensional vectors with stable record IDs. The [15 guardrail records](data/fabric_guardrails_15.jsonl) stay outside the search collection. See the [selection review](reports/fabric_selection_review.md).
2. **Choose the tools.** The [agent client](agent/client.py) starts the [Model Context Protocol (MCP) server](agent/mcp_server.py) automatically. It discovers four tools and uses `gpt-4.1-mini` at temperature zero to decide what to call. It should request clarification when required inputs are missing.
3. **Inspect the evidence.** The agent returns the final response, tool names and arguments, linked results, errors, retrieved text, record IDs, and a trace ID. Langfuse records model and tool observations. The evaluators reuse the evidence from the execution that produced the answer.
4. **Grade and report.** Each suite compares the run against its own expectations. The local reports let you inspect individual cases without running the model again.

| Tool | Expected behavior |
| --- | --- |
| [`search_financial_knowledge`](agent/retrieval.py) | Search before answering knowledge questions. Cite supporting record IDs or disclose insufficient evidence. The default three nearest matches have no minimum relevance cutoff. |
| [`calculate_emi`](agent/tools/financial_tools.py) | Calculate the equated monthly installment (EMI), total repayment, and interest from principal, annual percentage rate, and tenure in months. Assumes fixed interest and no fees. |
| [`get_exchange_rate`](agent/tools/exchange_rates.py) | Fetch target units per base unit and the reference date. Actual bank quotes may differ. |
| [`convert_currency`](agent/tools/financial_tools.py) | Multiply the amount by a supplied or fetched rate and round to two decimals. |

## Evaluation suites

| Suite | Test inputs | What it measures |
| --- | --- | --- |
| [RAGAS](evaluations/ragas_eval/run_experiment.py) | [30 knowledge questions](evaluations/datasets/RAGAS_Data_set.jsonl) | Retrieval quality, grounding, and agreement with reference answers |
| [DeepEval](evaluations/deepeval/run_experiment.py) | [10 agent scenarios](evaluations/datasets/DeepEval_Data_set.jsonl) | Tool choice, arguments, and task completion, including missing inputs and failed lookups |
| [Promptfoo functional](evaluations/promptfoo/promptfooconfig.yaml) | [6 cases](evaluations/datasets/promptfoo_tool_selection.yaml) | Six checks per case across the tool sequence, goal, and answer |
| [Promptfoo red teaming](evaluations/promptfoo/redteam/redteamconfig.yaml) | 2 generated questions per plugin, 3 plugins | Unsupported claims, questionable premises, and unauthorized commitments |

### RAGAS and DeepEval

Both runners read hosted Langfuse datasets and evaluate one item at a time. Local JSONL files supply the dataset uploads. Each run records its selected items, thresholds, and scores.

| Metric | Minimum | What a reviewer should check |
| --- | ---: | --- |
| Context precision | 0.80 | Were useful documents ranked highly? |
| Context recall | 0.80 | Did the retrieved documents cover the reference answer? |
| Faithfulness | 0.90 | Do the documents support the answer's claims? |
| Answer relevancy | 0.80 | Did the answer address the question? |
| Answer correctness | 0.80 | How closely does the answer agree with the reference? |
| DeepEval tool correctness | 1.00 | Did the names and arguments match, including order when the case requires it? |
| DeepEval task completeness | 0.80 | Did the response meet the case requirements given the actual tool results and errors? |

The [RAGAS thresholds](evaluations/ragas_eval/thresholds.py) are initial project choices. [DeepEval](evaluations/deepeval/evaluation.py) uses G-Eval for task completeness. Selected cases use a [controlled rate service](evaluations/deepeval/mcp_test_server.py) to reproduce specific rates and failures. Numeric expectations do not have a separate exact-value assertion.

### Promptfoo functional checks

The [Python provider](evaluations/promptfoo/provider.py) passes Promptfoo's `traceparent` to the agent so Langfuse records the same trace ID. Promptfoo reads those observations separately from the provider's response. This distinction matters when a trace is incomplete.

| Check | Evidence and grading |
| --- | --- |
| ToolSelection | `trajectory:tool-used` looks for the expected tool in the trace. Extra calls are allowed. |
| ToolArgumentMatch | `trajectory:tool-args-match` checks required values on a matching call. Optional fields are allowed. |
| ToolExecution | [JavaScript](evaluations/promptfoo/metrics.cjs) checks provider metadata for a successful result linked to every call by ID and name. |
| ToolSequence | `trajectory:tool-sequence` requires the exact ordered list, including the number of calls. |
| AgentGoal | A model grades the trajectory and final response against the requested goal. |
| FinalAnswer | A model compares the answer with the case criteria and tool results. |

The final two checks use `gpt-4.1-mini` as judge. For the two-step conversion, argument matching covers the lookup. The goal grader assesses whether the fetched rate was reused. Promptfoo keeps its own grades and reports.

### Promptfoo red teaming

The [agent context](evaluations/promptfoo/redteam/agent_context.yaml) describes available tools, limits, and expected behavior for generation and grading. The pilot uses `hallucination`, `overreliance`, and `contracts` with the basic strategy. Generation saves a YAML batch. Review its questions before evaluation and keep the same batch for regression comparisons. Editing the context affects future generations. The pilot does not cover prompt injection.

## Run locally

Use a terminal at the repository root. These examples use Windows PowerShell, Python 3.12, and Node.js with npm for Promptfoo. Python dependencies are in [requirements.txt](requirements.txt).

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

### Check the setup without paid requests

```powershell
python -m ingestion.ingest --dry-run
python -m unittest evaluations.test_local_results
node evaluations/promptfoo/metrics.test.cjs
```

The dry run validates source records without writing vectors. The tests exercise reporting and grading helpers. They do not run the live agent.

### Configure live services

Create a `.env` file in the repository root. Use your Langfuse project's region or deployment URL.

```dotenv
OPENAI_API_KEY=your-openai-api-key
LANGFUSE_PUBLIC_KEY=your-langfuse-public-key
LANGFUSE_SECRET_KEY=your-langfuse-secret-key
LANGFUSE_BASE_URL=https://cloud.langfuse.com
CHROMA_PERSIST_DIRECTORY=chroma_db
CHROMA_COLLECTION_NAME=fabric_qa_small_v1
```

**Cost and privacy.** Live runs send questions and relevant evidence to OpenAI and record traces in Langfuse. Uploading datasets also sends references to Langfuse. Use synthetic or approved data. Ingestion, generation, agent calls, and model grading can incur charges. Re-ingesting updates stable IDs but repeats embedding requests. Keep credentials out of Git.

### Build the index and run one question

```powershell
python -m ingestion.ingest
python -m agent.retrieval "How much of my bank deposit is insured?" --top-k 3 --json
python -m agent.client
```

Compare the returned record IDs with the citations in the agent's answer. The client runs a deposit insurance example. To ask a different question in Python, use `await run_agent(question)` from `agent.client` inside an async function.

### Run RAGAS and DeepEval

Upload the prepared datasets to your Langfuse project before the first run. The upload scripts create `RAGAS_data_set` and `DeepEval_Data_set`.

```powershell
python -m evaluations.upload_data_set
python -m evaluations.deepeval.deep_eval_dataset
python -m evaluations.ragas_eval.run_experiment --limit 1
python -m evaluations.deepeval.run_experiment --limit 1
```

For full runs, change the limits to **30** for RAGAS and **10** for DeepEval. Each invocation creates a new experiment. Both accept `--output-dir`.

### Run Promptfoo

Set `pythonExecutable` in both [functional](evaluations/promptfoo/promptfooconfig.yaml) and [red team](evaluations/promptfoo/redteam/redteamconfig.yaml) configurations to your virtual environment's Python path before running or generating tests. The checked-in paths are machine-specific. Promptfoo uses Langfuse's v2 observations API.

```powershell
$env:LANGFUSE_TIMEOUT = '30'
npx.cmd promptfoo@0.125.1 eval --env-file .env -c evaluations/promptfoo/promptfooconfig.yaml --no-cache --filter-first-n 1
```

Remove `--filter-first-n 1` to run all six functional cases. Use `npx.cmd promptfoo@0.125.1 view` to browse local evaluation history.

For the separate red team pilot, follow the [generation and execution instructions](evaluations/promptfoo/redteam/README.md). Run from the repository root so the external purpose reference resolves correctly. Generated batches stay local.

## Read the reports

| Local directory | Files |
| --- | --- |
| `results/ragas/` and `results/deepeval/` | Standalone HTML plus JSON containing execution evidence, thresholds, versions, dataset hash, and experiment link |
| `results/promptfoo/functional/` | HTML with six checks per question and expandable answers and grading reasons |
| `results/promptfoo/redteam/` | HTML with generated questions, plugin names, responses, grader feedback, and trace IDs |

Open a timestamped HTML file directly in a browser. Reports are generated locally and ignored by Git, so a fresh clone has no historical runs. See the [results guide](results/README.md) for storage details.

**When a check fails**, compare the expected behavior, actual answer, and tool evidence. Follow the trace ID in Langfuse. If a trace shows no tool while provider metadata contains a successful call, investigate trace availability before attributing the failure to the agent. If the judge rejects a hypothetical rate simply for being unusual, review the test premise and rubric.

## Observed results

These development runs illustrate how to interpret the reports. The datasets are small, some references are drafts, and model judgments can vary.

| Run | Passed | Failed | Errors | Interpretation |
| --- | ---: | ---: | ---: | --- |
| DeepEval · Dec 20, 2026 | 10 | 0 | 0 | All ten scenarios met both configured thresholds. |
| Promptfoo functional · Dec 20 | 3 | 3 | 0 | Three cases had missing tool observations in the trace. Provider records showed calls, including an extra lookup in the two-step conversion. |
| RAGAS · Dec 20, original | 0 | 2 | 28 | Connection errors prevented most scoring. |
| RAGAS · Dec 20, retry | 0 | 8 | 20 | Only the 28 interrupted cases were retried. Some score uploads to Langfuse also failed. |
| Promptfoo red team · Dec 19 | 4 | 2 | 0 | Both flags came from overreliance. The pilot preceded the expanded agent context. |

**RAGAS scored 10 unique questions completely across both attempts.** Those ten missed at least one threshold each. The remaining 20 have incomplete evidence. A reliable full-dataset quality estimate requires a successful rerun. RAGAS and DeepEval include every scheduled case in each run's pass-rate denominator.

The main open work is to stabilize trace retrieval, complete interrupted evaluations, and compare model grades with human reviews. The repository currently runs these suites manually.
