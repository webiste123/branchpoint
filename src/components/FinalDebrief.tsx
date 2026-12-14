import React from 'react';
import {
  RotateCcw,
  ArrowLeft,
  Printer,
  Download,
  Award,
} from 'lucide-react';
import type {
  CompletedRun,
  Scenario,
  CertificateFieldKey,
  CertificateFieldPlacement,
} from '../types/scenario';
import {
  resolveCertificateConfig,
  resolveCertificateFontCss,
  resolveCertificateCanvasFont,
  hasArabicText,
} from '../data/certificateDefaults';

interface FinalDebriefProps {
  run: CompletedRun;
  scenario?: Scenario;
  onReplay: () => void;
  onBack: () => void;
  backLabel?: string;
  isParticipantMode?: boolean;
}

const FIELD_FONT_SIZES: Record<CertificateFieldPlacement['fontSize'], string> = {
  sm: 'clamp(10px, 1.55cqw, 22px)',
  md: 'clamp(11px, 2.0cqw, 28px)',
  lg: 'clamp(13px, 2.55cqw, 36px)',
  xl: 'clamp(16px, 3.85cqw, 54px)',
};

const FIELD_FONT_WEIGHTS: Record<CertificateFieldPlacement['fontSize'], number> = {
  sm: 500,
  md: 600,
  lg: 700,
  xl: 700,
};

const CANVAS_PIXEL_SIZE: Record<CertificateFieldPlacement['fontSize'], { weight: string; px: number }> = {
  sm: { weight: '500', px: 22 },
  md: { weight: '700', px: 28 },
  lg: { weight: '700', px: 34 },
  xl: { weight: '700', px: 52 },
};

