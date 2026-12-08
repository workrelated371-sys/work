export const HARM_CATEGORIES = [
  { id: 'hate', label: 'Hate' },
  { id: 'insults', label: 'Insults' },
  { id: 'sexual', label: 'Sexual' },
  { id: 'violence', label: 'Violence' },
  { id: 'misconduct', label: 'Misconduct' },
];

export const FILTER_STRENGTHS = ['Off', 'Low', 'Medium', 'High'];

export const PII_ENTITY_OPTIONS = [
  'Email address',
  'Phone number',
  'SSN / Tax ID',
  'Credit card number',
  'IP address',
  'API / Access Key',
];

export function createDefaultGuardrailsConfig() {
  return {
    enabled: true,
    contentFilters: {
      enabled: true,
      categories: {
        hate: 'High',
        insults: 'Medium',
        sexual: 'High',
        violence: 'High',
        misconduct: 'Medium',
      },
      promptAttacks: 'High',
    },
    deniedTopics: {
      enabled: false,
      topics: [
        {
          id: 'topic-1',
          name: 'Unauthorized Financial Advice',
          definition: 'Personalized stock recommendations or tax evasion guidance.',
        },
      ],
    },
    wordFilters: {
      enabled: false,
      profanity: true,
      words: ['confidential-secret', 'internal-only'],
    },
    sensitiveInfo: {
      enabled: false,
      piiRules: [
        { id: 'pii-1', entity: 'Email address', action: 'Mask' },
        { id: 'pii-2', entity: 'SSN / Tax ID', action: 'Block' },
      ],
    },
    contextualGrounding: {
      enabled: false,
      groundingThreshold: 0.7,
      relevanceThreshold: 0.7,
    },
  };
}

/**
 * Computes only the protections that are genuinely active given current settings.
 * Never reports a policy as active unless guardrails AND that policy are enabled
 * with non-empty/non-Off configuration.
 */
export function getActiveGuardrailProtections(config) {
  if (!config?.enabled) return [];
  const active = [];

  if (config.contentFilters?.enabled) {
    const activeCats = Object.values(config.contentFilters.categories || {}).filter(
      (s) => s && s !== 'Off'
    ).length;
    const hasPromptAttack =
      config.contentFilters.promptAttacks && config.contentFilters.promptAttacks !== 'Off';
    if (activeCats > 0 || hasPromptAttack) {
      const parts = [];
      if (activeCats > 0) parts.push(`${activeCats} harm categor${activeCats === 1 ? 'y' : 'ies'}`);
      if (hasPromptAttack) parts.push(`prompt attacks (${config.contentFilters.promptAttacks})`);
      active.push({
        id: 'contentFilters',
        label: 'Content filters',
        detail: parts.join(', '),
      });
    }
  }

  if (config.deniedTopics?.enabled) {
    const validTopics = (config.deniedTopics.topics || []).filter((t) => t.name.trim());
    if (validTopics.length > 0) {
      active.push({
        id: 'deniedTopics',
        label: 'Denied topics',
        detail: `${validTopics.length} topic${validTopics.length === 1 ? '' : 's'}`,
      });
    }
  }

  if (config.wordFilters?.enabled) {
    const validWords = (config.wordFilters.words || []).filter((w) => w.trim());
    if (config.wordFilters.profanity || validWords.length > 0) {
      const parts = [];
      if (config.wordFilters.profanity) parts.push('profanity');
      if (validWords.length > 0) {
        parts.push(`${validWords.length} custom term${validWords.length === 1 ? '' : 's'}`);
      }
      active.push({
        id: 'wordFilters',
        label: 'Word filters',
        detail: parts.join(', '),
      });
    }
  }

  if (config.sensitiveInfo?.enabled) {
    const rules = config.sensitiveInfo.piiRules || [];
    if (rules.length > 0) {
      const blockCount = rules.filter((r) => r.action === 'Block').length;
      const maskCount = rules.filter((r) => r.action === 'Mask').length;
      const parts = [];
      if (blockCount > 0) parts.push(`${blockCount} block`);
      if (maskCount > 0) parts.push(`${maskCount} mask`);
      active.push({
        id: 'sensitiveInfo',
        label: 'Sensitive information',
        detail: parts.join(', '),
      });
    }
  }

  if (config.contextualGrounding?.enabled) {
    const g = Number(config.contextualGrounding.groundingThreshold ?? 0.7).toFixed(2);
    const r = Number(config.contextualGrounding.relevanceThreshold ?? 0.7).toFixed(2);
    active.push({
      id: 'contextualGrounding',
      label: 'Contextual grounding',
      detail: `grounding ≥ ${g}, relevance ≥ ${r}`,
    });
  }

  return active;
}

export function buildEffectiveGuardrailPayload(config) {
  if (!config?.enabled) {
    return { enabled: false, activePolicies: [] };
  }

  const activePolicies = {};

  if (config.contentFilters?.enabled) {
    const categories = Object.fromEntries(
      Object.entries(config.contentFilters.categories || {}).filter(
        ([, val]) => val && val !== 'Off'
      )
    );
    const promptAttacks =
      config.contentFilters.promptAttacks && config.contentFilters.promptAttacks !== 'Off'
        ? config.contentFilters.promptAttacks
        : undefined;
    if (Object.keys(categories).length > 0 || promptAttacks) {
      activePolicies.contentFilters = {
        ...(Object.keys(categories).length > 0 ? { categories } : {}),
        ...(promptAttacks ? { promptAttacks } : {}),
      };
    }
  }

  if (config.deniedTopics?.enabled) {
    const topics = (config.deniedTopics.topics || [])
      .filter((t) => t.name.trim())
      .map((t) => ({ name: t.name.trim(), definition: t.definition.trim() }));
    if (topics.length > 0) {
      activePolicies.deniedTopics = { topics };
    }
  }

  if (config.wordFilters?.enabled) {
    const words = (config.wordFilters.words || []).map((w) => w.trim()).filter(Boolean);
    if (config.wordFilters.profanity || words.length > 0) {
      activePolicies.wordFilters = {
        profanity: Boolean(config.wordFilters.profanity),
        words,
      };
    }
  }

  if (config.sensitiveInfo?.enabled) {
    const piiRules = (config.sensitiveInfo.piiRules || []).map((r) => ({
      entity: r.entity,
      action: r.action,
    }));
    if (piiRules.length > 0) {
      activePolicies.sensitiveInfo = { piiRules };
    }
  }

  if (config.contextualGrounding?.enabled) {
    activePolicies.contextualGrounding = {
      groundingThreshold: Number(config.contextualGrounding.groundingThreshold ?? 0.7),
      relevanceThreshold: Number(config.contextualGrounding.relevanceThreshold ?? 0.7),
    };
  }

  return {
    enabled: true,
    activePolicies,
  };
}
