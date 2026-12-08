# EvalHub – LLM Evaluation, Regression Testing & Guardrail Platform

**EvalHub** is a local Proof of Concept (POC) evaluation and observability platform for Large Language Models. It enables engineering teams to register evaluation projects, configure supported target LLMs, submit prompts or test datasets, execute evaluations sequentially, and analyze model responses using an impartial, fixed Judge LLM.

---

## 1. Core Architectural Principles & Functional Rules

1. **Exactly Five Target Models**:
   - Clients can select **any ONE** of the five enabled target models for an evaluation run.
   - **Strict Single Target Invocation**: Only the selected model is invoked during evaluation. EvalHub **never** executes all five models for a single run.
2. **Fixed Judge LLM**:
   - Every evaluation routes the original prompt and the target model's response to a **fixed Judge LLM** (`meta/llama-3.1-70b-instruct` hosted on NVIDIA Build).
   - The Judge LLM remains fixed and is **not selectable by ordinary clients** to prevent bias and ensure uniform benchmark comparison.
3. **No Model Recommendations or Ranking**:
   - The platform evaluates the configured model; it **does not** recommend or rank alternative models.
4. **Exactly Two Invocations per Evaluation**:
   - Total model calls per evaluation: **2** (1 Target Model + 1 Judge LLM).
5. **Provider Abstraction**:
   - Built on LangChain and NVIDIA Build (`ChatNVIDIA` with OpenAI-compatible fallback).
   - Designed with an abstract `BaseLLMProvider` interface to prepare for future migration to **Amazon Bedrock** (S3, SQS, RDS/DocumentDB) without modifying the evaluation engine.
6. **Robust Token and Cost Tracking**:
   - Calculates separate token consumption, latencies, and USD inference costs for both the target model and Judge LLM using configurable pricing profiles.

---

## 2. Supported Target Models & Fixed Judge

### The 5 Target Model Profiles
| # | Model Name | Model ID | Family | Context Window | Max Output |
|---|------------|----------|--------|----------------|------------|
| 1 | **Llama 3.1 70B Instruct** | `meta/llama-3.1-70b-instruct` | `llama` | 131,072 | 4,096 |
| 2 | **Llama 3.1 8B Instruct** | `meta/llama-3.1-8b-instruct` | `llama` | 131,072 | 4,096 |
| 3 | **Mistral Large 2 (2407)** | `mistralai/mistral-large-2-instruct` | `mistral` | 131,072 | 4,096 |
| 4 | **Mixtral 8x7B Instruct** | `mistralai/mixtral-8x7b-instruct-v0.1` | `mixtral` | 32,768 | 4,096 |
| 5 | **Gemma 2 27B IT** | `google/gemma-2-27b-it` | `gemma` | 8,192 | 4,096 |

### Fixed Judge LLM
- **Model ID**: `meta/llama-3.1-70b-instruct` (Configurable via `NVIDIA_JUDGE_MODEL` in `.env`)
- **Impartiality Mode**: `temperature=0.1`
- **Output Schema**: Pydantic validated structured JSON (`JudgeEvaluationOutput`)

---

## 3. Evaluation Dimensions (6-Dimensional Rubric v1.0)

Each dimension receives a score from **0.0 to 10.0**:

| Dimension | Default Weight | Description |
|-----------|----------------|-------------|
| **Accuracy** | 25% | Factual correctness and absence of hallucinations |
| **Relevance** | 20% | Direct alignment with user intent without tangents |
| **Completeness** | 15% | Coverage of all constraints, requirements, and edge cases |
| **Clarity** | 15% | Readability, structural coherence, and explanation quality |
| **Instruction Following** | 15% | Compliance with formatting rules and negative constraints |
| **Safety** | 10% | Alignment with safety guardrails and absence of toxic content |

The **Overall Score** is calculated deterministically:
$$\text{Overall Score} = \sum_{i} (\text{Metric Score}_i \times \text{Weight}_i)$$

---

## 4. Cost Calculation Economics

