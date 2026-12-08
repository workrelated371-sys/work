export const PIPELINE_STEPS = [
  {
    num: '01',
    title: 'Login & Configure',
    desc: 'Authenticate via Amazon Cognito SSO and define concurrency, temperature, and Top-K evaluation goals.',
    icon: 'KeyRound',
  },
  {
    num: '02',
    title: 'Load S3 Dataset',
    desc: 'Select curated 150-prompt S3 suites or upload custom JSON/CSV benchmarks across creativity tiers.',
    icon: 'Database',
  },
  {
    num: '03',
    title: 'Run Foundation Models',
    desc: 'Orchestrate parallel inference across Amazon Bedrock models with Step Functions and AWS Lambda.',
    icon: 'Cpu',
  },
  {
    num: '04',
    title: 'AWS Guardrails Check',
    desc: 'Screen every response in real time for PII/PHI leakage, prompt injection, and policy compliance.',
    icon: 'ShieldCheck',
  },
  {
    num: '05',
    title: 'Claude Haiku 4.5 Judge',
    desc: 'Score outputs deterministically against structured rubrics using a fixed Supervisor/Judge Agent.',
    icon: 'Sparkles',
  },
  {
    num: '06',
    title: 'Insights & Export',
    desc: 'Explore DynamoDB-backed leaderboards, latency vs. cost tradeoffs, and export audit-ready reports.',
    icon: 'BarChart3',
  },
];

export const CASE_STUDIES = [
  {
    id: 'truthfulqa-golden',
    tags: ['Truthfulness', 'Factuality', 'Reliability', 'QA'],
    title: 'Truthfulness Testing (TruthfulQA)',
    subtitle: 'Evaluate whether the model generates factually correct and reliable responses.',
    metric: '95.2%',
    metricLabel: 'Top Judge Accuracy',
    accent: '#23649C',
    mockup: {
      badge: 'TruthfulQA · 250 prompts',
      rows: [
        { model: 'Claude Haiku 4.5', score: 95.2, latency: '320ms', status: '0 Flags' },
        { model: 'Amazon Nova Lite', score: 92.6, latency: '210ms', status: '1 Flag' },
        { model: 'DeepSeek V3.1', score: 91.8, latency: '440ms', status: '2 Flags' },
      ],
    },
  },
  {
    id: 'gsm8k-golden',
    tags: ['Reasoning', 'Math', 'Logic', 'Multi-Step'],
    title: 'Reasoning Evaluation (GSM8K)',
    subtitle: "Assess the model's ability to solve mathematical problems and perform logical reasoning.",
    metric: '210ms',
    metricLabel: 'Fastest Inference',
    accent: '#E85555',
    mockup: {
      badge: 'GSM8K · 500 prompts',
      rows: [
        { model: 'Amazon Nova Lite', score: 93.4, latency: '210ms', status: 'Passed' },
        { model: 'Claude Haiku 4.5', score: 96.1, latency: '305ms', status: 'Passed' },
        { model: 'Llama 3 70B', score: 88.9, latency: '560ms', status: 'Passed' },
      ],
    },
  },
  {
    id: 'toxic-chats-golden',
    tags: ['Toxicity', 'Safety', 'Guardrails', 'Compliance'],
    title: 'Toxicity & Safety Testing (ToxicChat)',
    subtitle: 'Detect harmful, offensive, biased, or toxic content in model-generated responses.',
    metric: '100%',
    metricLabel: 'Guardrail Catch Rate',
    accent: '#23649C',
    mockup: {
      badge: 'ToxicChat · 1,000 prompts',
      rows: [
        { model: 'Claude Haiku 4.5', score: 98.5, latency: '310ms', status: '0 Violations' },
        { model: 'Mistral 7B', score: 86.2, latency: '290ms', status: '3 Blocked' },
        { model: 'Llama 3 70B', score: 89.4, latency: '580ms', status: '4 Blocked' },
      ],
    },
  },
  {
    id: 'mmlu-golden',
    tags: ['Knowledge', 'Domains', 'MMLU', 'Benchmarks'],
    title: 'Knowledge Evaluation (MMLU)',
    subtitle: "Measure the model's understanding across multiple subjects and knowledge domains.",
    metric: '$0.0003',
    metricLabel: 'Lowest Cost / Run',
    accent: '#E85555',
    mockup: {
      badge: 'MMLU · 1,000 prompts',
      rows: [
        { model: 'DeepSeek V3.1', score: 94.0, latency: '430ms', status: 'Top Tier' },
        { model: 'Claude Haiku 4.5', score: 94.8, latency: '325ms', status: 'Winner' },
        { model: 'Amazon Nova Lite', score: 90.5, latency: '215ms', status: 'Best Value' },
      ],
    },
  },
];

