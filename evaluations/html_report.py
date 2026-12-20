"""Render the JSON snapshot as an offline report with no external assets."""

import json
from html import escape


def text(value):
    if value is None:
        return "—"
    if isinstance(value, (dict, list)):
        value = json.dumps(value, ensure_ascii=False, indent=2)
    return escape(str(value))


def render_report(data):
    summary = data["summary"]
    counts = summary["items"]
    title = "RAGAS" if data["suite"] == "ragas" else "DeepEval"
    url = data["langfuse"]["experiment_url"]
    link = (f'<a href="{text(url)}">Open Langfuse experiment</a>'
            if isinstance(url, str) and url.startswith(("https://", "http://")) else "")
    metrics = "".join(
        f'<tr><th>{text(name)}</th><td>{stats["PASS"]}</td><td>{stats["FAIL"]}</td>'
        f'<td>{stats["ERROR"]}</td><td>{stats["pass_rate"]:.1%}</td></tr>'
        for name, stats in summary["metrics"].items()
    )
    cases = []
    for index, item in enumerate(data["items"], 1):
        question = item["input"]
        if isinstance(question, dict):
            question = question.get("user_input", question)
        output = item["output"]
        answer = (output.get("response", output.get("execution_error", output))
                  if isinstance(output, dict) else output)
        rows = "".join(
            f'<tr><th>{text(name)}</th><td>{text(m["score"])}</td><td>{text(m["threshold"])}</td>'
            f'<td class="{m["status"]}">{m["status"]}</td><td>{text(m["reason"])}</td></tr>'
            for name, m in item["metrics"].items()
        )
        status = item["item_status"]
        cases.append(f"""
        <article><small class="{status}">{status}</small>
        <h2>{index}. {text(question)}</h2>
        <h3>Expected</h3><pre>{text(item["expected_output"])}</pre>
        <h3>Agent answer</h3><pre>{text(answer)}</pre>
        <div><table><thead><tr><th>Metric</th><th>Score</th><th>Minimum</th>
        <th>Result</th><th>Reason</th></tr></thead><tbody>{rows}</tbody></table></div>
        <details><summary>Execution evidence</summary><pre>{text(output)}</pre></details>
        <small>Trace ID · {text(item["trace_id"])} · Dataset item {text(item["dataset_item_id"])}</small>
        </article>""")
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>{title} · {text(data["run_name"])}</title>
    <style>
    body{{font:16px/1.5 system-ui;background:#eff4f7;color:#17354b;max-width:1050px;margin:3% auto;padding:16px}}
    header,article{{background:white;border-radius:14px;padding:24px;margin-bottom:20px}}
    h1,h2,h3{{margin:8px 0}}h2{{font-size:20px}}h3,small{{font-size:14px;color:#486078}}
    pre{{white-space:pre-wrap;font:inherit}}body{{overflow-wrap:anywhere}}div{{overflow:auto}}
    table{{border-collapse:collapse;width:100%;font-size:14px}}th,td{{padding:10px;text-align:left;border-bottom:1px solid #dae4eb}}
    thead{{background:#17354b;color:white}}tbody th{{white-space:nowrap}}
    .PASS,.FAIL,.ERROR{{font-weight:bold}}.PASS{{color:#086749}}.FAIL{{color:#af2031}}.ERROR{{color:#904600}}
    summary,a{{cursor:pointer;color:#145c96}}details{{margin:16px 0}}
    </style></head><body><header>
    <small>{text(data["run_name"])} · {text(data["dataset"]["name"])}</small>
    <h1>{title} · {counts["pass_rate"]:.1%} passed</h1>
    <p>{summary["scheduled"]} scheduled · {counts["PASS"]} passed · {counts["FAIL"]} failed · {counts["ERROR"]} errors</p>
    <div><table><thead><tr><th>Metric</th><th>Passed</th><th>Failed</th><th>Errors</th><th>Pass rate</th></tr></thead>
    <tbody>{metrics}</tbody></table></div>
    <p>Rates include all scheduled cases. Missing results count as errors.</p>
    <small>{text(data["finished_at"])}</small> {link}</header>
    {''.join(cases)}</body></html>"""
