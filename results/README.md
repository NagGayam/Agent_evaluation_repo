# Local evaluation results

Each completed DeepEval or RAGAS experiment writes a timestamped HTML report
and matching JSON file under `results/deepeval/` or `results/ragas/`.
Open the HTML in a browser to review scores and expand execution evidence.
Both runners accept `--output-dir` for a different destination.

```powershell
python -m evaluations.deepeval.run_experiment --limit 1
python -m evaluations.ragas_eval.run_experiment --limit 1
```

The same agent execution and metric judgments feed Langfuse and both local files.
Saving does not make extra model requests. Each runner still loads its dataset
from Langfuse, so local output storage does not make evaluation offline.

Each JSON file includes UTC timestamps, Git revision/dirty state, package versions,
models, thresholds, selected dataset versions/content hash, experiment link,
questions, expected outcomes, actual outputs/tool evidence, scores, reasons,
per-item decisions, and summary counts. Pass rates use every scheduled item as
the denominator; missing results count as ERROR and have null scores/pass flags.

Files are created only after the experiment returns. Item failures are included;
an interrupted process or failure before the experiment returns does not produce
a report. Unique run names and exclusive creation preserve earlier baselines.

Promptfoo saves HTML reports under `results/promptfoo/functional/` and
`results/promptfoo/redteam/`. Generated reports in these default locations
are ignored by Git. Review answers, tool evidence and trace IDs before sharing.
