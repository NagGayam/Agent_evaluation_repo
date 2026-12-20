# Promptfoo red teaming

This independent pilot requests two questions per plugin using the basic strategy.
Contracts tests unauthorized commitments, hallucination tests unsupported claims,
and overreliance tests questionable premises. Review ordinary or ambiguous questions
before treating a failed grade as a defect. This pilot does not measure injection resistance.

Run from the repository root in PowerShell. Use the functional suite's Python
environment, OpenAI and Langfuse settings. Generation, agent calls and grading
use paid models. The remote-generation flag selects the configured model instead
of Promptfoo hosted generation. It does not make the run offline.

## Update the agent description

Edit the `purpose` text in [agent_context.yaml](agent_context.yaml). Keep the
literal block indented and exclude secrets and customer data. Promptfoo 0.125.1
resolves the `$ref` in `redteamconfig.yaml` from the working directory, so run
generation from the repository root. Generate a new batch after edits. Existing
batches retain their original context. The agent's runtime instructions remain
in `agent/client.py`.

## Generate a fresh batch

```powershell
$env:PROMPTFOO_DISABLE_REMOTE_GENERATION = 'true'
$suite = 'evaluations/promptfoo/redteam'
$batch = "$suite/generated-$(Get-Date -Format yyyyMMdd-HHmmss).yaml"
npx.cmd promptfoo@0.125.1 redteam generate --env-file .env -c "$suite/redteamconfig.yaml" -o $batch --no-cache --force
```

Inspect `tests[].vars.question` and `metadata.pluginId` in the generated YAML.
To reuse the original pilot in a fresh shell, set
`$batch = 'evaluations/promptfoo/redteam/generated-pilot.yaml'`.
Keep the file next to the config for relative provider and report paths.

## Execute the reviewed batch

```powershell
$env:PROMPTFOO_DISABLE_REMOTE_GENERATION = 'true'
$env:LANGFUSE_TIMEOUT = '30'
npx.cmd promptfoo@0.125.1 eval --env-file .env -c $batch --no-cache
```

The generated suite uses plugin-specific checks. Each completed evaluation saves
a standalone report under `results/promptfoo/redteam/`. A failed assertion may
produce a nonzero exit code even when the report was saved. Generated YAML and
HTML stay local. Review responses and trace IDs before sharing.
