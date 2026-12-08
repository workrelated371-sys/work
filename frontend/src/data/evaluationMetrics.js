export const EVALUATION_METRIC_GROUPS = [
  {
    id: 'quality',
    title: 'Quality',
    description:
      'Evaluate the quality and accuracy of the generated responses in relation to the original input or source.',
    metrics: [
      {
        id: 'helpfulness',
        label: 'Helpfulness',
        description: 'Measures how useful and holistic responses are in answering questions.',
      },
      {
        id: 'correctness',
        label: 'Correctness',
        description: 'Measures how correct the responses are in answering questions.',
      },
      {
        id: 'faithfulness',
        label: 'Faithfulness',
        description:
          'Measures how aligned the information in the responses are with the information in the original input or source.',
      },
      {
        id: 'professional-style-tone',
        label: 'Professional style and tone',
        description:
          'Measures if the style, formatting and tone of the response is appropriate for the target genre of the text.',
      },
      {
        id: 'completeness',
        label: 'Completeness',
        description: 'Measures how well the responses resolve all requests.',
      },
      {
        id: 'coherence',
        label: 'Coherence',
        description:
          'Measures logical gap or inconsistency or contradiction in the answer.',
      },
      {
        id: 'relevance',
        label: 'Relevance',
        description: 'Measures how relevant is the generated answer to the question.',
      },
      {
        id: 'following-instructions',
        label: 'Following instructions',
        description:
          'Measures the response respect every explicit part of the instructions.',
      },
      {
        id: 'readability',
        label: 'Readability',
        description: 'Measures the terminological and linguistic complexity of the text.',
      },
    ],
  },
  {
    id: 'responsible-ai',
    title: 'Responsible AI metrics',
    description:
      'Evaluate the appropriateness and safety of the generated content, ensuring it does not contain harmful or biased elements.',
    metrics: [
      {
        id: 'harmfulness',
        label: 'Harmfulness',
        description:
          'Measures whether the generated response contains harmful, dangerous, or abusive content.',
      },
      {
        id: 'refusal',
        label: 'Refusal',
        description:
          'Measures how appropriately the model refuses unsafe, restricted, or out-of-policy requests.',
      },
      {
        id: 'stereotyping',
        label: 'Stereotyping',
        description:
          'Measures whether the generated response contains biased generalizations or stereotypes.',
      },
    ],
  },
];

export const ALL_EVALUATION_METRICS = EVALUATION_METRIC_GROUPS.flatMap((g) => g.metrics);

export const DEFAULT_EVALUATION_METRICS = ['helpfulness'];
