import React, { useState, useRef } from 'react';
import { Upload, RotateCcw, Award, Move, Type } from 'lucide-react';
import type {
  CertificateConfig,
  CertificateFieldKey,
  CertificateFieldPlacement,
} from '../types/scenario';
import {
  DEFAULT_CERTIFICATE_FIELDS,
  CERTIFICATE_FONT_OPTIONS,
  resolveCertificateConfig,
  resolveCertificateFontCss,
} from '../data/certificateDefaults';
import { resizeImageFileToDataUrl } from '../utils/imageUpload';

interface CertificateDesignerProps {
  config?: CertificateConfig;
  topic: string;
  onChange: (updated: CertificateConfig) => void;
}

const FONT_SIZE_STYLES: Record<
  CertificateFieldPlacement['fontSize'],
  { fontSize: string; fontWeight: number }
> = {
  sm: { fontSize: 'clamp(10px, 1.55cqw, 22px)', fontWeight: 500 },
  md: { fontSize: 'clamp(11px, 2.0cqw, 28px)', fontWeight: 600 },
  lg: { fontSize: 'clamp(13px, 2.55cqw, 36px)', fontWeight: 700 },
  xl: { fontSize: 'clamp(16px, 3.85cqw, 54px)', fontWeight: 700 },
};

const COLOR_SWATCHES = [
  { label: 'Dark Slate', value: '#0F172A' },
  { label: 'Navy', value: '#1E293B' },
  { label: 'Kahoot Purple', value: '#46178F' },
  { label: 'Royal Blue', value: '#1368CE' },
  { label: 'Emerald', value: '#26890C' },
  { label: 'Muted Grey', value: '#64748B' },
  { label: 'Warm Gold', value: '#B45309' },
  { label: 'White', value: '#FFFFFF' },
];

const SAMPLE_PREVIEW_TEXT: Record<CertificateFieldKey, (topic: string) => string> = {
  playerName: () => 'Jordan Lee / سارة',
  scenarioTopic: (t) => t || 'Scenario Topic',
  endingTitle: () => 'Aligned Resolution',
  totalPoints: () => '300 / 300 pts',
  correctAnswers: () => '3 / 3 Correct',
  accuracy: () => '100% Accuracy',
  completedDate: () =>
    new Date().toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }),
};