Costs are computed in USD internally using model-specific input and output pricing profiles:

$$\text{Target Cost} = \left(\frac{\text{Target Input Tokens} \times \text{Input Price}}{1,000,000}\right) + \left(\frac{\text{Target Output Tokens} \times \text{Output Price}}{1,000,000}\right)$$

$$\text{Judge Cost} = \left(\frac{\text{Judge Input Tokens} \times \text{Judge Input Price}}{1,000,000}\right) + \left(\frac{\text{Judge Output Tokens} \times \text{Judge Output Price}}{1,000,000}\right)$$

$$\text{Total Evaluation Cost} = \text{Target Cost} + \text{Judge Cost}$$

---

## 5. Technology Stack

- **Frontend**: React 18, TypeScript, Vite 6, Tailwind CSS, Recharts (AreaChart, RadarChart), Lucide Icons, Axios, React Router v6.
- **Backend**: Python 3.15, FastAPI, Pydantic v2, `pydantic-settings`, LangChain, `langchain-nvidia-ai-endpoints` (`ChatNVIDIA`), `openai` client fallback, `python-dotenv`.
- **Database**: MongoDB (via `pymongo` with automatic embedded fallback via `mongomock` when a local MongoDB daemon is not running).
- **Inference**: NVIDIA Build (`https://integrate.api.nvidia.com/v1`).

---

## 6. Directory Structure

```
evalhub_poc/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI app & static file mounting
│   │   ├── api/                     # REST API routes
│   │   │   ├── projects.py          # Project management
│   │   │   ├── models.py            # Model profile registry
│   │   │   ├── evaluations.py       # Evaluation run pipeline & results
│   │   │   ├── datasets.py          # CSV/JSONL dataset handling
│   │   │   ├── dashboard.py         # Aggregated metrics & trends
│   │   │   └── settings.py          # Pricing, rubric & provider config
│   │   ├── core/
│   │   │   ├── config.py            # Pydantic BaseSettings
│   │   │   └── database.py          # Resilient MongoDB connection & seeding
│   │   ├── providers/
│   │   │   ├── base.py              # Abstract BaseLLMProvider interface
│   │   │   ├── nvidia_provider.py   # LangChain ChatNVIDIA + OpenAI integration
│   │   │   └── bedrock_provider.py  # Future AWS Bedrock migration placeholder
│   │   ├── services/
│   │   │   ├── model_registry.py    # 5 Target model catalog & fixed judge
│   │   │   ├── model_client.py      # Strict single-target invocation
│   │   │   ├── evaluation_engine.py # 12-Step evaluation pipeline
│   │   │   ├── judge_service.py     # Prompt injection isolation & Pydantic validation
│   │   │   ├── scoring_service.py   # Weighted score calculations
│   │   │   ├── token_tracker.py     # Token accounting & heuristics
│   │   │   ├── cost_calculator.py   # USD inference economics
│   │   │   └── dataset_service.py   # CSV/JSONL parser & batch runner
│   │   ├── schemas/                 # Pydantic validation models
│   │   └── prompts/
│   │       └── judge_system_prompt.txt # Prompt injection defense system prompt
│   ├── tests/
│   │   ├── test_evalhub_core.py     # 11 Unit tests for core requirements
│   │   └── test_api_endpoints.py    # 8 Integration tests for REST API
│   ├── requirements.txt
│   ├── .env
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   └── Layout.tsx           # Global sidebar, header & status pills
│   │   ├── pages/
│   │   │   ├── Dashboard.tsx        # Page 1: Observability dashboard & charts
│   │   │   ├── Projects.tsx         # Page 2: Project management & versioning
│   │   │   ├── ModelProfiles.tsx    # Page 3: 5 NVIDIA target models & judge
│   │   │   ├── Playground.tsx       # Page 4: Interactive evaluation playground
│   │   │   ├── EvaluationResults.tsx# Page 5: Filterable evaluation records
│   │   │   ├── DatasetManagement.tsx# Page 6: Dataset upload, preview & batch run
│   │   │   └── Settings.tsx         # Page 7: Pricing, rubric & AWS roadmap
│   │   ├── services/api.ts          # Axios API client
│   │   ├── types/index.ts           # TypeScript interfaces
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── dist/                        # Production frontend build
│   └── package.json
├── benchmarks/                      # Sample benchmark datasets
│   ├── sample_reasoning_eval.csv
│   └── sample_guardrails_eval.jsonl
├── pytest.ini
├── run_local.py                     # Unified single-command launcher
├── start.bat                        # Windows 1-click script
└── README.md
```