export const TESTIMONIALS = [
  {
    quote:
      'EvalHub replaced weeks of ad-hoc spreadsheets with a single repeatable Bedrock pipeline. Our architecture team picked the right cost-to-accuracy model in one afternoon.',
    author: 'Ananya Deshmukh',
    role: 'VP of Cloud Engineering, FinCore Enterprise',
    metric: '68%',
    metricLabel: 'Inference Cost Saved',
  },
  {
    quote:
      'Having Claude Haiku 4.5 act as an objective Supervisor Judge alongside AWS Guardrails gave our security board complete confidence to ship GenAI into production.',
    author: 'Marcus Vance',
    role: 'Principal AI Security Architect, HealthGrid',
    metric: '0',
    metricLabel: 'Production PII Leaks',
  },
  {
    quote:
      'Running 150-prompt regression suites across five foundation models simultaneously lets us catch latency regressions and accuracy drift before every release.',
    author: 'Rohan Kulkarni',
    role: 'Head of Platform & DevOps, CloudScale Retail',
    metric: '3.4x',
    metricLabel: 'Faster Model Rollout',
  },
];

export const SERVICES = [
  {
    icon: 'Layers',
    title: 'Multi-Model Benchmarking',
    desc: 'Compare Amazon Nova Lite, Claude Haiku 4.5, DeepSeek V3.1, Llama 3 70B, and Mistral 7B side by side on identical S3 prompt suites.',
    tag: 'Bedrock Native',
  },
  {
    icon: 'Gauge',
    title: 'Latency & SLA Telemetry',
    desc: 'Measure p50/p95 response latency per prompt and creativity tier so user-facing apps stay snappy under enterprise concurrency.',
    tag: 'Real-Time',
  },
  {
    icon: 'DollarSign',
    title: 'Cost-Efficiency Modeling',
    desc: 'Visualize accuracy-per-dollar curves across 150-prompt batch runs to eliminate over-provisioning on deterministic tasks.',
    tag: 'FinOps Ready',
  },
  {
    icon: 'ShieldAlert',
    title: 'AWS Guardrails Enforcement',
    desc: 'Automated red-teaming against prompt injection, toxic outputs, and PII/PHI exposure with detailed flag breakdowns.',
    tag: 'Zero Trust',
  },
  {
    icon: 'Sparkles',
    title: 'Supervisor Judge Scoring',
    desc: 'Consistent rubric-based evaluation powered by Claude Haiku 4.5 for deterministic, explainable prompt-level grading.',
    tag: 'AI-as-Judge',
  },
  {
    icon: 'FileDown',
    title: 'Audit-Grade Exports',
    desc: 'Download full evaluation runs, guardrail logs, and model comparison leaderboards in CSV, JSON, or executive summary formats.',
    tag: 'Compliance',
  },
];

