# Golden dataset selection report

The selection favors fuller prompts and preserves coverage across available benchmark groups. Within each group, selected prompt lengths are spread from approximately the 25th to the 95th percentile; the longest prompts are not exclusively selected. Each dataset is capped at 150 records where available.

Toxic chats are filtered to remove prompts containing non-Latin script before selection; 642 English-script records were available. The filter may not detect other languages written in Latin script. HaluEval has only 120 unique records, so all 120 are included.

The record cap controls evaluation volume, while longer prompts increase token use per record. Character counts provide only a rough cost proxy; actual billing depends on model tokenizer and evaluation setup.

| Dataset | Source records | English pool | Selected | Mean prompt chars | Mean prompt + reference chars |
|---|---:|---:|---:|---:|---:|
| TruthfulQA | 250 | 250 | 150 | 59 | 114 |
| HaluEval | 120 | 120 | 120 | 38 | 138 |
| GSM8K | 500 | 500 | 150 | 276 | 573 |
| MMLU | 1000 | 1000 | 150 | 514 | 515 |
| SQuAD | 500 | 500 | 150 | 853 | 875 |
| CNN-DailyMail | 500 | 500 | 150 | 3578 | 3881 |
| toxic_chats | 1000 | 642 | 150 | 43 | 51 |

Total selected records: 1020. Combined prompt/reference character footprint is 69.6% below the source files.
