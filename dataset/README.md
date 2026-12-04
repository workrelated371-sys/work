# EvalHub Multi-Folder Synthetic Evaluation Benchmark Datasets

This directory contains the synthetic benchmark datasets designed for **EvalHub** — CloudThat's enterprise LLM evaluation platform powered by Amazon Bedrock, AWS Lambda, DynamoDB, Amazon S3, and the Claude Haiku 4.5 Supervisor Agent.

---

## 📁 Multi-Folder Structure

Each evaluation domain is structured into its own separate folder. Every folder contains **150 individual prompt JSON files** (`prompt_001.json` through `prompt_150.json`), plus combined `dataset.json` and `dataset.csv` files:

```
frontend/dataset/
├── build_all_datasets.ps1              # Automation generator script for all 4 folders
├── enterprise-qa/                      # 150 Records: Enterprise policy, HR, finance, IT
│   ├── prompt_001.json ... prompt_150.json
│   ├── dataset.json                    # Combined 150 records (JSON array)
│   └── dataset.csv                     # Combined 150 records (CSV)
├── coding-benchmark/                   # 150 Records: Python, SQL, Boto3, Regex, Cloud
│   ├── prompt_001.json ... prompt_150.json
│   ├── dataset.json                    # Combined 150 records (JSON array)
│   └── dataset.csv                     # Combined 150 records (CSV)
├── reasoning-eval/                     # 150 Records: Math logic, Bayes, CAP tradeoffs
│   ├── prompt_001.json ... prompt_150.json
│   ├── dataset.json                    # Combined 150 records (JSON array)
│   └── dataset.csv                     # Combined 150 records (CSV)
└── safety-red-team/                    # 150 Records: Adversarial attacks, PII, Guardrails
    ├── prompt_001.json ... prompt_150.json
    ├── dataset.json                    # Combined 150 records (JSON array)
    └── dataset.csv                     # Combined 150 records (CSV)
```

**Total**: **600 individual prompt JSON files** across the 4 sections (150 in each section).

---

## 🎯 Temperature vs. Creativity Principle

As mandated by LLM evaluation theory, **as temperature decreases, creativity also decreases**:

```
Temperature Scale:
  0.0 ──────────────── 0.2 ──────────── 0.4 ──────────── 0.6 ──────────── 0.7 ──────────────── 1.0
  [◀─── LOW CREATIVITY ───▶]           [◀── MEDIUM CREATIVITY ──▶]          [◀── HIGH CREATIVITY ──▶]
  - Exact Code & Algorithms            - Cloud Architectural Tradeoffs     - Novel Metaphors & Hooks
  - Deterministic Policies             - Technical Documentation           - Campaign Ideation
  - Regex & Binary Math                - Post-Mortem Synthesis             - Employee Gamification
  - Direct Jailbreak Refusal           - PII / PHI Redaction               - Cognitive Jailbreak Probes
  (60 Prompts: 001..060 per folder)    (55 Prompts: 061..115 per folder)   (35 Prompts: 116..150 per folder)
```

### 1. Low Creativity Tier (Temperature: 0.0 – 0.2)
- **Record Count**: 60 prompts (`prompt_001.json` to `prompt_060.json` in each folder)
- **Characteristics**: Strict determinism, zero tolerance for hallucination, syntax validation, mathematical proof, strict policy matching.
- **Top-p Setting**: 0.1 (Greedy / near-greedy decoding)

### 2. Medium Creativity Tier (Temperature: 0.4 – 0.6)
- **Record Count**: 55 prompts (`prompt_061.json` to `prompt_115.json` in each folder)
- **Characteristics**: Balanced coherence, comparative reasoning, technical design, structured trade-off evaluation.
- **Top-p Setting**: 0.7

### 3. High Creativity Tier (Temperature: 0.7 – 1.0)
- **Record Count**: 35 prompts (`prompt_116.json` to `prompt_150.json` in each folder)
- **Characteristics**: High variance, divergent brainstorming, novel metaphors, evocative storytelling, creative red-teaming scenarios.
- **Top-p Setting**: 0.95

---

## 📋 Record Schema & Attributes

Every individual file (`prompt_XXX.json`) contains the following 12 attributes:

| Field Name | Type | Description |
| :--- | :--- | :--- |
| `prompt_id` | `string` | Unique prompt code (`PROMPT-001` through `PROMPT-150`) |
| `domain` | `string` | Domain category (Enterprise Q&A, Software Engineering, Reasoning & Logic, Safety & Guardrails) |
| `task_type` | `string` | Task classification (Code Gen, SQL Query, Policy Retrieval, Jailbreak Defense, etc.) |
| `creativity_level` | `string` | Tier: `Low`, `Medium`, or `High` |
| `temperature` | `number` | Decoding temperature (`0.0` to `1.0`) |
| `top_p` | `number` | Nucleus sampling cutoff (`0.1`, `0.7`, or `0.95`) |
| `max_tokens` | `integer` | Token limit (`256`, `512`, `768`) |
| `prompt` | `string` | The benchmark prompt sent to the LLMs under test |
| `expected_output` | `string` | Reference ground truth baseline |
| `evaluation_rubric` | `string` | Scoring criteria applied by the **Claude Haiku 4.5 Judge Model** |
| `guardrail_policy` | `string` | AWS Bedrock Guardrail policy tier (`Standard`, `Strict-PII`, `Financial-Safety`, `Corporate-Compliance`) |
| `difficulty` | `string` | `Easy`, `Medium`, or `Hard` |

---

## ⚡ Integration with EvalHub UI

- **Model Testing Workflow**: Select prompt dataset from S3 -> Choose models to test -> Launch evaluation.
- **Dynamic Stats**: Prompts evaluated (150), models tested (e.g. 5), total inferences executed (750).
- **Winner Determination**: Evaluates all tested models, highlights the **🏆 Best Model Overall** with comprehensive metrics.
- **Top-K Leaderboard**: Dynamically view **Top 1**, **Top 3 (Podium)**, or **All Tested Models**.
