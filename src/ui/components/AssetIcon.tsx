import { useState } from 'react';
import { resolveSpriteUrl, type LocalSpritePack, type SpriteAssetKind } from '../../core';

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
    return (
      <span
        aria-hidden="true"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: size,
          height: size,
          borderRadius: 4,
          background: 'var(--surface-2)',
          border: '1px solid var(--border)',
          fontSize: Math.max(9, Math.floor(size * 0.45)),
          color: 'var(--muted)',
          flexShrink: 0,
        }}
      >
        {alt.slice(0, 1).toUpperCase()}
      </span>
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