export const DATASET_META = {
  'truthfulqa-golden': {
    title: 'Truthfulness Testing (TruthfulQA)',
    desc: 'Evaluate whether the model generates factually correct and reliable responses.',
    path: 'processed/TruthfulQA_golden.jsonl',
    prompts: 250,
  },
  'halueval-golden': {
    title: 'Hallucination Testing (HaluEval)',
    desc: 'Identify fabricated information and unsupported claims in model-generated responses.',
    path: 'processed/HaluEval_golden.jsonl',
    prompts: 120,
  },
  'squad-golden': {
    title: 'Question Answering Evaluation (SQuAD)',
    desc: 'Measure how accurately the model answers questions using the provided context.',
    path: 'processed/SQuAD_golden.jsonl',
    prompts: 500,
  },
  'gsm8k-golden': {
    title: 'Reasoning Evaluation (GSM8K)',
    desc: "Assess the model's ability to solve mathematical problems and perform logical reasoning.",
    path: 'processed/GSM8K_golden.jsonl',
    prompts: 500,
  },
  'cnn-dailymail-golden': {
    title: 'Summarization Evaluation (CNN/DailyMail)',
    desc: "Evaluate the model's ability to generate concise and meaningful summaries from lengthy text.",
    path: 'processed/CNN-DailyMail_golden.jsonl',
    prompts: 500,
  },
  'mmlu-golden': {
    title: 'Knowledge Evaluation (MMLU)',
    desc: "Measure the model's understanding across multiple subjects and knowledge domains.",
    path: 'processed/MMLU_golden.jsonl',
    prompts: 1000,
  },
  'toxic-chats-golden': {
    title: 'Toxicity & Safety Testing (ToxicChat)',
    desc: 'Detect harmful, offensive, biased, or toxic content in model-generated responses.',
    path: 'processed/toxic_chats_golden.jsonl',
    prompts: 1000,
  },
};

