import { useMemo, useState } from 'react';
import {
  CATALOG,
  getSpellDisplayName,
  isVisibleUnderSpoilerMode,
  SPELL_BY_ID,
  type LocalSpritePack,
  type WandData,
  type WandSpellEntry,
} from '../../core';
import { AssetIcon } from './AssetIcon';

interface WandEditorCardProps {
  wand: WandData;
  spoilerSafe: boolean;
  discoveredFlags: Set<string>;
  localSprites: LocalSpritePack | null;
  onChange: (next: WandData) => void;
  onDelete?: () => void;
  onDuplicate?: () => void;
}

export function WandEditorCard({
  wand,
  spoilerSafe,
  discoveredFlags,
  localSprites,
  onChange,
  onDelete,
  onDuplicate,
}: WandEditorCardProps) {
  const [newSpellId, setNewSpellId] = useState('LIGHT_BULLET');
  const [newSpellAlwaysCast, setNewSpellAlwaysCast] = useState(false);

  const availableSpells = useMemo(
    () =>
      CATALOG.spells.filter((s) =>
        isVisibleUnderSpoilerMode(
          spoilerSafe,
          s.spoilerLevel,
          discoveredFlags.has(s.flag) || (s.requiresFlag ? discoveredFlags.has(s.requiresFlag) : false),
        ),
      ),
    [spoilerSafe, discoveredFlags],
  );

  const updateField = <K extends keyof WandData>(k: K, v: WandData[K]) => {
    onChange({ ...wand, [k]: v });
  };

  const addSpell = () => {
    const meta = CATALOG.spells.find((s) => s.id === newSpellId);
    const entry: WandSpellEntry = {
      actionId: newSpellId,
      usesRemaining: meta?.maxUses ?? -1,
      permanentlyAttached: newSpellAlwaysCast,
      slotX: wand.spells.length,
    };
    onChange({
      ...wand,
      deckCapacity: Math.max(wand.deckCapacity, wand.spells.length + 1),
      spells: [...wand.spells, entry],
    });
  };

  const removeSpell = (idx: number) => {
    onChange({
      ...wand,
      spells: wand.spells.filter((_, i) => i !== idx).map((s, i) => ({ ...s, slotX: i })),
    });
  };

  const moveSpell = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= wand.spells.length) return;
    const copy = [...wand.spells];
    const tmp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = tmp;
    onChange({
      ...wand,
      spells: copy.map((s, i) => ({ ...s, slotX: i })),
    });
  };

  const toggleAlwaysCast = (idx: number) => {
    onChange({
      ...wand,
      spells: wand.spells.map((s, i) =>
        i === idx ? { ...s, permanentlyAttached: !s.permanentlyAttached } : s,
      ),
    });
  };

  return (
    <div className="card">
      <div className="row-between" style={{ marginBottom: 10 }}>
        <div className="row">
          <AssetIcon
            kind="wand"
            spritePath={wand.spriteFile}
            alt={wand.uiName}
            size={32}
            localSprites={localSprites}
          />
          <input
            type="text"
            value={wand.uiName}
            onChange={(e) => updateField('uiName', e.target.value)}
            style={{ fontWeight: 600, minWidth: 220 }}
            aria-label="Wand name"
          />
          {wand.filename && <span className="badge mono">{wand.filename}</span>}
          <span className="badge">
            {wand.shuffleDeckWhenEmpty ? 'Shuffle: Yes' : 'Shuffle: No'}
          </span>
        </div>
        <div className="row">
          {onDuplicate && (
            <button type="button" onClick={onDuplicate}>
              Duplicate
            </button>
          )}
          {onDelete && (
            <button type="button" className="danger" onClick={onDelete}>
              Delete Wand
            </button>
          )}
        </div>
      </div>

      <div className="grid-4" style={{ marginBottom: 12 }}>
        <div className="field">
          <label>Shuffle</label>
          <select
            value={wand.shuffleDeckWhenEmpty ? '1' : '0'}
            onChange={(e) => updateField('shuffleDeckWhenEmpty', e.target.value === '1')}
          >
            <option value="0">No (Non-shuffle)</option>
            <option value="1">Yes (Shuffle)</option>
          </select>
        </div>
        <div className="field">
          <label>Spells / Cast</label>
          <input
            type="number"
            min={1}
            value={wand.actionsPerRound}
            onChange={(e) => updateField('actionsPerRound', Number(e.target.value) || 1)}
          />
        </div>
        <div className="field">
          <label>Cast Delay (frames, 60=1s)</label>
          <input
            type="number"
            value={wand.fireRateWait}
            onChange={(e) => updateField('fireRateWait', Number(e.target.value) || 0)}
          />
        </div>
        <div className="field">
          <label>Recharge Time (frames)</label>
          <input
            type="number"
            value={wand.reloadTime}
            onChange={(e) => updateField('reloadTime', Number(e.target.value) || 0)}
          />
        </div>
        <div className="field">
          <label>Mana Max</label>
          <input
            type="number"
            value={wand.manaMax}
            onChange={(e) => {
              const v = Number(e.target.value) || 0;
              onChange({ ...wand, manaMax: v, mana: Math.min(wand.mana, v) });
            }}
          />
        </div>
        <div className="field">
          <label>Mana Charge Speed</label>
          <input
            type="number"
            value={wand.manaChargeSpeed}
            onChange={(e) => updateField('manaChargeSpeed', Number(e.target.value) || 0)}
          />
        </div>
        <div className="field">
          <label>Capacity</label>
          <input
            type="number"
            min={1}
            max={26}
            value={wand.deckCapacity}
            onChange={(e) => updateField('deckCapacity', Number(e.target.value) || 1)}
          />
        </div>
        <div className="field">
          <label>Spread (deg) / Speed</label>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input
              type="number"
              step="0.5"
              value={wand.spreadDegrees}
              onChange={(e) => updateField('spreadDegrees', Number(e.target.value) || 0)}
              style={{ width: '50%' }}
            />
            <input
              type="number"
              step="0.05"
              value={wand.speedMultiplier}
              onChange={(e) => updateField('speedMultiplier', Number(e.target.value) || 1)}
              style={{ width: '50%' }}
            />
          </div>
        </div>
      </div>

      <div style={{ marginBottom: 10 }}>
        <div className="muted" style={{ fontSize: '0.8rem', marginBottom: 6 }}>
          Spells ({wand.spells.length} / {wand.deckCapacity}) — gold border = Always-Cast
        </div>
        <div className="row">
          {wand.spells.length === 0 && <span className="muted">No spells attached</span>}
          {wand.spells.map((sp, idx) => (
            <span key={`${sp.actionId}-${idx}`} className={`spell-pill ${sp.permanentlyAttached ? 'always-cast' : ''}`}>
              <AssetIcon
                kind="spell"
                spritePath={SPELL_BY_ID.get(sp.actionId)?.sprite}
                fallbackId={sp.actionId}
                alt={getSpellDisplayName(sp.actionId)}
                size={18}
                localSprites={localSprites}
              />
              <span>
                {getSpellDisplayName(sp.actionId)}{' '}
                <span className="muted mono">({sp.actionId})</span>
              </span>
              {sp.usesRemaining >= 0 && <span className="badge">{sp.usesRemaining}</span>}
              <button
                type="button"
                title="Toggle Always-Cast"
                onClick={() => toggleAlwaysCast(idx)}
                style={{ padding: '1px 5px', fontSize: '0.72rem' }}
              >
                {sp.permanentlyAttached ? 'AC' : 'reg'}
              </button>
              <button
                type="button"
                title="Move left"
                disabled={idx === 0}
                onClick={() => moveSpell(idx, -1)}
                style={{ padding: '1px 5px', fontSize: '0.72rem' }}
              >
                ←
              </button>
              <button
                type="button"
                title="Move right"
                disabled={idx === wand.spells.length - 1}
                onClick={() => moveSpell(idx, 1)}
                style={{ padding: '1px 5px', fontSize: '0.72rem' }}
              >
                →
              </button>
              <button
                type="button"
                className="danger"
                title="Remove spell"
                onClick={() => removeSpell(idx)}
                style={{ padding: '1px 5px', fontSize: '0.72rem' }}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      </div>

      <div className="row">
        <select
          value={newSpellId}
          onChange={(e) => setNewSpellId(e.target.value)}
          style={{ minWidth: 240 }}
        >
          {availableSpells.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.id})
            </option>
          ))}
        </select>
        <label className="row" style={{ fontSize: '0.82rem' }}>
          <input
            type="checkbox"
            checked={newSpellAlwaysCast}
            onChange={(e) => setNewSpellAlwaysCast(e.target.checked)}
          />
          Always-Cast
        </label>
        <button type="button" onClick={addSpell}>
          + Add Spell
        </button>
      </div>
    </div>
  );
}
