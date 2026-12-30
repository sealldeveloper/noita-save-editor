import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { CatalogPicker } from './CatalogPicker';
import { useState } from 'react';
import {
  CATALOG,
  getSpellDisplayName,
  SPELL_BY_ID,
  type LocalSpritePack,
  type WandData,
  type WandSpellEntry,
} from '../../core';
import { AssetIcon } from './AssetIcon';

interface WandEditorCardProps {
  wand: WandData;
  localSprites: LocalSpritePack | null;
  onChange: (next: WandData) => void;
  onDelete?: () => void;
  onDuplicate?: () => void;
}

export function WandEditorCard({
  wand,
  localSprites,
  onChange,
  onDelete,
  onDuplicate,
}: WandEditorCardProps) {
  const [newSpellId, setNewSpellId] = useState('LIGHT_BULLET');
  const [newSpellAlwaysCast, setNewSpellAlwaysCast] = useState(false);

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
    <div className="card wand">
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
            className="wand-name"
            aria-label="Wand name"
          />
          {wand.filename && <span className="badge mono">{wand.filename}</span>}
        </div>
        <div className="row">
          {onDuplicate && (
            <button type="button" onClick={onDuplicate}>
              Duplicate
            </button>
          )}
          {onDelete && (
            <button type="button" className="danger" onClick={onDelete}>
              Delete wand
            </button>
          )}
        </div>
      </div>

      <div className="grid-4" style={{ marginBottom: 12 }}>
        <label className="field">
          <span>Shuffle</span>
          <select
            value={wand.shuffleDeckWhenEmpty ? '1' : '0'}
            onChange={(e) => updateField('shuffleDeckWhenEmpty', e.target.value === '1')}
          >
            <option value="0">No (Non-shuffle)</option>
            <option value="1">Yes (Shuffle)</option>
          </select>
        </label>
        <label className="field">
          <span>Spells per cast</span>
          <input
            type="number"
            min={1}
            value={wand.actionsPerRound}
            onChange={(e) => updateField('actionsPerRound', Number(e.target.value) || 1)}
          />
        </label>
        <label className="field">
          <span>Cast delay (frames)</span>
          <input
            type="number"
            value={wand.fireRateWait}
            onChange={(e) => updateField('fireRateWait', Number(e.target.value) || 0)}
          />
        </label>
        <label className="field">
          <span>Recharge (frames)</span>
          <input
            type="number"
            value={wand.reloadTime}
            onChange={(e) => updateField('reloadTime', Number(e.target.value) || 0)}
          />
        </label>
        <label className="field">
          <span>Max mana</span>
          <input
            type="number"
            value={wand.manaMax}
            onChange={(e) => {
              const v = Number(e.target.value) || 0;
              onChange({ ...wand, manaMax: v, mana: Math.min(wand.mana, v) });
            }}
          />
        </label>
        <label className="field">
          <span>Mana recharge</span>
          <input
            type="number"
            value={wand.manaChargeSpeed}
            onChange={(e) => updateField('manaChargeSpeed', Number(e.target.value) || 0)}
          />
        </label>
        <label className="field">
          <span>Capacity</span>
          <input
            type="number"
            min={1}
            max={26}
            value={wand.deckCapacity}
            onChange={(e) => updateField('deckCapacity', Number(e.target.value) || 1)}
          />
        </label>
        <div className="field">
          <span>Spread (°) / speed</span>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input
              type="number"
              step="0.5"
              value={wand.spreadDegrees}
              onChange={(e) => updateField('spreadDegrees', Number(e.target.value) || 0)}
              aria-label="Spread (degrees)"
            />
            <input
              type="number"
              step="0.05"
              value={wand.speedMultiplier}
              onChange={(e) => updateField('speedMultiplier', Number(e.target.value) || 1)}
              aria-label="Speed"
            />
          </div>
        </div>
      </div>

      <section className="deck">
        <h3>
          Spell order{' '}
          <small>
            {wand.spells.length} / {wand.deckCapacity}
          </small>
        </h3>
        {wand.spells.length === 0 && <span className="muted">No spells attached</span>}
        {wand.spells.map((sp, idx) => (
          <span
            key={`${sp.actionId}-${idx}`}
            className={`spell-line ${sp.permanentlyAttached ? 'always-cast' : ''}`}
          >
            <AssetIcon
              kind="spell"
              spritePath={SPELL_BY_ID.get(sp.actionId)?.sprite}
              fallbackId={sp.actionId}
              alt={getSpellDisplayName(sp.actionId)}
              size={18}
              localSprites={localSprites}
            />
            <span>
              {getSpellDisplayName(sp.actionId)} <small className="mono">{sp.actionId}</small>
            </span>
            {sp.usesRemaining >= 0 && <span className="badge">{sp.usesRemaining}</span>}
            <span className="spell-actions">
              <button
                type="button"
                aria-pressed={sp.permanentlyAttached}
                title="Toggle always cast"
                onClick={() => toggleAlwaysCast(idx)}
              >
                Always cast
              </button>
              <button
                type="button"
                title="Move up"
                disabled={idx === 0}
                onClick={() => moveSpell(idx, -1)}
              >
                <ArrowUp />
              </button>
              <button
                type="button"
                title="Move down"
                disabled={idx === wand.spells.length - 1}
                onClick={() => moveSpell(idx, 1)}
              >
                <ArrowDown />
              </button>
              <button
                type="button"
                className="danger"
                title="Remove spell"
                onClick={() => removeSpell(idx)}
              >
                <X />
              </button>
            </span>
          </span>
        ))}
      </section>

      <div className="row">
        <CatalogPicker
          kind="spell"
          label="Wand spell"
          value={newSpellId}
          onChange={setNewSpellId}
          localSprites={localSprites}
        />
        <label className="row" style={{ fontSize: '0.82rem' }}>
          <input
            type="checkbox"
            checked={newSpellAlwaysCast}
            onChange={(e) => setNewSpellAlwaysCast(e.target.checked)}
          />
          Always cast
        </label>
        <button type="button" onClick={addSpell}>
          + Add spell
        </button>
      </div>
    </div>
  );
}
