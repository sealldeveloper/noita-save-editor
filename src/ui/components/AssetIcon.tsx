import { useState } from 'react';
import { Shield, Skull, WandSparkles, Zap } from 'lucide-react';
import { resolveSpriteUrl, type LocalSpritePack, type SpriteAssetKind } from '../../core';

const fallbackIcons = { spell: Zap, perk: Shield, enemy: Skull, wand: WandSparkles };

interface AssetIconProps {
  kind: SpriteAssetKind;
  spritePath?: string | null;
  fallbackId?: string;
  alt: string;
  size?: number;
  localSprites: LocalSpritePack | null;
}

export function AssetIcon({
  kind,
  spritePath,
  fallbackId,
  alt,
  size = 24,
  localSprites,
}: AssetIconProps) {
  const [failedUrl, setFailedUrl] = useState<string>();
  const url = resolveSpriteUrl(kind, spritePath, localSprites, fallbackId);

  if (!url || failedUrl === url) {
    const Icon = fallbackIcons[kind];
    return (
      <Icon
        aria-hidden="true"
        style={{ width: size, height: size, padding: 2, color: 'var(--muted)' }}
      />
    );
  }

  return (
    <img
      src={url}
      alt={alt}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailedUrl(url)}
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        imageRendering: 'pixelated',
        flexShrink: 0,
        verticalAlign: 'middle',
      }}
    />
  );
}
