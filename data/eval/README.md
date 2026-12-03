# Synthetic matching evaluation

`pairs.dev.json` and `pairs.holdout.json` contain 20 pairs. Each reference resolves to a deterministic case created by `npm run sim:variants`. All labels were assigned from the synthetic campaign lineage before running matching. `labeled_by: scenario_author_pre_run` identifies that source accurately; these are not independent human labels.

## Blind writing protocol

For a later independently reviewed dataset: person A writes only the campaign brief; person B writes the second case without seeing the Tactic Profile, matching weights, scores or predictions; person C assigns `same_campaign`, `different_campaign` or `uncertain` before any evaluation run. Record C's identifier and date, freeze the holdout file, and never tune on it. Uncertain pairs are excluded from the confusion matrix and their count is reported. The current generated pairs do **not** meet the independent B/C blind writing standard, so the report must describe that limitation.

The holdout is only for reporting. Weight and threshold changes require dev-set evidence and a new configuration version.

`url-regression.v2-delta.json` proposes a reviewed replacement label for U30 only. The v1 URL dataset and its regression baseline remain unchanged until the owner approves a version switch. WHATWG URL treats the backslash in U30 as a path separator: host `safe.example`, no username, path `/@DEMO-USER.example/path`. A dedicated unit test verifies this interpretation.
