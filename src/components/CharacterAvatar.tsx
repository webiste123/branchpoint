import React from 'react';
import type { AvatarAppearance, Expression } from '../types/scenario';

interface CharacterAvatarProps {
  appearance: AvatarAppearance;
  expression?: Expression;
  className?: string;
  flipHorizontal?: boolean;
  isSpeaking?: boolean;
  dimmed?: boolean;
  alt?: string;
}

export function getUploadedImageForExpression(
  appearance: AvatarAppearance,
  expression: Expression = 'neutral'
): string | undefined {
  return (
    appearance.expressionImages?.[expression] ||
    appearance.expressionImages?.neutral ||
    appearance.customImageUrl
  );
}

function adjustHex(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 0xff) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + amount));
  const b = Math.min(255, Math.max(0, (num & 0xff) + amount));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export const CharacterAvatar: React.FC<CharacterAvatarProps> = ({
  appearance,
  expression = 'neutral',
  className = 'w-44 h-56',
  flipHorizontal = false,
  isSpeaking = false,
  dimmed = false,
  alt = 'Character portrait',
}) => {
  const {
    skinTone,
    hairStyle,
    hairColor,
    outfitStyle,
    outfitColor,
    eyewear,
  } = appearance;

  const uploadedSrc = getUploadedImageForExpression(appearance, expression);

  const wrapperStateClass = `relative select-none transition-all duration-200 ${
    dimmed ? 'opacity-70 scale-95 brightness-90' : 'opacity-100 scale-100'
  } ${isSpeaking ? 'drop-shadow-[0_12px_24px_rgba(15,23,42,0.45)] -translate-y-1' : ''} ${className}`;

  if (uploadedSrc) {
    return (
      <div className={`${wrapperStateClass} flex items-end justify-center overflow-hidden`}>
        <img
          src={uploadedSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain object-bottom rounded-t-xl"
          style={{ transform: flipHorizontal ? 'scaleX(-1)' : undefined }}
        />
      </div>
    );
  }

  const skinShadow = adjustHex(skinTone, -24);
  const hairHighlight = adjustHex(hairColor, 26);
  const outfitDark = adjustHex(outfitColor, -28);
  const outfitLight = adjustHex(outfitColor, 22);

  const renderBackHair = () => {
    switch (hairStyle) {
      case 'long_wavy':
        return (
          <path
            d="M54 96 C46 135, 48 185, 58 212 L162 212 C172 185, 174 135, 166 96 C162 50, 140 34, 110 34 C80 34, 58 50, 54 96 Z"
            fill={hairColor}
          />
        );
      case 'bob_cut':
        return (
          <path
            d="M56 92 C52 128, 56 154, 68 164 L152 164 C164 154, 168 128, 164 92 C160 50, 140 36, 110 36 C80 36, 60 50, 56 92 Z"
            fill={hairColor}
          />
        );
      case 'curly_afro':
        return (
          <g fill={hairColor}>
            <circle cx="64" cy="78" r="26" />
            <circle cx="156" cy="78" r="26" />
            <circle cx="78" cy="50" r="26" />
            <circle cx="142" cy="50" r="26" />
            <circle cx="110" cy="40" r="28" />
            <circle cx="58" cy="108" r="20" />
            <circle cx="162" cy="108" r="20" />
          </g>
        );
      case 'updo_bun':
        return (
          <g fill={hairColor}>
            <circle cx="110" cy="30" r="21" />
            <path d="M96 36 Q110 24 124 36" stroke={hairHighlight} strokeWidth="3" fill="none" strokeLinecap="round" />
            <path d="M62 84 C62 46, 158 46, 158 84 L154 110 L66 110 Z" />
          </g>
        );
      default:
        return (
          <path
            d="M62 88 C62 45, 158 45, 158 88 L154 114 L66 114 Z"
            fill={hairColor}
          />
        );
    }
  };

  const renderFrontHair = () => {
    switch (hairStyle) {
      case 'short_crop':
        return (
          <g>
            <path
              d="M64 88 C64 52, 84 40, 110 40 C136 40, 156 52, 156 88 C150 70, 134 62, 110 62 C86 62, 70 70, 64 88 Z"
              fill={hairColor}
            />
            <path d="M84 52 Q110 44 138 54" stroke={hairHighlight} strokeWidth="2.5" fill="none" strokeLinecap="round" />
          </g>
        );
      case 'side_part':
        return (
          <g>
            <path
              d="M63 94 C62 50, 86 38, 112 38 C138 38, 158 54, 156 92 C148 72, 132 64, 102 68 C82 70, 72 78, 63 94 Z"
              fill={hairColor}
            />
            <path d="M74 62 Q105 46 144 60" stroke={hairHighlight} strokeWidth="2.5" fill="none" strokeLinecap="round" />
          </g>
        );
      case 'curly_afro':
        return (
          <g fill={hairColor}>
            <circle cx="80" cy="60" r="14" />
            <circle cx="102" cy="54" r="15" />
            <circle cx="126" cy="55" r="14" />
            <circle cx="144" cy="64" r="12" />
          </g>
        );
      case 'bob_cut':
        return (
          <g>
            <path
              d="M60 98 C60 52, 84 38, 110 38 C136 38, 160 52, 160 98 C150 68, 128 60, 110 66 C92 60, 70 68, 60 98 Z"
              fill={hairColor}
            />
            <path d="M62 96 Q58 136 68 158" stroke={hairColor} strokeWidth="10" strokeLinecap="round" fill="none" />
            <path d="M158 96 Q162 136 152 158" stroke={hairColor} strokeWidth="10" strokeLinecap="round" fill="none" />
          </g>
        );
      case 'long_wavy':
        return (
          <g>
            <path
              d="M58 102 C60 50, 86 38, 110 38 C134 38, 160 50, 162 102 C148 70, 126 64, 110 70 C94 64, 72 70, 58 102 Z"
              fill={hairColor}
            />
            <path d="M62 104 C54 134, 66 158, 58 188" stroke={hairHighlight} strokeWidth="3" fill="none" strokeLinecap="round" />
            <path d="M158 104 C166 134, 154 158, 162 188" stroke={hairHighlight} strokeWidth="3" fill="none" strokeLinecap="round" />
          </g>
        );
      case 'updo_bun':
        return (
          <path
            d="M64 92 C64 54, 84 44, 110 44 C136 44, 156 54, 156 92 C146 70, 128 64, 110 66 C92 64, 74 70, 64 92 Z"
            fill={hairColor}
          />
        );
      case 'textured_waves':
        return (
          <g>
            <path
              d="M62 92 C60 48, 86 34, 112 36 C138 36, 158 52, 156 92 C144 68, 128 72, 114 64 C98 74, 76 68, 62 92 Z"
              fill={hairColor}
            />
            <path d="M80 48 Q98 38 116 48 Q134 42 146 54" stroke={hairHighlight} strokeWidth="2.5" fill="none" strokeLinecap="round" />
          </g>
        );
      case 'undercut':
        return (
          <g>
            <path
              d="M66 90 C68 58, 82 40, 112 36 C140 34, 154 52, 152 84 C138 66, 110 62, 80 68 C72 70, 68 78, 66 90 Z"
              fill={hairColor}
            />
            <path d="M84 50 C102 42, 128 42, 144 52" stroke={hairHighlight} strokeWidth="3" fill="none" strokeLinecap="round" />
          </g>
        );
    }
  };

  const renderFaceFeatures = () => {
    let leftBrow = 'M78 96 Q88 92 98 95';
    let rightBrow = 'M122 95 Q132 92 142 96';
    let mouth = <path d="M97 136 Q110 142 123 136" stroke="#7A3E36" strokeWidth="2.8" fill="none" strokeLinecap="round" />;
    let eyeHeight = 5.5;

    switch (expression) {
      case 'happy':
        leftBrow = 'M78 93 Q88 88 98 92';
        rightBrow = 'M122 92 Q132 88 142 93';
        mouth = (
          <g>
            <path d="M94 134 Q110 148 126 134 Z" fill="#FFFFFF" stroke="#7A3E36" strokeWidth="2" strokeLinejoin="round" />
          </g>
        );
        break;
      case 'concerned':
        leftBrow = 'M78 98 Q88 94 98 90';
        rightBrow = 'M122 90 Q132 94 142 98';
        mouth = <path d="M98 140 Q110 134 122 140" stroke="#7A3E36" strokeWidth="2.6" fill="none" strokeLinecap="round" />;
        break;
      case 'surprised':
        leftBrow = 'M78 90 Q88 84 98 89';
        rightBrow = 'M122 89 Q132 84 142 90';
        eyeHeight = 6.8;
        mouth = <ellipse cx="110" cy="139" rx="6" ry="7" fill="#7A3E36" />;
        break;
      case 'determined':
        leftBrow = 'M78 92 Q88 95 99 98';
        rightBrow = 'M121 98 Q132 95 142 92';
        mouth = <path d="M98 137 L122 136" stroke="#7A3E36" strokeWidth="2.8" fill="none" strokeLinecap="round" />;
        break;
      case 'frustrated':
        leftBrow = 'M78 91 Q89 96 100 100';
        rightBrow = 'M120 100 Q131 96 142 91';
        mouth = <path d="M96 141 Q110 133 124 141" stroke="#7A3E36" strokeWidth="2.8" fill="none" strokeLinecap="round" />;
        break;
      default:
        break;
    }

    return (
      <g>
        <path d={leftBrow} stroke={hairColor} strokeWidth="3.2" fill="none" strokeLinecap="round" />
        <path d={rightBrow} stroke={hairColor} strokeWidth="3.2" fill="none" strokeLinecap="round" />

        <ellipse cx="89" cy="107" rx="7.5" ry={eyeHeight} fill="#FFFFFF" />
        <ellipse cx="131" cy="107" rx="7.5" ry={eyeHeight} fill="#FFFFFF" />
        <circle cx="90" cy="107" r="4.2" fill="#1E293B" />
        <circle cx="130" cy="107" r="4.2" fill="#1E293B" />
        <circle cx="91.5" cy="105.5" r="1.4" fill="#FFFFFF" />
        <circle cx="131.5" cy="105.5" r="1.4" fill="#FFFFFF" />

        <path d="M110 108 L107 123 Q110 126 114 124" stroke={skinShadow} strokeWidth="2.2" fill="none" strokeLinecap="round" />

        {expression === 'happy' && (
          <>
            <ellipse cx="78" cy="122" rx="6" ry="3.2" fill="#F43F5E" opacity="0.16" />
            <ellipse cx="142" cy="122" rx="6" ry="3.2" fill="#F43F5E" opacity="0.16" />
          </>
        )}

        {mouth}
      </g>
    );
  };

  const renderEyewear = () => {
    if (eyewear === 'none') return null;
    if (eyewear === 'classic') {
      return (
        <g stroke="#1E293B" strokeWidth="2.4" fill="rgba(255,255,255,0.12)">
          <rect x="74" y="98" width="29" height="18" rx="4" />
          <rect x="117" y="98" width="29" height="18" rx="4" />
          <path d="M103 106 L117 106" fill="none" />
          <path d="M66 105 L74 105" fill="none" />
          <path d="M146 105 L154 105" fill="none" />
        </g>
      );
    }
    if (eyewear === 'round') {
      return (
        <g stroke="#78350F" strokeWidth="2.4" fill="rgba(255,255,255,0.12)">
          <circle cx="89" cy="107" r="14" />
          <circle cx="131" cy="107" r="14" />
          <path d="M103 106 Q110 103 117 106" fill="none" />
          <path d="M66 105 L75 106" fill="none" />
          <path d="M145 106 L154 105" fill="none" />
        </g>
      );
    }
    return (
      <g stroke="#64748B" strokeWidth="1.5" fill="rgba(255,255,255,0.14)">
        <rect x="75" y="99" width="28" height="17" rx="3" />
        <rect x="117" y="99" width="28" height="17" rx="3" />
        <path d="M103 106 L117 106" fill="none" />
      </g>
    );
  };

  const renderOutfit = () => {
    return (
      <g>
        <path d="M95 148 L95 176 L125 176 L125 148 Z" fill={skinTone} />
        <path d="M95 152 Q110 162 125 152 L125 162 Q110 170 95 162 Z" fill={skinShadow} opacity="0.45" />

        {outfitStyle === 'blazer' && (
          <g>
            <path
              d="M36 270 C38 205, 58 176, 94 170 L126 170 C162 176, 182 205, 184 270 Z"
              fill={outfitColor}
            />
            <path d="M92 170 L110 232 L128 170 Z" fill="#F8FAFC" />
            <path d="M92 170 L103 190 L110 182 L117 190 L128 170" fill="#E2E8F0" />
            <path d="M92 170 L78 204 L94 214 L110 238 Z" fill={outfitDark} />
            <path d="M128 170 L142 204 L126 214 L110 238 Z" fill={outfitDark} />
          </g>
        )}

        {outfitStyle === 'crewneck' && (
          <g>
            <path
              d="M36 270 C38 205, 58 176, 94 170 L126 170 C162 176, 182 205, 184 270 Z"
              fill={outfitColor}
            />
            <path
              d="M90 170 Q110 192 130 170"
              stroke={outfitDark}
              strokeWidth="6"
              fill="none"
            />
            <path d="M62 215 L62 270 M158 215 L158 270" stroke={outfitDark} strokeWidth="2" opacity="0.35" />
          </g>
        )}

        {outfitStyle === 'vest' && (
          <g>
            <path
              d="M36 270 C38 205, 58 176, 94 170 L126 170 C162 176, 182 205, 184 270 Z"
              fill="#F1F5F9"
            />
            <path
              d="M66 178 L94 170 L110 218 L126 170 L154 178 L156 270 L64 270 Z"
              fill={outfitColor}
            />
            <path d="M94 170 L110 218 L126 170" stroke={outfitDark} strokeWidth="3" fill="none" />
            <circle cx="110" cy="234" r="2.5" fill={outfitLight} />
            <circle cx="110" cy="252" r="2.5" fill={outfitLight} />
          </g>
        )}

        {outfitStyle === 'clinical_coat' && (
          <g>
            <path
              d="M36 270 C38 205, 58 176, 94 170 L126 170 C162 176, 182 205, 184 270 Z"
              fill={outfitColor}
            />
            <path
              d="M36 270 C38 205, 58 176, 94 170 L110 236 L126 170 C162 176, 182 205, 184 270 Z"
              fill="#FFFFFF"
            />
            <path d="M94 170 L82 206 L96 214 L110 242" stroke="#CBD5E1" strokeWidth="2" fill="none" />
            <path d="M126 170 L138 206 L124 214 L110 242" stroke="#CBD5E1" strokeWidth="2" fill="none" />
            <path
              d="M84 174 C76 204, 84 232, 108 232 C132 232, 142 204, 136 174"
              stroke="#334155"
              strokeWidth="4"
              fill="none"
              strokeLinecap="round"
            />
            <circle cx="144" cy="222" r="6" fill="#64748B" stroke="#CBD5E1" strokeWidth="2" />
            <path d="M136 196 Q144 206 144 216" stroke="#334155" strokeWidth="3" fill="none" />
          </g>
        )}

        {outfitStyle === 'turtleneck' && (
          <g>
            <path
              d="M36 270 C38 205, 58 176, 94 170 L126 170 C162 176, 182 205, 184 270 Z"
              fill={outfitColor}
            />
            <rect x="92" y="156" width="36" height="22" rx="6" fill={outfitDark} />
            <path d="M94 166 L126 166" stroke={outfitLight} strokeWidth="1.5" opacity="0.4" />
          </g>
        )}
      </g>
    );
  };

  return (
    <div className={wrapperStateClass}>
      <svg
        viewBox="0 0 220 270"
        className="w-full h-full overflow-visible"
        style={{ transform: flipHorizontal ? 'scaleX(-1)' : undefined }}
        aria-hidden="true"
      >
        {renderBackHair()}
        {renderOutfit()}
        <ellipse cx="64" cy="112" rx="7" ry="11" fill={skinTone} />
        <ellipse cx="156" cy="112" rx="7" ry="11" fill={skinTone} />
        <path
          d="M66 96 C66 56, 154 56, 154 96 C154 134, 134 156, 110 156 C86 156, 66 134, 66 96 Z"
          fill={skinTone}
        />
        {renderFaceFeatures()}
        {renderEyewear()}
        {renderFrontHair()}
      </svg>
    </div>
  );
};
