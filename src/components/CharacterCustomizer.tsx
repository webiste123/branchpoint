import React, { useState, useRef } from 'react';
import { RotateCcw, Check, Upload, Trash2 } from 'lucide-react';
import type {
  PlayerProfile,
  HairStyle,
  OutfitStyle,
  EyewearStyle,
  Expression,
} from '../types/scenario';
import { CharacterAvatar } from './CharacterAvatar';
import { EXPRESSION_UPLOAD_SLOTS } from '../data/certificateDefaults';
import { resizeImageFileToDataUrl } from '../utils/imageUpload';

export const SKIN_TONES = [
  { label: 'Porcelain', value: '#F5D0B5' },
  { label: 'Warm Sand', value: '#E8B896' },
  { label: 'Golden Honey', value: '#D2996C' },
  { label: 'Chestnut', value: '#AD734B' },
  { label: 'Espresso', value: '#7D4E2D' },
  { label: 'Deep Umber', value: '#52321E' },
];

export const HAIR_COLORS = [
  { label: 'Jet Black', value: '#1F1B18' },
  { label: 'Dark Espresso', value: '#4A3123' },
  { label: 'Warm Chestnut', value: '#8B5A2B' },
  { label: 'Honey Blonde', value: '#C99A5B' },
  { label: 'Auburn', value: '#7A2E22' },
  { label: 'Silver Slate', value: '#64748B' },
];

export const OUTFIT_COLORS = [
  { label: 'Charcoal Navy', value: '#1E293B' },
  { label: 'Cobalt Blue', value: '#1D4ED8' },
  { label: 'Deep Teal', value: '#0F766E' },
  { label: 'Burgundy', value: '#7C2D12' },
  { label: 'Slate Grey', value: '#475569' },
  { label: 'Indigo', value: '#312E81' },
];

export const HAIR_STYLES: { value: HairStyle; label: string }[] = [
  { value: 'side_part', label: 'Side Part' },
  { value: 'short_crop', label: 'Short Crop' },
  { value: 'curly_afro', label: 'Curly Afro' },
  { value: 'bob_cut', label: 'Classic Bob' },
  { value: 'long_wavy', label: 'Long Wavy' },
  { value: 'updo_bun', label: 'Tailored Bun' },
  { value: 'textured_waves', label: 'Textured Waves' },
  { value: 'undercut', label: 'Modern Undercut' },
];

export const OUTFIT_STYLES: { value: OutfitStyle; label: string }[] = [
  { value: 'blazer', label: 'Tailored Blazer' },
  { value: 'turtleneck', label: 'Smart Turtleneck' },
  { value: 'vest', label: 'Structured Vest' },
  { value: 'crewneck', label: 'Studio Crewneck' },
  { value: 'clinical_coat', label: 'Clinical Coat' },
];

export const EYEWEAR_STYLES: { value: EyewearStyle; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'classic', label: 'Classic Frames' },
  { value: 'round', label: 'Round Tortoise' },
  { value: 'rimless', label: 'Minimal Rimless' },
];

export const DEFAULT_PLAYER_PROFILE: PlayerProfile = {
  name: 'Alex Morgan',
  role: 'Team Lead',
  skinTone: '#D2996C',
  hairStyle: 'side_part',
  hairColor: '#1F1B18',
  outfitStyle: 'blazer',
  outfitColor: '#1E293B',
  eyewear: 'classic',
};

interface CharacterCustomizerProps {
  profile: PlayerProfile;
  onChange: (updated: PlayerProfile) => void;
  onDone: () => void;
}

