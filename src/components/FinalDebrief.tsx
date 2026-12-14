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
import { resolveCertificateConfig } from '../data/certificateDefaults';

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

const CANVAS_FONT_SIZES: Record<CertificateFieldPlacement['fontSize'], string> = {
  sm: '500 22px sans-serif',
  md: '700 28px sans-serif',
  lg: '700 34px sans-serif',
  xl: '700 52px sans-serif',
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
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 6;
      ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.strokeRect(52, 52, canvas.width - 104, canvas.height - 104);

      ctx.fillStyle = '#2563EB';
      ctx.fillRect(620, 96, 160, 5);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#2563EB';
      ctx.font = '600 20px sans-serif';
      ctx.fillText(cert.subtitleText.toUpperCase(), 700, 145);

      ctx.fillStyle = '#0F172A';
      ctx.font = '700 54px sans-serif';
      ctx.fillText(cert.titleText, 700, 220);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    cert.fields
      .filter((f) => f.enabled)
      .forEach((field) => {
        ctx.fillStyle = field.color || '#0F172A';
        ctx.font = CANVAS_FONT_SIZES[field.fontSize];
        const xPx = (field.x / 100) * canvas.width;
        const yPx = (field.y / 100) * canvas.height;
        ctx.fillText(getFieldValue(field.key), xPx, yPx, canvas.width * 0.85);
      });

    const link = document.createElement('a');
    link.download = `certificate-${run.playerName.toLowerCase().replace(/\s+/g, '-')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  if (!cert.enabled) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center space-y-6 shadow-sm">
          <div className="w-12 h-12 rounded-full bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center mx-auto">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-blue-600 uppercase tracking-wider">
              Scenario Complete
            </p>
            <h1 className="text-2xl font-semibold text-slate-900 mt-1">
              {run.scenarioTopic}
            </h1>
            <p className="text-sm text-slate-600 mt-1">{run.endingTitle}</p>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">Total Points</div>
              <div className="text-2xl font-mono font-bold text-slate-900 mt-1">
                {run.totalPoints}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">Correct Answers</div>
              <div className="text-2xl font-mono font-bold text-emerald-700 mt-1">
                {run.correctCount} / {run.totalDecisions}
              </div>
            </div>
          </div>

          {isParticipantMode ? (
            <p className="text-xs text-slate-500 pt-2">
              Your score has been recorded. You may now close this page.
            </p>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                <ArrowLeft className="w-4 h-4" />
                {backLabel}
              </button>
              <button
                type="button"
                onClick={onReplay}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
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
      {/* Top Action Bar (Mobile-friendly stack, guests have NO home/back button) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {!isParticipantMode ? (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {backLabel}
          </button>
        ) : (
          <div className="text-xs font-medium text-slate-600 text-center sm:text-left">
            Score recorded. Save or print your certificate below.
          </div>
        )}

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadCertificatePng}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium text-white sm:text-slate-700 bg-blue-600 sm:bg-white border border-blue-600 sm:border-slate-200 rounded-lg hover:bg-blue-700 sm:hover:bg-slate-50 transition-colors"
          >
            <Download className="w-4 h-4" />
            Download
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <Printer className="w-4 h-4" />
            Print
          </button>
          {!isParticipantMode && (
            <button
              type="button"
              onClick={onReplay}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again
            </button>
          )}
        </div>
      </div>

      {/* PROPORTIONAL CONTAINER-QUERY CERTIFICATE VIEW (Perfect on Phone & Desktop) */}
      <section
        style={{ containerType: 'inline-size' }}
        className="relative w-full aspect-[1400/960] bg-white border-2 border-slate-800 rounded-xl overflow-hidden shadow-sm"
      >
        {cert.templateImageUrl ? (
          <img
            src={cert.templateImageUrl}
            alt="Certificate of completion"
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-[2.6%] border border-slate-300 rounded-lg flex flex-col items-center pt-[5.5%] pointer-events-none px-[6%]">
            <div className="w-[10%] h-[4px] bg-blue-600 rounded-full mb-[2.2%]" />
            <p
              style={{ fontSize: 'clamp(7px, 1.35cqw, 18px)' }}
              className="font-semibold tracking-widest uppercase text-blue-600 text-center leading-tight"
            >
              {cert.subtitleText}
            </p>
            <h1
              style={{ fontSize: 'clamp(14px, 3.6cqw, 48px)' }}
              className="font-semibold tracking-tight text-slate-900 mt-[1%] text-center leading-tight"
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
              style={{
                left: `${field.x}%`,
                top: `${field.y}%`,
                transform: 'translate(-50%, -50%)',
                color: field.color,
                fontSize: FIELD_FONT_SIZES[field.fontSize],
                fontWeight: FIELD_FONT_WEIGHTS[field.fontSize],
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
