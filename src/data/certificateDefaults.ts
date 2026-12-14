import type { CertificateConfig, CertificateFieldPlacement } from '../types/scenario';

export const DEFAULT_CERTIFICATE_FIELDS: CertificateFieldPlacement[] = [
  {
    key: 'playerName',
    label: 'Player Name',
    enabled: true,
    x: 50,
    y: 41,
    fontSize: 'xl',
    color: '#0F172A',
  },
  {
    key: 'scenarioTopic',
    label: 'Scenario Topic',
    enabled: true,
    x: 50,
    y: 55,
    fontSize: 'lg',
    color: '#1E293B',
  },
  {
    key: 'endingTitle',
    label: 'Outcome Reached',
    enabled: true,
    x: 50,
    y: 63,
    fontSize: 'sm',
    color: '#1D4ED8',
  },
  {
    key: 'totalPoints',
    label: 'Total Points',
    enabled: true,
    x: 26,
    y: 77,
    fontSize: 'md',
    color: '#0F172A',
  },
  {
    key: 'correctAnswers',
    label: 'Correct Answers',
    enabled: true,
    x: 50,
    y: 77,
    fontSize: 'md',
    color: '#047857',
  },
  {
    key: 'accuracy',
    label: 'Accuracy',
    enabled: true,
    x: 74,
    y: 77,
    fontSize: 'md',
    color: '#0F172A',
  },
  {
    key: 'completedDate',
    label: 'Completion Date',
    enabled: true,
    x: 50,
    y: 89,
    fontSize: 'sm',
    color: '#64748B',
  },
];

export const DEFAULT_CERTIFICATE_CONFIG: CertificateConfig = {
  enabled: true,
  titleText: 'Certificate of Completion',
  subtitleText: 'Professional Development Simulation',
  fields: DEFAULT_CERTIFICATE_FIELDS.map((f) => ({ ...f })),
};

export function resolveCertificateConfig(cfg?: CertificateConfig): CertificateConfig {
  if (!cfg) {
    return {
      ...DEFAULT_CERTIFICATE_CONFIG,
      fields: DEFAULT_CERTIFICATE_FIELDS.map((f) => ({ ...f })),
    };
  }
  const existingMap = new Map(cfg.fields.map((f) => [f.key, f]));
  const mergedFields = DEFAULT_CERTIFICATE_FIELDS.map(
    (def) => existingMap.get(def.key) || { ...def }
  );
  return {
    enabled: cfg.enabled ?? true,
    templateImageUrl: cfg.templateImageUrl,
    titleText: cfg.titleText ?? DEFAULT_CERTIFICATE_CONFIG.titleText,
    subtitleText: cfg.subtitleText ?? DEFAULT_CERTIFICATE_CONFIG.subtitleText,
    fields: mergedFields,
  };
}

export const DECISION_STYLE_OPTIONS: string[] = [
  'Empathetic',
  'Collaborative',
  'Direct & Clear',
  'Assertive',
  'Coaching / Inquiry',
  'Diplomatic',
  'Analytical',
  'Supportive',
  'Avoidant',
  'Defensive',
  'Directive',
  'Escalating',
];

export const EXPRESSION_UPLOAD_SLOTS: { key: 'neutral' | 'happy' | 'determined' | 'concerned' | 'surprised' | 'frustrated'; label: string }[] = [
  { key: 'neutral', label: 'Neutral' },
  { key: 'happy', label: 'Happy / Warm' },
  { key: 'determined', label: 'Determined' },
  { key: 'concerned', label: 'Concerned' },
  { key: 'surprised', label: 'Surprised' },
  { key: 'frustrated', label: 'Frustrated' },
];