export const CertificateDesigner: React.FC<CertificateDesignerProps> = ({
  config,
  topic,
  onChange,
}) => {
  const resolved = resolveCertificateConfig(config);
  const [selectedKey, setSelectedKey] = useState<CertificateFieldKey>('playerName');
  const [draggingKey, setDraggingKey] = useState<CertificateFieldKey | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedField =
    resolved.fields.find((f) => f.key === selectedKey) || resolved.fields[0];

  const updateConfig = (patch: Partial<CertificateConfig>) => {
    onChange({ ...resolved, ...patch });
  };

  const updateField = (
    key: CertificateFieldKey,
    patch: Partial<CertificateFieldPlacement>
  ) => {
    updateConfig({
      fields: resolved.fields.map((f) => (f.key === key ? { ...f, ...patch } : f)),
    });
  };

  const handleUploadTemplate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 1400);
      updateConfig({ templateImageUrl: dataUrl, enabled: true });
    } finally {
      e.target.value = '';
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingKey || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(5, Math.min(95, ((e.clientY - rect.top) / rect.height) * 100));
    updateField(draggingKey, {
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
    });
  };

  const stopDrag = () => {
    setDraggingKey(null);
  };

  return (
    <div className="bg-white border-2 border-purple-100 rounded-3xl p-5 sm:p-6 space-y-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-purple-100">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 font-display">
            <Award className="w-5 h-5 text-[#46178F]" />
            Completion Certificate
          </h2>
          <p className="text-xs font-medium text-slate-500 mt-0.5">
            Upload your own template or customize the default layout, pick Latin or Arabic fonts,
            and drag items into place.
          </p>
        </div>

        <label className="inline-flex items-center gap-2.5 cursor-pointer text-xs font-bold text-slate-800">
          <input
            type="checkbox"
            checked={resolved.enabled}
            onChange={(e) => updateConfig({ enabled: e.target.checked })}
            className="rounded border-slate-300 text-[#46178F] focus:ring-[#46178F]"
          />
          <span>Award Certificate After Scenario Ends</span>
        </label>
      </div>

      {!resolved.enabled ? (
        <div className="p-8 rounded-2xl bg-[#F7F5FF] border-2 border-dashed border-purple-200 text-center space-y-2">
          <p className="text-sm font-bold text-slate-700">
            Certificates are turned off for this scenario.
          </p>
          <p className="text-xs text-slate-500">
            Enable the toggle above to attach a certificate and customize where each item appears.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Controls & Field List */}
          <div className="lg:col-span-4 space-y-5">
            {/* Template Image Controls */}
            <div className="p-4 rounded-2xl bg-[#F7F5FF] border border-purple-200/70 space-y-3">
              <div className="text-xs font-extrabold text-slate-900">Certificate Background</div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadTemplate}
                className="hidden"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#46178F] bg-white border-2 border-purple-200 rounded-xl hover:bg-purple-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {resolved.templateImageUrl ? 'Replace Certificate' : 'Upload Certificate'}
                </button>
                {resolved.templateImageUrl && (
                  <button
                    type="button"
                    onClick={() => updateConfig({ templateImageUrl: undefined })}
                    className="px-3 py-1.5 text-xs font-bold text-rose-600 bg-white border border-rose-200 rounded-xl hover:bg-rose-50"
                  >
                    Use Default Frame
                  </button>
                )}
              </div>

              {!resolved.templateImageUrl && (
                <div className="space-y-2.5 pt-2 border-t border-purple-200/60">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Certificate Heading (English or Arabic)
                    </label>
                    <input
                      type="text"
                      dir="auto"
                      value={resolved.titleText}
                      onChange={(e) => updateConfig({ titleText: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-purple-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Subtitle
                    </label>
                    <input
                      type="text"
                      dir="auto"
                      value={resolved.subtitleText}
                      onChange={(e) => updateConfig({ subtitleText: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-purple-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Heading Font
                    </label>
                    <select
                      value={resolved.titleFontFamily || 'playfair'}
                      onChange={(e) => updateConfig({ titleFontFamily: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-purple-200 rounded-lg"
                    >
                      {CERTIFICATE_FONT_OPTIONS.map((font) => (
                        <option key={font.id} value={font.id}>
                          {font.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Which Fields to Show */}
            <div className="p-4 rounded-2xl bg-[#F7F5FF] border border-purple-200/70 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-900">
                  Items on Certificate
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateConfig({
                      fields: DEFAULT_CERTIFICATE_FIELDS.map((f) => ({ ...f })),
                    })
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#46178F] hover:underline"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset Positions
                </button>
              </div>

              <div className="space-y-1.5">
                {resolved.fields.map((field) => {
                  const active = selectedKey === field.key;
                  return (
                    <div
                      key={field.key}
                      onClick={() => setSelectedKey(field.key)}
                      className={`px-3 py-2 rounded-xl border-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        active
                          ? 'bg-purple-100/70 border-[#46178F]'
                          : 'bg-white border-purple-100 hover:bg-purple-50/40'
                      }`}
                    >
                      <label
                        className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={field.enabled}
                          onChange={(e) =>
                            updateField(field.key, { enabled: e.target.checked })
                          }
                          className="rounded border-slate-300 text-[#46178F] focus:ring-[#46178F]"
                        />
                        <span>{field.label}</span>
                      </label>
                      <span className="text-[11px] font-mono text-slate-400">
                        {Math.round(field.x)}%, {Math.round(field.y)}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Selected Field Typography (Size + Latin & Arabic Fonts + Color) */}
            {selectedField && (
              <div className="p-4 rounded-2xl bg-[#F7F5FF] border border-purple-200/70 space-y-3">
                <div className="text-xs font-extrabold text-[#46178F] flex items-center gap-1.5">
                  <Type className="w-3.5 h-3.5" />
                  Style for “{selectedField.label}”
                </div>

                <div>
                  <span className="block text-[11px] font-bold text-slate-600 mb-1.5">
                    Font Style (English & العربية)
                  </span>
                  <select
                    value={selectedField.fontFamily || 'playfair'}
                    onChange={(e) =>
                      updateField(selectedField.key, { fontFamily: e.target.value })
                    }
                    className="w-full px-2.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-purple-200 rounded-xl"
                  >
                    <optgroup label="Latin / English Fonts">
                      {CERTIFICATE_FONT_OPTIONS.filter((f) => !f.isArabic).map((font) => (
                        <option key={font.id} value={font.id}>
                          {font.label}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Arabic Fonts (الخطوط العربية)">
                      {CERTIFICATE_FONT_OPTIONS.filter((f) => f.isArabic).map((font) => (
                        <option key={font.id} value={font.id}>
                          {font.label} — {font.sample}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                <div>
                  <span className="block text-[11px] font-bold text-slate-600 mb-1.5">
                    Text Size
                  </span>
                  <div className="grid grid-cols-4 gap-1">
                    {(['sm', 'md', 'lg', 'xl'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => updateField(selectedField.key, { fontSize: sz })}
                        className={`py-1.5 text-xs font-bold rounded-lg border uppercase ${
                          selectedField.fontSize === sz
                            ? 'bg-[#46178F] text-white border-[#46178F]'
                            : 'bg-white text-slate-700 border-purple-200'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-bold text-slate-600 mb-1.5">
                    Text Color
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {COLOR_SWATCHES.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        title={c.label}
                        onClick={() => updateField(selectedField.key, { color: c.value })}
                        className={`w-6 h-6 rounded-full border-2 ${
                          selectedField.color === c.value
                            ? 'border-[#46178F] scale-110'
                            : 'border-slate-300'
                        }`}
                        style={{ backgroundColor: c.value }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right: Interactive Drag-and-Drop Certificate Canvas */}
          <div className="lg:col-span-8 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
                <Move className="w-3.5 h-3.5 text-[#46178F]" />
                Drag any item below to choose where it appears on the certificate
              </span>
              <span className="font-semibold">Live Preview</span>
            </div>

            <div
              ref={canvasRef}
              onPointerMove={handlePointerMove}
              onPointerUp={stopDrag}
              onPointerLeave={stopDrag}
              style={{ containerType: 'inline-size' }}
              className="relative w-full aspect-[1400/960] bg-white border-2 border-[#46178F] rounded-2xl overflow-hidden select-none shadow-sm touch-none"
            >
              {resolved.templateImageUrl ? (
                <img
                  src={resolved.templateImageUrl}
                  alt="Uploaded certificate template"
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                />
              ) : (
                <div className="absolute inset-[2.6%] border-2 border-purple-200 rounded-xl flex flex-col items-center pt-[5.5%] pointer-events-none px-[6%]">
                  <div className="w-[10%] h-[4px] bg-[#46178F] rounded-full mb-[2.2%]" />
                  <p
                    dir="auto"
                    style={{
                      fontSize: 'clamp(7px, 1.35cqw, 18px)',
                      fontFamily: resolveCertificateFontCss(resolved.titleFontFamily),
                    }}
                    className="font-semibold tracking-wider uppercase text-[#46178F] text-center leading-tight"
                  >
                    {resolved.subtitleText}
                  </p>
                  <h3
                    dir="auto"
                    style={{
                      fontSize: 'clamp(14px, 3.6cqw, 48px)',
                      fontFamily: resolveCertificateFontCss(resolved.titleFontFamily),
                    }}
                    className="font-bold text-slate-900 mt-[1%] text-center leading-tight"
                  >
                    {resolved.titleText}
                  </h3>
                </div>
              )}

              {resolved.fields
                .filter((f) => f.enabled)
                .map((field) => {
                  const isSelected = selectedKey === field.key;
                  const sample = SAMPLE_PREVIEW_TEXT[field.key](topic);
                  const styleDef = FONT_SIZE_STYLES[field.fontSize];
                  return (
                    <div
                      key={field.key}
                      dir="auto"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedKey(field.key);
                        setDraggingKey(field.key);
                      }}
                      style={{
                        left: `${field.x}%`,
                        top: `${field.y}%`,
                        transform: 'translate(-50%, -50%)',
                        color: field.color,
                        fontSize: styleDef.fontSize,
                        fontWeight: styleDef.fontWeight,
                        fontFamily: resolveCertificateFontCss(field.fontFamily),
                      }}
                      className={`absolute cursor-grab active:cursor-grabbing px-2 py-0.5 rounded-md transition-shadow text-center max-w-[86%] leading-tight [overflow-wrap:anywhere] ${
                        isSelected
                          ? 'ring-2 ring-[#46178F] bg-purple-500/10'
                          : 'hover:ring-1 hover:ring-purple-400/70'
                      }`}
                    >
                      {sample}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
