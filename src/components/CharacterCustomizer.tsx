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
import { BACKDROPS } from '../data/backdrops';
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
        customImageUrl: expr === 'neutral' || !profile.customImageUrl ? dataUrl : profile.customImageUrl,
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
    <div className="max-w-6xl mx-auto px-6 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 pb-6 border-b border-purple-200/70">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#46178F] mb-1">
            Character Studio
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            Customize or Upload Your Character
          </h1>
          <p className="text-sm text-slate-600 mt-1.5 max-w-2xl">
            Style your default avatar or upload a separate image for each expression style
            (Neutral, Happy, Determined, Concerned, Surprised, Frustrated).
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onChange(DEFAULT_PLAYER_PROFILE)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-bold text-[#46178F] bg-white border-2 border-[#46178F]/25 rounded-xl hover:bg-[#46178F]/5 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#46178F] border-b-4 border-[#2f0e63] rounded-xl hover:bg-[#3b127a] active:border-b-0 active:translate-y-0.5 transition-all whitespace-nowrap shrink-0"
          >
            {savedNotice ? <Check className="w-4 h-4" /> : null}
            {savedNotice ? 'Saved' : 'Save & Continue'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Live Stage Preview + Identity + Per-Style Uploads */}
        <div className="lg:col-span-5 bg-white border-2 border-purple-200/70 rounded-2xl overflow-hidden shadow-sm">
          <div className="relative h-80 w-full overflow-hidden bg-[#25076B]">
            <img
              src={BACKDROPS.boardroom.imageUrl}
              alt="Stage backdrop preview"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-80"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#190548]/95 via-[#25076B]/30 to-transparent" />
            <div className="relative z-10 h-full flex flex-col items-center justify-end pb-2">
              <CharacterAvatar
                appearance={profile}
                expression={previewExpression}
                className="w-48 h-60"
                isSpeaking
                alt={profile.name || 'Character preview'}
              />
            </div>
            <div className="absolute bottom-3 left-4 right-4 z-20 flex items-center justify-between text-white">
              <div>
                <div className="text-sm font-semibold leading-tight">{profile.name}</div>
                <div className="text-xs text-slate-300">{profile.role}</div>
              </div>
            </div>
          </div>

          <div className="p-5 space-y-5">
            {/* Expression Preview Switcher */}
            <div>
              <span className="block text-xs font-medium text-slate-600 mb-2">
                Preview Expression Style
              </span>
              <div className="grid grid-cols-3 gap-1.5 bg-purple-50 p-1 rounded-xl">
                {EXPRESSION_UPLOAD_SLOTS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setPreviewExpression(item.key)}
                    className={`py-1.5 px-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap truncate ${
                      previewExpression === item.key
                        ? 'bg-[#46178F] text-white shadow-sm'
                        : 'text-slate-600 hover:text-[#46178F]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Upload Per-Expression Images */}
            <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-lg space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900">
                  Upload Character Images by Style
                </span>
                {hasAnyUpload && (
                  <button
                    type="button"
                    onClick={handleClearAllUploads}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700"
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

              <div className="grid grid-cols-2 gap-2">
                {EXPRESSION_UPLOAD_SLOTS.map((slot) => {
                  const img =
                    profile.expressionImages?.[slot.key] ||
                    (slot.key === 'neutral' ? profile.customImageUrl : undefined);
                  return (
                    <div
                      key={slot.key}
                      className="p-2 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-8 h-9 rounded bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
                          {img ? (
                            <img src={img} alt={slot.label} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-[10px] text-slate-400">—</span>
                          )}
                        </div>
                        <span className="text-xs font-medium text-slate-700 truncate">
                          {slot.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            uploadTargetExprRef.current = slot.key;
                            fileInputRef.current?.click();
                          }}
                          title={`Upload ${slot.label} image`}
                          className="p-1.5 text-slate-600 hover:text-[#46178F] rounded-lg hover:bg-purple-50"
                        >
                          <Upload className="w-3.5 h-3.5" />
                        </button>
                        {img && (
                          <button
                            type="button"
                            onClick={() => handleRemoveExpressionImage(slot.key)}
                            title={`Remove ${slot.label} image`}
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

            <div className="space-y-3.5 pt-2 border-t border-slate-100">
              <div>
                <label
                  htmlFor="player-name"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Character Name
                </label>
                <input
                  id="player-name"
                  type="text"
                  maxLength={32}
                  value={profile.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  className="w-full px-3 py-2 text-sm text-slate-900 bg-white border-2 border-slate-200 rounded-xl focus:outline-none focus:border-[#46178F]"
                />
              </div>

              <div>
                <label
                  htmlFor="player-role"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Job Title / Role
                </label>
                <input
                  id="player-role"
                  type="text"
                  maxLength={40}
                  value={profile.role}
                  onChange={(e) => updateField('role', e.target.value)}
                  className="w-full px-3 py-2 text-sm text-slate-900 bg-white border-2 border-slate-200 rounded-xl focus:outline-none focus:border-[#46178F]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right: Appearance Controls */}
        <div
          className={`lg:col-span-7 bg-white border-2 border-purple-200/70 rounded-2xl p-6 space-y-6 shadow-sm ${
            hasAnyUpload ? 'opacity-60' : ''
          }`}
        >
          {hasAnyUpload && (
            <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 text-xs text-[#46178F] flex items-center justify-between gap-3">
              <span>
                Using uploaded character images. Clear uploads on the left to return to the
                built-in avatar builder.
              </span>
              <button
                type="button"
                onClick={handleClearAllUploads}
                className="font-bold text-[#46178F] hover:underline shrink-0"
              >
                Use Builder
              </button>
            </div>
          )}

          {/* Skin Tone */}
          <div>
            <h2 className="text-sm font-semibold text-slate-900 mb-3">Skin Tone</h2>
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
                    className={`w-11 h-11 rounded-full transition-transform flex items-center justify-center border-2 ${
                      selected
                        ? 'border-[#46178F] scale-105 ring-2 ring-[#46178F]/25'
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
          <div className="pt-5 border-t border-slate-100">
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
                    className={`px-3 py-2.5 text-xs font-bold rounded-xl border-2 text-left transition-colors whitespace-nowrap truncate ${
                      active
                        ? 'bg-[#46178F] text-white border-[#46178F]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-purple-50/40'
                    }`}
                  >
                    {style.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hair Color */}
          <div className="pt-5 border-t border-slate-100">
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
                    className={`w-10 h-10 rounded-full border-2 flex items-center justify-center transition-transform ${
                      selected
                        ? 'border-[#46178F] scale-105 ring-2 ring-[#46178F]/25'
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

          {/* Professional Attire */}
          <div className="pt-5 border-t border-slate-100">
            <h2 className="font-display text-sm font-bold text-slate-900 mb-3">
              Professional Attire
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4">
              {OUTFIT_STYLES.map((outfit) => {
                const active = profile.outfitStyle === outfit.value;
                return (
                  <button
                    key={outfit.value}
                    type="button"
                    disabled={hasAnyUpload}
                    onClick={() => updateField('outfitStyle', outfit.value)}
                    className={`px-3 py-2.5 text-xs font-bold rounded-xl border-2 text-left transition-colors whitespace-nowrap truncate ${
                      active
                        ? 'bg-[#46178F] text-white border-[#46178F]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-purple-50/40'
                    }`}
                  >
                    {outfit.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-bold text-slate-600 mr-1">Attire Palette</span>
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
                        ? 'border-[#46178F] scale-110 ring-2 ring-[#46178F]/25'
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
          <div className="pt-5 border-t border-slate-100">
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
                    className={`px-3 py-2.5 text-xs font-bold rounded-xl border-2 text-left transition-colors whitespace-nowrap truncate ${
                      active
                        ? 'bg-[#46178F] text-white border-[#46178F]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-purple-50/40'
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