export const CharacterCustomizer: React.FC<CharacterCustomizerProps> = ({
  profile,
  onChange,
  onDone,
}) => {
  const [previewExpression, setPreviewExpression] = useState<Expression>('neutral');
  const [savedNotice, setSavedNotice] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const uploadTargetExprRef = useRef<Expression>('neutral');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hasAnyUpload = Boolean(
    profile.customImageUrl ||
      (profile.expressionImages && Object.values(profile.expressionImages).some(Boolean))
  );

  const updateField = <K extends keyof PlayerProfile>(key: K, value: PlayerProfile[K]) => {
    onChange({ ...profile, [key]: value });
  };

  const handleUploadExpression = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const expr = uploadTargetExprRef.current;
    setUploadError(null);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 560);
      const nextImages = { ...(profile.expressionImages || {}), [expr]: dataUrl };
      onChange({
        ...profile,
        customImageUrl:
          expr === 'neutral' || !profile.customImageUrl ? dataUrl : profile.customImageUrl,
        expressionImages: nextImages,
      });
      setPreviewExpression(expr);
    } catch (err: any) {
      setUploadError(err?.message || 'Unable to load image file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleRemoveExpressionImage = (expr: Expression) => {
    const nextImages = { ...(profile.expressionImages || {}) };
    delete nextImages[expr];
    const remaining = Object.values(nextImages).find(Boolean);
    onChange({
      ...profile,
      expressionImages: nextImages,
      customImageUrl: nextImages.neutral || remaining || undefined,
    });
  };

  const handleClearAllUploads = () => {
    onChange({
      ...profile,
      customImageUrl: undefined,
      expressionImages: undefined,
    });
  };

  const handleSave = () => {
    setSavedNotice(true);
    setTimeout(() => {
      setSavedNotice(false);
      onDone();
    }, 300);
  };

  return (
    <div className="max-w-6xl mx-auto px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-[#F2D5C7]">
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
          Character
        </h1>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onChange(DEFAULT_PLAYER_PROFILE)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-bold text-[#B8542C] bg-white border-2 border-[#E99F7F]/50 rounded-xl hover:bg-[#FFF3ED] transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-extrabold text-[#23140E] bg-[#E99F7F] border-b-4 border-[#C46F4D] rounded-xl hover:bg-[#E08C69] active:border-b-0 active:translate-y-0.5 transition-all whitespace-nowrap shrink-0"
          >
            {savedNotice ? <Check className="w-4 h-4" /> : null}
            {savedNotice ? 'Saved' : 'Save'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Compact Passport ID Card + Uploads */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 bg-white border-2 border-[#F2D5C7] rounded-2xl p-4 space-y-4 shadow-sm">
          {/* Passport View: Portrait Photo beside Identity Fields */}
          <div className="flex items-start gap-4 p-3 rounded-xl bg-[#FFF9F6] border border-[#F2D5C7]">
            <div className="w-24 h-28 rounded-xl bg-[#FFEFE7] border-2 border-[#E99F7F]/60 overflow-hidden flex items-end justify-center shrink-0">
              <CharacterAvatar
                appearance={profile}
                expression={previewExpression}
                className="w-22 h-26"
                alt={profile.name || 'Character passport'}
              />
            </div>

            <div className="flex-1 min-w-0 space-y-2.5">
              <div>
                <label
                  htmlFor="player-name"
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Name
                </label>
                <input
                  id="player-name"
                  type="text"
                  maxLength={32}
                  value={profile.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  className="w-full px-2.5 py-1.5 text-sm font-bold text-slate-900 bg-white border border-[#F2D5C7] rounded-lg focus:outline-none focus:border-[#E99F7F]"
                />
              </div>

              <div>
                <label
                  htmlFor="player-role"
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Role
                </label>
                <input
                  id="player-role"
                  type="text"
                  maxLength={40}
                  value={profile.role}
                  onChange={(e) => updateField('role', e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-[#F2D5C7] rounded-lg focus:outline-none focus:border-[#E99F7F]"
                />
              </div>
            </div>
          </div>

          {/* Compact Expression Preview Bar */}
          <div className="grid grid-cols-3 gap-1 bg-[#FFF3ED] p-1 rounded-xl">
            {EXPRESSION_UPLOAD_SLOTS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setPreviewExpression(item.key)}
                className={`py-1 px-2 text-[11px] font-bold rounded-lg transition-colors whitespace-nowrap truncate ${
                  previewExpression === item.key
                    ? 'bg-[#E99F7F] text-[#23140E] shadow-xs'
                    : 'text-slate-600 hover:text-[#B8542C]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Upload Per-Expression Images */}
          <div className="space-y-2.5 pt-1 border-t border-[#F2D5C7]/70">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">Custom Images</span>
              {hasAnyUpload && (
                <button
                  type="button"
                  onClick={handleClearAllUploads}
                  className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:text-rose-700"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear All
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadExpression}
              className="hidden"
            />

            <div className="grid grid-cols-2 gap-1.5">
              {EXPRESSION_UPLOAD_SLOTS.map((slot) => {
                const img =
                  profile.expressionImages?.[slot.key] ||
                  (slot.key === 'neutral' ? profile.customImageUrl : undefined);
                return (
                  <div
                    key={slot.key}
                    className="p-1.5 rounded-lg bg-[#FFF9F6] border border-[#F2D5C7] flex items-center justify-between gap-1.5"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div className="w-7 h-8 rounded bg-white border border-[#F2D5C7] overflow-hidden flex items-center justify-center shrink-0">
                        {img ? (
                          <img src={img} alt={slot.label} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-[10px] text-slate-400">—</span>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-slate-700 truncate">
                        {slot.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          uploadTargetExprRef.current = slot.key;
                          fileInputRef.current?.click();
                        }}
                        title={`Upload ${slot.label}`}
                        className="p-1 text-slate-600 hover:text-[#B8542C] rounded hover:bg-[#FFF3ED]"
                      >
                        <Upload className="w-3.5 h-3.5" />
                      </button>
                      {img && (
                        <button
                          type="button"
                          onClick={() => handleRemoveExpressionImage(slot.key)}
                          title={`Remove ${slot.label}`}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {uploadError && <p className="text-xs text-rose-600">{uploadError}</p>}
          </div>
        </div>

        {/* Right: Appearance Controls */}
        <div
          className={`lg:col-span-7 bg-white border-2 border-[#F2D5C7] rounded-2xl p-6 space-y-5 shadow-sm ${
            hasAnyUpload ? 'opacity-65' : ''
          }`}
        >
          {hasAnyUpload && (
            <div className="p-2.5 rounded-xl bg-[#FFF3ED] border border-[#E99F7F] text-xs text-[#23140E] flex items-center justify-between gap-3">
              <span className="font-semibold">Custom image active</span>
              <button
                type="button"
                onClick={handleClearAllUploads}
                className="font-bold text-[#B8542C] hover:underline shrink-0"
              >
                Use Builder
              </button>
            </div>
          )}

          {/* Skin Tone */}
          <div>
            <h2 className="text-sm font-bold text-slate-900 mb-3">Skin Tone</h2>
            <div className="flex flex-wrap gap-3">
              {SKIN_TONES.map((tone) => {
                const selected = profile.skinTone === tone.value;
                return (
                  <button
                    key={tone.value}
                    type="button"
                    disabled={hasAnyUpload}
                    onClick={() => updateField('skinTone', tone.value)}
                    title={tone.label}
                    aria-label={tone.label}
                    className={`w-10 h-10 rounded-full transition-transform flex items-center justify-center border-2 ${
                      selected
                        ? 'border-[#C46F4D] scale-105 ring-2 ring-[#E99F7F]/50'
                        : 'border-slate-200 hover:scale-105'
                    }`}
                    style={{ backgroundColor: tone.value }}
                  >
                    {selected && <Check className="w-4 h-4 text-slate-900 drop-shadow-sm" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hairstyle */}
          <div className="pt-4 border-t border-slate-100">
            <h2 className="font-display text-sm font-bold text-slate-900 mb-3">Hairstyle</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {HAIR_STYLES.map((style) => {
                const active = profile.hairStyle === style.value;
                return (
                  <button
                    key={style.value}
                    type="button"
                    disabled={hasAnyUpload}
                    onClick={() => updateField('hairStyle', style.value)}
                    className={`px-3 py-2 text-xs font-bold rounded-xl border-2 text-left transition-colors whitespace-nowrap truncate ${
                      active
                        ? 'bg-[#E99F7F] text-[#23140E] border-[#C46F4D]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-[#FFF3ED]'
                    }`}
                  >
                    {style.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hair Color */}
          <div className="pt-4 border-t border-slate-100">
            <h2 className="font-display text-sm font-bold text-slate-900 mb-3">Hair Color</h2>
            <div className="flex flex-wrap gap-3">
              {HAIR_COLORS.map((color) => {
                const selected = profile.hairColor === color.value;
                return (
                  <button
                    key={color.value}
                    type="button"
                    disabled={hasAnyUpload}
                    onClick={() => updateField('hairColor', color.value)}
                    title={color.label}
                    aria-label={color.label}
                    className={`w-9 h-9 rounded-full border-2 flex items-center justify-center transition-transform ${
                      selected
                        ? 'border-[#C46F4D] scale-105 ring-2 ring-[#E99F7F]/50'
                        : 'border-slate-200 hover:scale-105'
                    }`}
                    style={{ backgroundColor: color.value }}
                  >
                    {selected && <Check className="w-4 h-4 text-white" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Attire */}
          <div className="pt-4 border-t border-slate-100">
            <h2 className="font-display text-sm font-bold text-slate-900 mb-3">Attire</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4">
              {OUTFIT_STYLES.map((outfit) => {
                const active = profile.outfitStyle === outfit.value;
                return (
                  <button
                    key={outfit.value}
                    type="button"
                    disabled={hasAnyUpload}
                    onClick={() => updateField('outfitStyle', outfit.value)}
                    className={`px-3 py-2 text-xs font-bold rounded-xl border-2 text-left transition-colors whitespace-nowrap truncate ${
                      active
                        ? 'bg-[#E99F7F] text-[#23140E] border-[#C46F4D]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-[#FFF3ED]'
                    }`}
                  >
                    {outfit.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-bold text-slate-600 mr-1">Color</span>
              {OUTFIT_COLORS.map((color) => {
                const selected = profile.outfitColor === color.value;
                return (
                  <button
                    key={color.value}
                    type="button"
                    disabled={hasAnyUpload}
                    onClick={() => updateField('outfitColor', color.value)}
                    title={color.label}
                    aria-label={color.label}
                    className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition-transform ${
                      selected
                        ? 'border-[#C46F4D] scale-110 ring-2 ring-[#E99F7F]/50'
                        : 'border-slate-200 hover:scale-105'
                    }`}
                    style={{ backgroundColor: color.value }}
                  >
                    {selected && <Check className="w-3.5 h-3.5 text-white" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Eyewear */}
          <div className="pt-4 border-t border-slate-100">
            <h2 className="font-display text-sm font-bold text-slate-900 mb-3">Eyewear</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {EYEWEAR_STYLES.map((item) => {
                const active = profile.eyewear === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    disabled={hasAnyUpload}
                    onClick={() => updateField('eyewear', item.value)}
                    className={`px-3 py-2 text-xs font-bold rounded-xl border-2 text-left transition-colors whitespace-nowrap truncate ${
                      active
                        ? 'bg-[#E99F7F] text-[#23140E] border-[#C46F4D]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-[#FFF3ED]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
