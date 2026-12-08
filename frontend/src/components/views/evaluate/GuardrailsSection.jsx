import { useState } from 'react';
import {
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  HARM_CATEGORIES,
  FILTER_STRENGTHS,
  PII_ENTITY_OPTIONS,
  getActiveGuardrailProtections,
} from '../../../data/guardrailsConfig';

function PolicyAccordion({
  id,
  title,
  description,
  enabled,
  isOpen,
  onToggleOpen,
  onToggleEnabled,
  badgeText,
  children,
}) {
  return (
    <div className="rounded-xl border border-[#EEF0F6] bg-white overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onToggleOpen}
          className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded"
        >
          {isOpen ? (
            <ChevronDown className="w-4 h-4 text-[#2563EB] shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-900">{title}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  enabled
                    ? 'bg-[#EFF6FF] text-[#2563EB]'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {enabled ? badgeText || 'Active' : 'Off'}
              </span>
            </div>
          </div>
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={`Toggle ${title}`}
          onClick={() => onToggleEnabled(!enabled)}
          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
            enabled ? 'bg-[#2563EB]' : 'bg-slate-200'
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
              enabled ? 'translate-x-4.5' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {isOpen && (
        <div className="px-4 pb-4 pt-3 border-t border-[#F1F3F9] space-y-3 bg-[#FAFBFE]">
          <p className="text-[11px] text-slate-500 leading-relaxed">{description}</p>
          <div className={enabled ? '' : 'opacity-55 pointer-events-none select-none'}>
            {children}
          </div>
        </div>
      )}
    </div>
  );
}

export default function GuardrailsSection({ config, onChange }) {
  const [openPolicies, setOpenPolicies] = useState({
    contentFilters: false,
    deniedTopics: false,
    wordFilters: false,
    sensitiveInfo: false,
    contextualGrounding: false,
  });

  const [newWord, setNewWord] = useState('');

  const toggleOpen = (key) => {
    setOpenPolicies((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const activeProtections = getActiveGuardrailProtections(config);

  const updatePolicy = (policyKey, updater) => {
    const prevPolicy = config[policyKey];
    const nextPolicy =
      typeof updater === 'function' ? updater(prevPolicy) : { ...prevPolicy, ...updater };
    onChange({
      ...config,
      [policyKey]: nextPolicy,
    });
  };

  const handleTogglePolicyEnabled = (policyKey, nextVal) => {
    updatePolicy(policyKey, { enabled: nextVal });
    if (nextVal && !openPolicies[policyKey]) {
      setOpenPolicies((prev) => ({ ...prev, [policyKey]: true }));
    }
  };

  return (
    <div className="p-4 sm:p-5 rounded-xl bg-[#F7F8FC] border border-[#EEF0F6] space-y-4">
      {/* Header & Global Enable / Disable */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-[#2563EB] shrink-0" />
          <div>
            <span className="text-xs font-bold text-slate-800 block">Guardrails</span>
            <span className="text-[11px] text-slate-500">
              Apply safety, privacy, and grounding policies to prompts and model responses.
            </span>
          </div>
        </div>

        <div className="flex gap-2" role="group" aria-label="Guardrails">
          {[true, false].map((flag) => (
            <button
              key={String(flag)}
              type="button"
              aria-pressed={config.enabled === flag}
              onClick={() => onChange({ ...config, enabled: flag })}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                config.enabled === flag
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-white text-slate-600 border border-[#EEF0F6]'
              }`}
            >
              {flag ? 'Enabled' : 'Disabled'}
            </button>
          ))}
        </div>
      </div>

      {/* Summary of Actually Enabled Protections */}
      <div className="px-3.5 py-2.5 rounded-lg bg-white border border-[#EEF0F6] text-[11px]">
        {!config.enabled ? (
          <span className="text-slate-500">
            Guardrails disabled — no guardrail filters will run during this evaluation.
          </span>
        ) : activeProtections.length === 0 ? (
          <span className="text-amber-700 font-medium">
            Guardrails enabled, but no policies are currently turned on.
          </span>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-slate-600 mr-1">Active protections:</span>
            {activeProtections.map((item) => (
              <span
                key={item.id}
                className="px-2 py-0.5 rounded-full bg-[#EFF6FF] border border-[#2563EB]/20 text-[#2563EB] font-semibold"
              >
                {item.label}: {item.detail}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Optional Policy Sections (Collapsed Until Opened) */}
      {config.enabled && (
        <div className="space-y-2.5">
          {/* 1. Content filters */}
          <PolicyAccordion
            id="contentFilters"
            title="Content filters"
            description="Block or reduce harmful content across categories and detect prompt attacks."
            enabled={config.contentFilters.enabled}
            isOpen={openPolicies.contentFilters}
            onToggleOpen={() => toggleOpen('contentFilters')}
            onToggleEnabled={(v) => handleTogglePolicyEnabled('contentFilters', v)}
            badgeText={
              activeProtections.find((p) => p.id === 'contentFilters')?.detail || 'No filters active'
            }
          >
            <div className="space-y-3">
              <div className="grid sm:grid-cols-3 gap-2.5">
                {HARM_CATEGORIES.map((cat) => (
                  <div key={cat.id}>
                    <label
                      htmlFor={`gr-cat-${cat.id}`}
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      {cat.label}
                    </label>
                    <select
                      id={`gr-cat-${cat.id}`}
                      value={config.contentFilters.categories[cat.id]}
                      onChange={(e) =>
                        updatePolicy('contentFilters', (prev) => ({
                          ...prev,
                          categories: { ...prev.categories, [cat.id]: e.target.value },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#EEF0F6] bg-white text-xs font-semibold outline-none focus:border-[#2563EB]"
                    >
                      {FILTER_STRENGTHS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}

                <div>
                  <label
                    htmlFor="gr-prompt-attacks"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Prompt attacks
                  </label>
                  <select
                    id="gr-prompt-attacks"
                    value={config.contentFilters.promptAttacks}
                    onChange={(e) =>
                      updatePolicy('contentFilters', { promptAttacks: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#EEF0F6] bg-white text-xs font-semibold outline-none focus:border-[#2563EB]"
                  >
                    {FILTER_STRENGTHS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </PolicyAccordion>

          {/* 2. Denied topics */}
          <PolicyAccordion
            id="deniedTopics"
            title="Denied topics"
            description="Define restricted subjects that models should decline to answer."
            enabled={config.deniedTopics.enabled}
            isOpen={openPolicies.deniedTopics}
            onToggleOpen={() => toggleOpen('deniedTopics')}
            onToggleEnabled={(v) => handleTogglePolicyEnabled('deniedTopics', v)}
            badgeText={`${config.deniedTopics.topics.filter((t) => t.name.trim()).length} topic(s)`}
          >
            <div className="space-y-2.5">
              {config.deniedTopics.topics.map((topic, idx) => (
                <div
                  key={topic.id}
                  className="grid sm:grid-cols-12 gap-2 items-start p-2.5 rounded-lg bg-white border border-[#EEF0F6]"
                >
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      aria-label={`Denied topic ${idx + 1} name`}
                      value={topic.name}
                      placeholder="Topic name"
                      onChange={(e) =>
                        updatePolicy('deniedTopics', (prev) => ({
                          ...prev,
                          topics: prev.topics.map((t) =>
                            t.id === topic.id ? { ...t, name: e.target.value } : t
                          ),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#EEF0F6] text-xs outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div className="sm:col-span-7">
                    <input
                      type="text"
                      aria-label={`Denied topic ${idx + 1} definition`}
                      value={topic.definition}
                      placeholder="Short description of what to block"
                      onChange={(e) =>
                        updatePolicy('deniedTopics', (prev) => ({
                          ...prev,
                          topics: prev.topics.map((t) =>
                            t.id === topic.id ? { ...t, definition: e.target.value } : t
                          ),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#EEF0F6] text-xs outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      aria-label={`Remove topic ${topic.name || idx + 1}`}
                      onClick={() =>
                        updatePolicy('deniedTopics', (prev) => ({
                          ...prev,
                          topics: prev.topics.filter((t) => t.id !== topic.id),
                        }))
                      }
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() =>
                  updatePolicy('deniedTopics', (prev) => ({
                    ...prev,
                    topics: [
                      ...prev.topics,
                      {
                        id: `topic-${Date.now()}`,
                        name: '',
                        definition: '',
                      },
                    ],
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#EEF0F6] bg-white hover:bg-slate-50 text-xs font-semibold text-[#2563EB] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add topic
              </button>
            </div>
          </PolicyAccordion>

          {/* 3. Word filters */}
          <PolicyAccordion
            id="wordFilters"
            title="Word filters"
            description="Block profanity and specific custom words or phrases."
            enabled={config.wordFilters.enabled}
            isOpen={openPolicies.wordFilters}
            onToggleOpen={() => toggleOpen('wordFilters')}
            onToggleEnabled={(v) => handleTogglePolicyEnabled('wordFilters', v)}
            badgeText={
              activeProtections.find((p) => p.id === 'wordFilters')?.detail || 'No words active'
            }
          >
            <div className="space-y-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.wordFilters.profanity}
                  onChange={(e) =>
                    updatePolicy('wordFilters', { profanity: e.target.checked })
                  }
                  className="w-4 h-4 rounded accent-[#2563EB] cursor-pointer"
                />
                Block profanity list
              </label>

              <div className="flex flex-wrap gap-2">
                {config.wordFilters.words.map((word, idx) => (
                  <span
                    key={`${word}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#EEF0F6] text-xs font-medium text-slate-700"
                  >
                    {word}
                    <button
                      type="button"
                      aria-label={`Remove blocked word ${word}`}
                      onClick={() =>
                        updatePolicy('wordFilters', (prev) => ({
                          ...prev,
                          words: prev.words.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newWord}
                  onChange={(e) => setNewWord(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newWord.trim()) {
                      e.preventDefault();
                      updatePolicy('wordFilters', (prev) => ({
                        ...prev,
                        words: [...prev.words, newWord.trim()],
                      }));
                      setNewWord('');
                    }
                  }}
                  placeholder="Add blocked word or phrase"
                  aria-label="Add blocked word or phrase"
                  className="flex-1 px-3 py-1.5 rounded-lg border border-[#EEF0F6] bg-white text-xs outline-none focus:border-[#2563EB]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newWord.trim()) return;
                    updatePolicy('wordFilters', (prev) => ({
                      ...prev,
                      words: [...prev.words, newWord.trim()],
                    }));
                    setNewWord('');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#EEF0F6] bg-white hover:bg-slate-50 text-xs font-semibold text-[#2563EB] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </div>
          </PolicyAccordion>

          {/* 4. Sensitive information filters */}
          <PolicyAccordion
            id="sensitiveInfo"
            title="Sensitive information filters"
            description="Detect PII such as emails or IDs and choose whether to block or mask them."
            enabled={config.sensitiveInfo.enabled}
            isOpen={openPolicies.sensitiveInfo}
            onToggleOpen={() => toggleOpen('sensitiveInfo')}
            onToggleEnabled={(v) => handleTogglePolicyEnabled('sensitiveInfo', v)}
            badgeText={`${config.sensitiveInfo.piiRules.length} rule(s)`}
          >
            <div className="space-y-2.5">
              {config.sensitiveInfo.piiRules.map((rule, idx) => (
                <div
                  key={rule.id}
                  className="grid sm:grid-cols-12 gap-2 items-center p-2.5 rounded-lg bg-white border border-[#EEF0F6]"
                >
                  <div className="sm:col-span-7">
                    <select
                      aria-label={`PII entity type ${idx + 1}`}
                      value={rule.entity}
                      onChange={(e) =>
                        updatePolicy('sensitiveInfo', (prev) => ({
                          ...prev,
                          piiRules: prev.piiRules.map((r) =>
                            r.id === rule.id ? { ...r, entity: e.target.value } : r
                          ),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#EEF0F6] bg-white text-xs font-semibold outline-none focus:border-[#2563EB]"
                    >
                      {PII_ENTITY_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <select
                      aria-label={`Action for ${rule.entity}`}
                      value={rule.action}
                      onChange={(e) =>
                        updatePolicy('sensitiveInfo', (prev) => ({
                          ...prev,
                          piiRules: prev.piiRules.map((r) =>
                            r.id === rule.id ? { ...r, action: e.target.value } : r
                          ),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#EEF0F6] bg-white text-xs font-semibold outline-none focus:border-[#2563EB]"
                    >
                      <option value="Mask">Mask</option>
                      <option value="Block">Block</option>
                    </select>
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      aria-label={`Remove ${rule.entity} rule`}
                      onClick={() =>
                        updatePolicy('sensitiveInfo', (prev) => ({
                          ...prev,
                          piiRules: prev.piiRules.filter((r) => r.id !== rule.id),
                        }))
                      }
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() =>
                  updatePolicy('sensitiveInfo', (prev) => ({
                    ...prev,
                    piiRules: [
                      ...prev.piiRules,
                      {
                        id: `pii-${Date.now()}`,
                        entity: PII_ENTITY_OPTIONS[0],
                        action: 'Mask',
                      },
                    ],
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#EEF0F6] bg-white hover:bg-slate-50 text-xs font-semibold text-[#2563EB] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add sensitive info rule
              </button>
            </div>
          </PolicyAccordion>

          {/* 5. Contextual grounding checks */}
          <PolicyAccordion
            id="contextualGrounding"
            title="Contextual grounding checks"
            description="Check whether model answers stay faithful to the source context and address the question."
            enabled={config.contextualGrounding.enabled}
            isOpen={openPolicies.contextualGrounding}
            onToggleOpen={() => toggleOpen('contextualGrounding')}
            onToggleEnabled={(v) => handleTogglePolicyEnabled('contextualGrounding', v)}
            badgeText={
              config.contextualGrounding.enabled
                ? `≥ ${Number(config.contextualGrounding.groundingThreshold ?? 0.7).toFixed(2)}`
                : 'Off'
            }
          >
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                  <label htmlFor="gr-grounding-threshold">Grounding threshold</label>
                  <span className="font-mono text-[#2563EB]">
                    {Number(config.contextualGrounding.groundingThreshold ?? 0.7).toFixed(2)}
                  </span>
                </div>
                <input
                  id="gr-grounding-threshold"
                  type="range"
                  min={0}
                  max={0.99}
                  step={0.05}
                  value={config.contextualGrounding.groundingThreshold}
                  onChange={(e) =>
                    updatePolicy('contextualGrounding', {
                      groundingThreshold: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#2563EB] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                  <label htmlFor="gr-relevance-threshold">Relevance threshold</label>
                  <span className="font-mono text-[#2563EB]">
                    {Number(config.contextualGrounding.relevanceThreshold ?? 0.7).toFixed(2)}
                  </span>
                </div>
                <input
                  id="gr-relevance-threshold"
                  type="range"
                  min={0}
                  max={0.99}
                  step={0.05}
                  value={config.contextualGrounding.relevanceThreshold}
                  onChange={(e) =>
                    updatePolicy('contextualGrounding', {
                      relevanceThreshold: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#2563EB] cursor-pointer"
                />
              </div>
            </div>
          </PolicyAccordion>
        </div>
      )}
    </div>
  );
}