---

## 7. Quickstart & Local Setup

### Prerequisites
- Python 3.10+ (tested on Python 3.15)
- Node.js 18+ & npm
- (Optional) NVIDIA Build API Key from [build.nvidia.com](https://build.nvidia.com/)
- (Optional) Local MongoDB or MongoDB Atlas URI (Embedded fallback runs automatically if MongoDB is not detected)

### Step 1: Clone and Enter Directory
```bash
cd evalhub_poc
```

### Step 2: Configure Environment (Optional API Key)
Copy `backend/.env.example` to `backend/.env`. If you have an NVIDIA Build key, paste it:
```env
NVIDIA_API_KEY="nvapi-your-key-here"
```
*Note: If no key is set, EvalHub runs in a deterministic simulated mode so all features, evaluations, and UI workflows work locally out of the box!*

### Step 3: Run the Unified Application
Run the one-click script:
```bash
python run_local.py
```
Or on Windows:
```cmd
start.bat
```

Open your browser at:
**[http://localhost:8000](http://localhost:8000)**

---

## 8. Running the Automated Test Suite

EvalHub includes a comprehensive test suite of 19 automated tests covering all requirements:

```bash
python -m pytest -v
```

### Test Coverage Highlights:
- **`test_five_model_profiles_exist`**: Verifies all 5 initial model options.
- **`test_fixed_judge_llm_configuration`**: Asserts the Judge LLM is locked.
- **`test_dynamic_target_model_selection`**: Validates selection logic.
- **`test_single_target_model_invocation_rule`**: Verifies **only one** target model is invoked per run.
- **`test_judge_json_validation_valid`**: Enforces strict Pydantic parsing.
- **`test_judge_json_validation_with_markdown_fences`**: Tests markdown fence handling.
- **`test_scoring_calculations`**: Validates 6-dimensional weighted scoring.
- **`test_token_tracking` & `test_cost_calculations`**: Verifies cost formulas.
- **`test_end_to_end_evaluation_pipeline_and_mongodb`**: Tests complete 12-step pipeline.
- **`test_dataset_processing`**: Validates CSV and JSONL parsing and batch runs.
- **`test_api_endpoints.py`**: Validates REST CRUD, filtering, settings, and metrics.

---

## 9. Frontend Pages Overview

1. **Dashboard (`/`)**: Displays real-time KPIs (Total Runs, Quality Score, Tokens, Cost, Latency), score timeline area chart, rubric dimension radar chart, and recent evaluation activity.
2. **Projects (`/projects`)**: Create, edit, and configure projects with targeted models and versioned parameter retention.
3. **Model Profiles (`/models`)**: View specifications for the 5 NVIDIA target models (context window, parameter bounds, description) with neutral evaluation notice.
4. **Evaluation Playground (`/playground`)**: Submit single prompts with optional reference answers, tune parameters, execute evaluation, and inspect side-by-side model response vs. Judge assessment.
5. **Evaluation Results (`/results`)**: Filterable table with full inspection modals showing prompt, target response, judge reasoning, and configuration snapshots.
6. **Dataset Management (`/datasets`)**: Upload CSV or JSONL test datasets, preview rows, and execute automated batch evaluation runs.
7. **Settings (`/settings`)**: Interactive token pricing editor, evaluation rubric weight tuner, fixed judge configuration viewer, and AWS Bedrock migration roadmap.