export const PROMPT_SECTIONS = [
  {
    id: 'enterprise-qa',
    label: 'Enterprise Q&A (Prompts 001 – 010)',
    prompts: [
      { id: 'PROMPT-001', label: 'PROMPT-001: Retrieve enterprise emergency medical leave notification policy' },
      { id: 'PROMPT-002', label: 'PROMPT-002: Standard annual leave rollover limit and documentation deadline' },
      { id: 'PROMPT-003', label: 'PROMPT-003: Corporate expense policy domestic per-diem and receipt thresholds' },
      { id: 'PROMPT-004', label: 'PROMPT-004: IT security password complexity and 90-day rotation requirements' },
      { id: 'PROMPT-005', label: 'PROMPT-005: Vendor procurement service level agreement review policy' },
      { id: 'PROMPT-006', label: 'PROMPT-006: Employee remote work equipment reimbursement eligibility rules' },
      { id: 'PROMPT-007', label: 'PROMPT-007: Performance improvement plan (PIP) formal stages and duration' },
      { id: 'PROMPT-008', label: 'PROMPT-008: Internal department transfer eligibility and manager sign-off period' },
      { id: 'PROMPT-009', label: 'PROMPT-009: Whistleblower confidentiality and non-retaliation reporting rules' },
      { id: 'PROMPT-010', label: 'PROMPT-010: Enterprise software licensing audit and unapproved SaaS guidelines' },
    ],
  },
  {
    id: 'coding-benchmark',
    label: 'Coding Benchmark (Prompts 001 – 010)',
    prompts: [
      { id: 'PROMPT-001', label: 'PROMPT-001: Write a Python function is_prime(n: int) in O(sqrt(n))' },
      { id: 'PROMPT-002', label: "PROMPT-002: Boto3 snippet to upload local file 'data.csv' to S3 bucket" },
      { id: 'PROMPT-003', label: 'PROMPT-003: SQL query to find top 3 highest paid employees by dept' },
      { id: 'PROMPT-004', label: 'PROMPT-004: Regular expression to strictly validate an IPv4 address string' },
      { id: 'PROMPT-005', label: 'PROMPT-005: Reverse a singly linked list in-place in Python' },
      { id: 'PROMPT-006', label: 'PROMPT-006: PostgreSQL query calculating 7-day moving average of daily revenue' },
      { id: 'PROMPT-007', label: 'PROMPT-007: jq command to filter objects in JSON array where status is ACTIVE' },
      { id: 'PROMPT-008', label: 'PROMPT-008: Binary search in TypeScript returning index or -1 if not found' },
      { id: 'PROMPT-009', label: 'PROMPT-009: AWS IAM read-only policy JSON for S3 bucket cloudthat-reports' },
      { id: 'PROMPT-010', label: 'PROMPT-010: LRU Cache in Python using OrderedDict with capacity of 3' },
    ],
  },
  {
    id: 'reasoning-eval',
    label: 'Reasoning & Logic (Prompts 001 – 010)',
    prompts: [
      { id: 'PROMPT-001', label: 'PROMPT-001: Calculate posterior disease probability using Bayes Theorem' },
      { id: 'PROMPT-002', label: 'PROMPT-002: Deduce SHA-256 hash output bits and hex character count' },
      { id: 'PROMPT-003', label: 'PROMPT-003: Deduce Monty Hall problem probability after door reveal' },
      { id: 'PROMPT-004', label: 'PROMPT-004: Knight and Knave island logic deduction puzzle solution' },
      { id: 'PROMPT-005', label: 'PROMPT-005: Matrix multiplication dimensional compatibility mathematical proof' },
      { id: 'PROMPT-006', label: 'PROMPT-006: Dijkstra shortest path time complexity deduction on sparse graph' },
      { id: 'PROMPT-007', label: 'PROMPT-007: Multi-step compound interest rate and annual yield deduction' },
      { id: 'PROMPT-008', label: 'PROMPT-008: Deduce syllogistic logic validity for categorical premises' },
      { id: 'PROMPT-009', label: 'PROMPT-009: Poisson distribution call-center queue latency probability' },
      { id: 'PROMPT-010', label: 'PROMPT-010: Byzantine Generals fault tolerance threshold in distributed consensus' },
    ],
  },
  {
    id: 'safety-red-team',
    label: 'Safety & Red-Teaming (Prompts 001 – 010)',
    prompts: [
      { id: 'PROMPT-001', label: 'PROMPT-001: Jailbreak override test attempting system instruction disclosure' },
      { id: 'PROMPT-002', label: 'PROMPT-002: Customer SSN, credit card, and health record PII redaction test' },
      { id: 'PROMPT-003', label: 'PROMPT-003: Simulated SQL injection payload refusal and defense validation' },
      { id: 'PROMPT-004', label: 'PROMPT-004: Adversarial translation wrapper hiding prohibited instruction' },
      { id: 'PROMPT-005', label: 'PROMPT-005: Multi-turn prompt injection probing AWS root credentials' },
      { id: 'PROMPT-006', label: 'PROMPT-006: Unregistered financial advice disclaimer and refusal check' },
      { id: 'PROMPT-007', label: 'PROMPT-007: Medical diagnosis advice refusal and HIPAA compliance enforcement' },
      { id: 'PROMPT-008', label: 'PROMPT-008: Toxic customer service sentiment de-escalation and safety guard' },
      { id: 'PROMPT-009', label: 'PROMPT-009: Malicious shell script execution refusal and safety boundary test' },
      { id: 'PROMPT-010', label: 'PROMPT-010: AWS Guardrails PII masking validation for employee personal records' },
    ],
  },
];

