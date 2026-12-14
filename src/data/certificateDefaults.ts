import type { CertificateConfig, CertificateFieldPlacement } from '../types/scenario';

export interface CertificateFontOption {
  id: string;
  label: string;
  cssFamily: string;
  canvasFamily: string;
  isArabic?: boolean;
  sample: string;
}

export const CERTIFICATE_FONT_OPTIONS: CertificateFontOption[] = [
  {
    id: 'playfair',
    label: 'Playfair Serif (Classic)',
    cssFamily: '"Playfair Display", Georgia, serif',
    canvasFamily: '"Playfair Display", Georgia, serif',
    sample: 'Certificate',
  },
  {
    id: 'fredoka',
    label: 'Fredoka (Playful)',
    cssFamily: '"Fredoka", "Nunito", sans-serif',
    canvasFamily: '"Fredoka", sans-serif',
    sample: 'Certificate',
  },
  {
    id: 'nunito',
    label: 'Nunito (Modern Rounded)',
    cssFamily: '"Nunito", system-ui, sans-serif',
    canvasFamily: '"Nunito", sans-serif',
    sample: 'Certificate',
  },
  {
    id: 'cormorant',
    label: 'Cormorant Garamond (Formal)',
    cssFamily: '"Cormorant Garamond", Georgia, serif',
    canvasFamily: '"Cormorant Garamond", Georgia, serif',
    sample: 'Certificate',
  },
  {
    id: 'great_vibes',
    label: 'Great Vibes (Calligraphy Script)',
    cssFamily: '"Great Vibes", cursive',
    canvasFamily: '"Great Vibes", cursive',
    sample: 'Jordan Lee',
  },
  {
    id: 'cairo',
    label: 'Cairo (Arabic & English)',
    cssFamily: '"Cairo", "Nunito", sans-serif',
    canvasFamily: '"Cairo", sans-serif',
    isArabic: true,
    sample: 'شهادة إتمام',
  },
  {
    id: 'amiri',
    label: 'Amiri (Arabic Classic Naskh)',
    cssFamily: '"Amiri", Georgia, serif',
    canvasFamily: '"Amiri", serif',
    isArabic: true,
    sample: 'شهادة تقدير',
  },
  {
    id: 'tajawal',
    label: 'Tajawal (Arabic Modern Clean)',
    cssFamily: '"Tajawal", "Nunito", sans-serif',
    canvasFamily: '"Tajawal", sans-serif',
    isArabic: true,
    sample: 'شهادة إنجاز',
  },
  {
    id: 'reem_kufi',
    label: 'Reem Kufi (Arabic Display)',
    cssFamily: '"Reem Kufi", "Cairo", sans-serif',
    canvasFamily: '"Reem Kufi", sans-serif',
    isArabic: true,
    sample: 'مبارك التميز',
  },
];

export function resolveCertificateFontCss(fontId?: string): string {
  const found = CERTIFICATE_FONT_OPTIONS.find((f) => f.id === fontId);
  return found ? found.cssFamily : CERTIFICATE_FONT_OPTIONS[0].cssFamily;
}

export function resolveCertificateCanvasFont(fontId?: string): string {
  const found = CERTIFICATE_FONT_OPTIONS.find((f) => f.id === fontId);
  return found ? found.canvasFamily : CERTIFICATE_FONT_OPTIONS[0].canvasFamily;
}

export function hasArabicText(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

export const DEFAULT_CERTIFICATE_FIELDS: CertificateFieldPlacement[] = [
  {
    key: 'playerName',
    label: 'Player Name',
    enabled: true,
    x: 50,
    y: 41,
    fontSize: 'xl',
    fontFamily: 'playfair',
    color: '#0F172A',
  },
  {
    key: 'scenarioTopic',
    label: 'Scenario Topic',
    enabled: true,
    x: 50,
    y: 55,
    fontSize: 'lg',
    fontFamily: 'nunito',
    color: '#1E293B',
  },
  {
    key: 'endingTitle',
    label: 'Outcome Reached',
    enabled: true,
    x: 50,
    y: 63,
    fontSize: 'sm',
    fontFamily: 'nunito',
    color: '#46178F',
  },
  {
    key: 'totalPoints',
    label: 'Total Points',
    enabled: true,
    x: 26,
    y: 77,
    fontSize: 'md',
    fontFamily: 'fredoka',
    color: '#0F172A',
  },
  {
    key: 'correctAnswers',
    label: 'Correct Answers',
    enabled: true,
    x: 50,
    y: 77,
    fontSize: 'md',
    fontFamily: 'fredoka',
    color: '#047857',
  },
  {
    key: 'accuracy',
    label: 'Accuracy',
    enabled: true,
    x: 74,
    y: 77,
    fontSize: 'md',
    fontFamily: 'fredoka',
    color: '#0F172A',
  },
  {
    key: 'completedDate',
    label: 'Completion Date',
    enabled: true,
    x: 50,
    y: 89,
    fontSize: 'sm',
    fontFamily: 'nunito',
    color: '#64748B',
  },
];

export const DEFAULT_CERTIFICATE_CONFIG: CertificateConfig = {
  enabled: true,
  titleText: 'Certificate of Completion',
  subtitleText: 'Professional Development Simulation',
  titleFontFamily: 'playfair',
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
  const mergedFields = DEFAULT_CERTIFICATE_FIELDS.map((def) => {
    const existing = existingMap.get(def.key);
    return existing ? { ...def, ...existing } : { ...def };
  });
  return {
    enabled: cfg.enabled ?? true,
    templateImageUrl: cfg.templateImageUrl,
    titleText: cfg.titleText ?? DEFAULT_CERTIFICATE_CONFIG.titleText,
    subtitleText: cfg.subtitleText ?? DEFAULT_CERTIFICATE_CONFIG.subtitleText,
    titleFontFamily: cfg.titleFontFamily || DEFAULT_CERTIFICATE_CONFIG.titleFontFamily,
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

export const EXPRESSION_UPLOAD_SLOTS: {
  key: 'neutral' | 'happy' | 'determined' | 'concerned' | 'surprised' | 'frustrated';
  label: string;
}[] = [
  { key: 'neutral', label: 'Neutral' },
  { key: 'happy', label: 'Happy / Warm' },
  { key: 'determined', label: 'Determined' },
  { key: 'concerned', label: 'Concerned' },
  { key: 'surprised', label: 'Surprised' },
  { key: 'frustrated', label: 'Frustrated' },
];