export const FinalDebrief: React.FC<FinalDebriefProps> = ({
  run,
  scenario,
  onReplay,
  onBack,
  backLabel = 'Back to Scenarios',
  isParticipantMode = false,
}) => {
  const accuracy =
    run.totalDecisions > 0
      ? Math.round((run.correctCount / run.totalDecisions) * 100)
      : 0;

  const completedDate = new Date(run.completedAt).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const cert = resolveCertificateConfig(scenario?.certificate);

  const getFieldValue = (key: CertificateFieldKey): string => {
    switch (key) {
      case 'playerName':
        return run.playerName;
      case 'scenarioTopic':
        return run.scenarioTopic;
      case 'endingTitle':
        return run.endingTitle;
      case 'totalPoints':
        return `${run.totalPoints} / ${run.maxPossiblePoints} pts`;
      case 'correctAnswers':
        return `${run.correctCount} / ${run.totalDecisions} Correct`;
      case 'accuracy':
        return `${accuracy}% Accuracy`;
      case 'completedDate':
        return completedDate;
    }
  };

  const handleDownloadCertificatePng = async () => {
    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
    } catch {}

    const canvas = document.createElement('canvas');
    canvas.width = 1400;
    canvas.height = 960;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (cert.templateImageUrl) {
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve();
        };
        img.onerror = () => resolve();
        img.src = cert.templateImageUrl!;
      });
    } else {
      ctx.strokeStyle = '#46178F';
      ctx.lineWidth = 8;
      ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

      ctx.strokeStyle = '#DDD6FE';
      ctx.lineWidth = 3;
      ctx.strokeRect(52, 52, canvas.width - 104, canvas.height - 104);

      ctx.fillStyle = '#46178F';
      ctx.fillRect(620, 96, 160, 5);

      const titleFont = resolveCertificateCanvasFont(cert.titleFontFamily);

      ctx.textAlign = 'center';
      ctx.direction = hasArabicText(cert.subtitleText) ? 'rtl' : 'ltr';
      ctx.fillStyle = '#46178F';
      ctx.font = `600 20px ${titleFont}`;
      ctx.fillText(cert.subtitleText, 700, 145);

      ctx.direction = hasArabicText(cert.titleText) ? 'rtl' : 'ltr';
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 54px ${titleFont}`;
      ctx.fillText(cert.titleText, 700, 220);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    cert.fields
      .filter((f) => f.enabled)
      .forEach((field) => {
        const val = getFieldValue(field.key);
        const sizeCfg = CANVAS_PIXEL_SIZE[field.fontSize];
        const fontFamily = resolveCertificateCanvasFont(field.fontFamily);
        ctx.direction = hasArabicText(val) ? 'rtl' : 'ltr';
        ctx.fillStyle = field.color || '#0F172A';
        ctx.font = `${sizeCfg.weight} ${sizeCfg.px}px ${fontFamily}`;
        const xPx = (field.x / 100) * canvas.width;
        const yPx = (field.y / 100) * canvas.height;
        ctx.fillText(val, xPx, yPx, canvas.width * 0.85);
      });

    const link = document.createElement('a');
    link.download = `certificate-${run.playerName.toLowerCase().replace(/\s+/g, '-')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  if (!cert.enabled) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="bg-white border-2 border-purple-100 rounded-3xl p-6 sm:p-8 text-center space-y-6 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-purple-100 text-[#46178F] flex items-center justify-center mx-auto">
            <Award className="w-7 h-7" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-[#46178F] uppercase tracking-wider">
              Scenario Complete
            </p>
            <h1 dir="auto" className="text-2xl font-bold text-slate-900 mt-1 font-display">
              {run.scenarioTopic}
            </h1>
            <p dir="auto" className="text-sm font-medium text-slate-600 mt-1">
              {run.endingTitle}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-2xl bg-[#F7F5FF] border border-purple-200">
              <div className="text-xs font-bold text-slate-500">Total Points</div>
              <div className="text-2xl font-mono font-bold text-[#46178F] mt-1">
                {run.totalPoints}
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
              <div className="text-xs font-bold text-emerald-700">Correct Answers</div>
              <div className="text-2xl font-mono font-bold text-[#26890C] mt-1">
                {run.correctCount} / {run.totalDecisions}
              </div>
            </div>
          </div>

          {isParticipantMode ? (
            <p className="text-xs font-semibold text-slate-500 pt-2">
              Your score has been recorded. You may now close this page.
            </p>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-slate-700 bg-white border-2 border-purple-200 rounded-xl hover:bg-purple-50"
              >
                <ArrowLeft className="w-4 h-4" />
                {backLabel}
              </button>
              <button
                type="button"
                onClick={onReplay}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-extrabold text-white bg-[#46178F] hover:bg-[#5c23b5] border-b-4 border-[#2b0b5e] rounded-xl"
              >
                <RotateCcw className="w-4 h-4" />
                Play Again
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-6 sm:py-10 space-y-5">
      {/* Top Action Bar */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {!isParticipantMode ? (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-slate-700 bg-white border-2 border-purple-200 rounded-xl hover:bg-purple-50 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {backLabel}
          </button>
        ) : (
          <div className="text-xs font-bold text-[#46178F] text-center sm:text-left">
            Score recorded! Save or print your certificate below.
          </div>
        )}

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadCertificatePng}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-white sm:text-[#46178F] bg-[#46178F] sm:bg-white border-2 border-[#46178F] sm:border-purple-200 rounded-xl hover:bg-[#5c23b5] sm:hover:bg-purple-50 transition-colors"
          >
            <Download className="w-4 h-4" />
            Download
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-700 bg-white border-2 border-purple-200 rounded-xl hover:bg-purple-50 transition-colors"
          >
            <Printer className="w-4 h-4" />
            Print
          </button>
          {!isParticipantMode && (
            <button
              type="button"
              onClick={onReplay}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-extrabold text-white bg-[#26890C] hover:bg-[#1f7209] border-b-4 border-[#155205] rounded-xl transition-all"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again
            </button>
          )}
        </div>
      </div>

      {/* PROPORTIONAL CONTAINER-QUERY CERTIFICATE VIEW (Phone & Desktop, Latin & Arabic) */}
      <section
        style={{ containerType: 'inline-size' }}
        className="relative w-full aspect-[1400/960] bg-white border-2 border-[#46178F] rounded-2xl overflow-hidden shadow-sm"
      >
        {cert.templateImageUrl ? (
          <img
            src={cert.templateImageUrl}
            alt="Certificate of completion"
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-[2.6%] border-2 border-purple-200 rounded-xl flex flex-col items-center pt-[5.5%] pointer-events-none px-[6%]">
            <div className="w-[10%] h-[4px] bg-[#46178F] rounded-full mb-[2.2%]" />
            <p
              dir="auto"
              style={{
                fontSize: 'clamp(7px, 1.35cqw, 18px)',
                fontFamily: resolveCertificateFontCss(cert.titleFontFamily),
              }}
              className="font-semibold tracking-wider uppercase text-[#46178F] text-center leading-tight"
            >
              {cert.subtitleText}
            </p>
            <h1
              dir="auto"
              style={{
                fontSize: 'clamp(14px, 3.6cqw, 48px)',
                fontFamily: resolveCertificateFontCss(cert.titleFontFamily),
              }}
              className="font-bold tracking-tight text-slate-900 mt-[1%] text-center leading-tight"
            >
              {cert.titleText}
            </h1>
          </div>
        )}

        {cert.fields
          .filter((f) => f.enabled)
          .map((field) => (
            <div
              key={field.key}
              dir="auto"
              style={{
                left: `${field.x}%`,
                top: `${field.y}%`,
                transform: 'translate(-50%, -50%)',
                color: field.color,
                fontSize: FIELD_FONT_SIZES[field.fontSize],
                fontWeight: FIELD_FONT_WEIGHTS[field.fontSize],
                fontFamily: resolveCertificateFontCss(field.fontFamily),
              }}
              className="absolute text-center max-w-[86%] leading-tight [overflow-wrap:anywhere] px-1"
            >
              {getFieldValue(field.key)}
            </div>
          ))}
      </section>
    </div>
  );
};