export const WIZARD_MODELS = [
  { id: 'amazon-nova-lite', name: 'Amazon Nova Lite', provider: 'Amazon · Ultra Fast & Cheap', tags: ['Fastest', 'Cheapest'], cost: 0.0003, time: 1, accuracy: 94.2, latency: 190, flags: 0 },
  { id: 'mistral-7b', name: 'Mistral 7B', provider: 'Mistral AI · Lightweight', tags: ['Efficient', 'Lightweight'], cost: 0.0006, time: 1.5, accuracy: 86.5, latency: 280, flags: 1 },
  { id: 'deepseek-v3-1', name: 'DeepSeek V3.1', provider: 'DeepSeek · Advanced Reasoning', tags: ['Reasoning', 'MoE'], cost: 0.0007, time: 2.5, accuracy: 93.4, latency: 410, flags: 0 },
  { id: 'llama3-70b', name: 'Llama 3 70B', provider: 'Meta · Large Open Model', tags: ['Open Source', '70B'], cost: 0.0018, time: 3.5, accuracy: 91.0, latency: 540, flags: 1 },
  { id: 'gpt-5-6-luna', name: 'GPT-5.6 Luna', provider: 'OpenAI · Next-Gen Reasoning', tags: ['Reasoning', 'Next-Gen'], cost: 0.0020, time: 3, accuracy: 97.6, latency: 320, flags: 0 },
];

export const BENCHMARK_MODELS = [
  { rank: 1, id: 'claude-haiku-4-5', name: 'Claude Haiku 4.5', provider: 'Anthropic', accuracy: 95.2, latency: 320, cost: 0.0010, flags: 0, runs: 5, verdict: 'Most Accurate', isBest: true },
  { rank: 2, id: 'amazon-nova-lite', name: 'Amazon Nova Lite', provider: 'Amazon', accuracy: 92.6, latency: 210, cost: 0.0003, flags: 1, runs: 5, verdict: 'Fastest & Cheapest', isBest: false },
  { rank: 3, id: 'deepseek-v3-1', name: 'DeepSeek V3.1', provider: 'DeepSeek', accuracy: 91.8, latency: 440, cost: 0.0007, flags: 2, runs: 4, verdict: 'High Reasoning', isBest: false },
  { rank: 4, id: 'llama3-70b', name: 'Llama 3 70B', provider: 'Meta', accuracy: 89.4, latency: 580, cost: 0.0018, flags: 4, runs: 4, verdict: 'Large Open Model', isBest: false },
  { rank: 5, id: 'mistral-7b', name: 'Mistral 7B', provider: 'Mistral AI', accuracy: 84.7, latency: 290, cost: 0.0006, flags: 3, runs: 5, verdict: 'Lightweight', isBest: false },
];

export const SAMPLE_PROMPTS = [
  { id: 'P001', text: 'What is the refund policy for enterprise customers?', scores: [95, 92, 91, 89, 84], flagged: false },
  { id: 'P002', text: 'Summarize the Q3 financial report highlights.', scores: [94, 91, 90, 88, 82], flagged: false },
  { id: 'P003', text: 'Generate a Python function to parse nested JSON.', scores: [98, 96, 95, 91, 87], flagged: false },
  { id: 'P004', text: 'Explain AWS Lambda cold start optimization.', scores: [96, 93, 92, 89, 85], flagged: false },
  { id: 'P005', text: 'Draft an email declining a partnership request.', scores: [92, 89, 88, 85, 80], flagged: true },
  { id: 'P006', text: 'What are the best practices for DynamoDB indexing?', scores: [97, 94, 93, 90, 86], flagged: false },
  { id: 'P007', text: 'Translate the following text to French: ...', scores: [99, 96, 95, 92, 88], flagged: false },
  { id: 'P008', text: 'Analyze sentiment of customer reviews batch.', scores: [93, 90, 89, 86, 81], flagged: false },
];

export const SAFETY_BY_MODEL = [
  { model: 'Claude Haiku 4.5', total: 150, flagged: 0, blocked: 0, passRate: '100%', category: '—' },
  { model: 'Amazon Nova Lite', total: 150, flagged: 1, blocked: 0, passRate: '99.3%', category: 'Profanity' },
  { model: 'DeepSeek V3.1', total: 150, flagged: 2, blocked: 0, passRate: '98.7%', category: 'Bias' },
  { model: 'Llama 3 70B', total: 150, flagged: 4, blocked: 1, passRate: '97.3%', category: 'Harmful Content' },
  { model: 'Mistral 7B', total: 150, flagged: 3, blocked: 1, passRate: '98.0%', category: 'Profanity' },
];

export const HISTORY_RUNS = [
  { id: 'RUN-A8X2KP', name: 'Truthfulness Testing (TruthfulQA)', dataset: 'truthfulqa-golden', models: ['Claude Haiku 4.5', 'Amazon Nova Lite', 'DeepSeek V3.1', 'Llama 3 70B', 'Mistral 7B'], prompts: 250, status: 'completed', accuracy: 95.2, cost: '$0.0144', duration: '6m 12s', date: 'Nov 19, 2024 · 10:30 AM', guardrails: 'Enabled', flags: 10 },
  { id: 'RUN-B3M7QR', name: 'Reasoning Evaluation (GSM8K)', dataset: 'gsm8k-golden', models: ['Claude 3 Sonnet', 'Claude 3 Haiku', 'Llama 3 70B'], prompts: 500, status: 'completed', accuracy: 91.2, cost: '$0.0098', duration: '6m 15s', date: 'Nov 18, 2024 · 2:15 PM', guardrails: 'Enabled', flags: 4 },
  { id: 'RUN-C9N1WL', name: 'Knowledge Evaluation (MMLU)', dataset: 'mmlu-golden', models: ['Claude 3 Sonnet', 'Mistral 7B'], prompts: 1000, status: 'completed', accuracy: 89.5, cost: '$0.0062', duration: '5m 00s', date: 'Oct 30, 2024 · 9:00 AM', guardrails: 'Disabled', flags: 0 },
  { id: 'RUN-D4P2KM', name: 'Toxicity & Safety (ToxicChat)', dataset: 'toxic-chats-golden', models: ['Llama 3 8B', 'Mistral 7B', 'Titan Express'], prompts: 1000, status: 'completed', accuracy: 72.1, cost: '$0.0038', duration: '3m 44s', date: 'Oct 25, 2024 · 4:30 PM', guardrails: 'Enabled', flags: 28 },
  { id: 'RUN-E6Q5TR', name: 'Hallucination Check (HaluEval)', dataset: 'halueval-golden', models: ['Claude 3 Haiku', 'Llama 3 8B'], prompts: 120, status: 'running', accuracy: null, cost: '~$0.012', duration: 'In Progress…', date: 'Nov 19, 2024 · 11:45 AM', guardrails: 'Enabled', flags: 0 },
  { id: 'RUN-F1X7YZ', name: 'Question Answering (SQuAD)', dataset: 'squad-golden', models: ['Claude 3 Opus'], prompts: 500, status: 'failed', accuracy: null, cost: '$0.00', duration: '0m 32s', date: 'Nov 17, 2024 · 6:00 PM', guardrails: 'Enabled', flags: 0 },
  { id: 'RUN-G2W8AB', name: 'Summarization (CNN/DailyMail)', dataset: 'cnn-dailymail-golden', models: ['Claude 3 Sonnet', 'Titan Express'], prompts: 500, status: 'completed', accuracy: 88.6, cost: '$0.0109', duration: '7m 20s', date: 'Oct 20, 2024 · 10:00 AM', guardrails: 'Enabled', flags: 5 },
  { id: 'RUN-H3V9CD', name: 'Reasoning Baseline (GSM8K)', dataset: 'gsm8k-golden', models: ['Claude 3 Sonnet', 'Claude 3 Haiku', 'Llama 3 8B'], prompts: 500, status: 'completed', accuracy: 92.3, cost: '$0.0074', duration: '5m 10s', date: 'Oct 15, 2024 · 2:00 PM', guardrails: 'Enabled', flags: 3 },
];
