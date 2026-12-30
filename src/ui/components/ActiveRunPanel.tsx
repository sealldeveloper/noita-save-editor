import { useMemo, useState } from 'react';
import {
  CATALOG,
  createNewWand,
  getMaterialDisplayName,
  getSpellDisplayName,
  isVisibleUnderSpoilerMode,
  type LocalSpritePack,
  type NoitaSave,
  type PlayerData,
  type WorldStateData,
} from '../../core';
import { WandEditorCard } from './WandEditorCard';

interface ActiveRunPanelProps {
  save: NoitaSave;
  spoilerSafe: boolean;
  localSprites: LocalSpritePack | null;
  onMutate: (updater: (prev: NoitaSave) => NoitaSave) => void;
}

const TELEPORT_PRESETS: Array<{ label: string; x: number; y: number }> = [
  { label: 'Mountain Entrance (Spawn)', x: 227, y: -85 },
  { label: 'Holy Mountain 1 (Coal Pits)', x: -670, y: 1410 },
  { label: 'Holy Mountain 2 (Snowy Depths)', x: -670, y: 2945 },
  { label: 'Holy Mountain 3 (Hiisi Base)', x: -670, y: 4995 },
  { label: 'Holy Mountain 4 (Underground Jungle)', x: -670, y: 6530 },
  { label: 'Holy Mountain 5 (The Vault)', x: -670, y: 8580 },
  { label: 'Holy Mountain 6 (Temple of the Art)', x: -670, y: 10625 },
];

export function ActiveRunPanel({ save, spoilerSafe, localSprites, onMutate }: ActiveRunPanelProps) {
  const [subTab, setSubTab] = useState<'player' | 'wands' | 'flasks' | 'world' | 'session'>('player');
  const [newInvSpell, setNewInvSpell] = useState('LIGHT_BULLET');
  const [newShiftFrom, setNewShiftFrom] = useState('water');
  const [newShiftTo, setNewShiftTo] = useState('gold');
  const [newRunFlag, setNewRunFlag] = useState('');
  const [newLuaKey, setNewLuaKey] = useState('');
  const [newLuaVal, setNewLuaVal] = useState('');
  const [flaskMatAdd, setFlaskMatAdd] = useState('water');
  const [flaskAmtAdd, setFlaskAmtAdd] = useState(500);

  const discoveredFlags = useMemo(() => new Set(save.persistent.flags), [save.persistent.flags]);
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

  const player = save.activeRun.player;
  const ws = save.activeRun.worldState;
  const sn = save.activeRun.sessionNumbers;

  const updatePlayer = (updater: (p: PlayerData) => PlayerData) => {
    onMutate((prev) => {
      if (!prev.activeRun.player) return prev;
      return {
        ...prev,
        activeRun: { ...prev.activeRun, player: updater(prev.activeRun.player) },
      };
    });
  };

  const updateWorldState = (updater: (w: WorldStateData) => WorldStateData) => {
    onMutate((prev) => {
      if (!prev.activeRun.worldState) return prev;
      return {
        ...prev,
        activeRun: { ...prev.activeRun, worldState: updater(prev.activeRun.worldState) },
      };
    });
  };

  if (!player && !ws && !sn) {
    return (
      <div className="card">
        <h2>No Active Run Found</h2>
        <p className="muted">
          This save does not currently have an in-progress run (`player.xml` / `world_state.xml`).
          Start a run in Noita and Save &amp; Quit if you want to edit live player HP, gold, wands,
          flasks, or world state.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="subtabs">
        <button
          type="button"
          className={subTab === 'player' ? 'active' : ''}
          onClick={() => setSubTab('player')}
        >
          Player &amp; Resistances
        </button>
        <button
          type="button"
          className={subTab === 'wands' ? 'active' : ''}
          onClick={() => setSubTab('wands')}
        >
          Wands &amp; Spells ({player?.wands.length ?? 0})
        </button>
        <button
          type="button"
          className={subTab === 'flasks' ? 'active' : ''}
          onClick={() => setSubTab('flasks')}
        >
          Flasks &amp; Pouches ({player?.flasks.length ?? 0})
        </button>
        <button
          type="button"
          className={subTab === 'world' ? 'active' : ''}
          onClick={() => setSubTab('world')}
        >
          World State &amp; Fungal Shifts
        </button>
        <button
          type="button"
          className={subTab === 'session' ? 'active' : ''}
          onClick={() => setSubTab('session')}
        >
          Session / NG+ &amp; Terrain
        </button>
      </div>

      {subTab === 'player' && player && (
        <>
          <div className="card">
            <h3>Vitals, Gold &amp; Position</h3>
            <div className="grid-4" style={{ marginBottom: 14 }}>
              <div className="field">
                <label>Current HP (1/25 scaled automatically)</label>
                <input
                  type="number"
                  step="5"
                  value={player.hp}
                  onChange={(e) => updatePlayer((p) => ({ ...p, hp: Number(e.target.value) || 0 }))}
                />
              </div>
              <div className="field">
                <label>Max HP</label>
                <input
                  type="number"
                  step="25"
                  value={player.maxHp}
                  onChange={(e) => updatePlayer((p) => ({ ...p, maxHp: Number(e.target.value) || 1 }))}
                />
              </div>
              <div className="field">
                <label>Gold</label>
                <input
                  type="number"
                  value={player.gold}
                  onChange={(e) => updatePlayer((p) => ({ ...p, gold: Number(e.target.value) || 0 }))}
                />
              </div>
              <div className="field">
                <label>Infinite Gold Flag</label>
                <select
                  value={player.hasReachedInfiniteGold ? '1' : '0'}
                  onChange={(e) =>
                    updatePlayer((p) => ({ ...p, hasReachedInfiniteGold: e.target.value === '1' }))
                  }
                >
                  <option value="0">No</option>
                  <option value="1">Yes (∞)</option>
                </select>
              </div>
              <div className="field">
                <label>Position X</label>
                <input
                  type="number"
                  step="10"
                  value={player.x}
                  onChange={(e) => updatePlayer((p) => ({ ...p, x: Number(e.target.value) || 0 }))}
                />
              </div>
              <div className="field">
                <label>Position Y</label>
                <input
                  type="number"
                  step="10"
                  value={player.y}
                  onChange={(e) => updatePlayer((p) => ({ ...p, y: Number(e.target.value) || 0 }))}
                />
              </div>
              <div className="field">
                <label>Air in Lungs</label>
                <input
                  type="number"
                  step="0.5"
                  value={player.airInLungs}
                  onChange={(e) =>
                    updatePlayer((p) => ({ ...p, airInLungs: Number(e.target.value) || 0 }))
                  }
                />
              </div>
              <div className="field">
                <label>Max Air in Lungs</label>
                <input
                  type="number"
                  step="0.5"
                  value={player.airInLungsMax}
                  onChange={(e) =>
                    updatePlayer((p) => ({ ...p, airInLungsMax: Number(e.target.value) || 1 }))
                  }
                />
              </div>
            </div>

            <div className="row">
              <button
                type="button"
                onClick={() => updatePlayer((p) => ({ ...p, hp: p.maxHp }))}
              >
                Full Heal
              </button>
              <select
                defaultValue=""
                onChange={(e) => {
                  const preset = TELEPORT_PRESETS[Number(e.target.value)];
                  if (preset) {
                    updatePlayer((p) => ({ ...p, x: preset.x, y: preset.y }));
                  }
                  e.target.value = '';
                }}
              >
                <option value="">Teleport to preset...</option>
                {TELEPORT_PRESETS.map((tp, idx) => (
                  <option key={tp.label} value={idx}>
                    {tp.label} ({tp.x}, {tp.y})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="card">
            <h3>Damage Multipliers (0 = Immune, 1 = Normal)</h3>
            <div className="grid-4">
              {Object.entries(player.damageMultipliers)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([key, val]) => (
                  <div key={key} className="field">
                    <label>{key}</label>
                    <input
                      type="number"
                      step="0.1"
                      value={val}
                      onChange={(e) =>
                        updatePlayer((p) => ({
                          ...p,
                          damageMultipliers: {
                            ...p.damageMultipliers,
                            [key]: Number(e.target.value),
                          },
                        }))
                      }
                    />
                  </div>
                ))}
            </div>
          </div>
        </>
      )}

      {subTab === 'wands' && player && (
        <div>
          <div className="row-between" style={{ marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Equipped Wands ({player.wands.length})</h3>
            <button
              type="button"
              className="primary"
              onClick={() =>
                updatePlayer((p) => ({
                  ...p,
                  wands: [...p.wands, createNewWand(`wand_${Date.now()}`)],
                }))
              }
            >
              + Add New Wand
            </button>
          </div>

          {player.wands.map((wand, idx) => (
            <WandEditorCard
              key={wand.id}
              wand={wand}
              spoilerSafe={spoilerSafe}
              discoveredFlags={discoveredFlags}
              localSprites={localSprites}
              onChange={(next) =>
                updatePlayer((p) => ({
                  ...p,
                  wands: p.wands.map((w, i) => (i === idx ? next : w)),
                }))
              }
              onDuplicate={() =>
                updatePlayer((p) => ({
                  ...p,
                  wands: [
                    ...p.wands,
                    {
                      ...wand,
                      id: `wand_${Date.now()}`,
                      uiName: `${wand.uiName} (Copy)`,
                      spells: wand.spells.map((s) => ({ ...s })),
                    },
                  ],
                }))
              }
              onDelete={() =>
                updatePlayer((p) => ({
                  ...p,
                  wands: p.wands.filter((_, i) => i !== idx),
                }))
              }
            />
          ))}

          <div className="card">
            <h3>Inventory Spells ({player.inventorySpells.length})</h3>
            <div className="row" style={{ marginBottom: 10 }}>
              {player.inventorySpells.length === 0 && (
                <span className="muted">No spells stored in inventory_full.</span>
              )}
              {player.inventorySpells.map((sp, idx) => (
                <span key={`${sp.actionId}-${idx}`} className="spell-pill">
                  <span>
                    {getSpellDisplayName(sp.actionId)}{' '}
                    <span className="muted mono">({sp.actionId})</span>
                  </span>
                  <button
                    type="button"
                    className="danger"
                    onClick={() =>
                      updatePlayer((p) => ({
                        ...p,
                        inventorySpells: p.inventorySpells.filter((_, i) => i !== idx),
                      }))
                    }
                    style={{ padding: '1px 5px' }}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div className="row">
              <select
                value={newInvSpell}
                onChange={(e) => setNewInvSpell(e.target.value)}
                style={{ minWidth: 240 }}
              >
                {availableSpells.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.id})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  const meta = CATALOG.spells.find((s) => s.id === newInvSpell);
                  updatePlayer((p) => ({
                    ...p,
                    inventorySpells: [
                      ...p.inventorySpells,
                      {
                        actionId: newInvSpell,
                        usesRemaining: meta?.maxUses ?? -1,
                        permanentlyAttached: false,
                        slotX: p.inventorySpells.length,
                      },
                    ],
                  }));
                }}
              >
                + Add Inventory Spell
              </button>
            </div>
          </div>
        </div>
      )}

      {subTab === 'flasks' && player && (
        <div>
          {player.flasks.length === 0 ? (
            <div className="card">
              <p className="muted">No flasks or material pouches found in quick inventory.</p>
            </div>
          ) : (
            player.flasks.map((fl, idx) => (
              <div key={fl.id} className="card">
                <div className="row-between" style={{ marginBottom: 10 }}>
                  <div>
                    <strong>{fl.entityName}</strong>{' '}
                    <span className="badge mono">Slot {fl.slotX}</span>{' '}
                    <span className="badge">Capacity: {fl.barrelSize}</span>
                  </div>
                </div>
                <div className="grid-3" style={{ marginBottom: 10 }}>
                  {Object.entries(fl.materials).map(([mat, amt]) => (
                    <div key={mat} className="stat-tile row-between">
                      <div>
                        <strong>{getMaterialDisplayName(mat)}</strong>
                        <div className="muted mono" style={{ fontSize: '0.75rem' }}>
                          {mat}
                        </div>
                      </div>
                      <div className="row">
                        <input
                          type="number"
                          min={0}
                          value={amt}
                          style={{ width: 84 }}
                          onChange={(e) => {
                            const nextAmt = Math.max(0, Number(e.target.value) || 0);
                            updatePlayer((p) => ({
                              ...p,
                              flasks: p.flasks.map((f, i) => {
                                if (i !== idx) return f;
                                const nextMats = { ...f.materials };
                                if (nextAmt === 0) delete nextMats[mat];
                                else nextMats[mat] = nextAmt;
                                return { ...f, materials: nextMats };
                              }),
                            }));
                          }}
                        />
                        <button
                          type="button"
                          className="danger"
                          onClick={() =>
                            updatePlayer((p) => ({
                              ...p,
                              flasks: p.flasks.map((f, i) => {
                                if (i !== idx) return f;
                                const nextMats = { ...f.materials };
                                delete nextMats[mat];
                                return { ...f, materials: nextMats };
                              }),
                            }))
                          }
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="row">
                  <select
                    value={flaskMatAdd}
                    onChange={(e) => setFlaskMatAdd(e.target.value)}
                    style={{ minWidth: 220 }}
                  >
                    {CATALOG.materials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.id})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={flaskAmtAdd}
                    onChange={(e) => setFlaskAmtAdd(Number(e.target.value) || 100)}
                    style={{ width: 100 }}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updatePlayer((p) => ({
                        ...p,
                        flasks: p.flasks.map((f, i) =>
                          i === idx
                            ? {
                                ...f,
                                materials: {
                                  ...f.materials,
                                  [flaskMatAdd]: (f.materials[flaskMatAdd] ?? 0) + flaskAmtAdd,
                                },
                              }
                            : f,
                        ),
                      }))
                    }
                  >
                    + Add Material
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'world' && ws && (
        <div>
          <div className="card">
            <h3>Environment &amp; Time</h3>
            <div className="grid-4">
              <div className="field">
                <label>Time of Day (0..1)</label>
                <input
                  type="number"
                  step="0.05"
                  value={ws.time}
                  onChange={(e) => updateWorldState((w) => ({ ...w, time: Number(e.target.value) || 0 }))}
                />
              </div>
              <div className="field">
                <label>Day Count</label>
                <input
                  type="number"
                  value={ws.dayCount}
                  onChange={(e) =>
                    updateWorldState((w) => ({ ...w, dayCount: Number(e.target.value) || 0 }))
                  }
                />
              </div>
              <div className="field">
                <label>Rain (0..1)</label>
                <input
                  type="number"
                  step="0.1"
                  value={ws.rain}
                  onChange={(e) => updateWorldState((w) => ({ ...w, rain: Number(e.target.value) || 0 }))}
                />
              </div>
              <div className="field">
                <label>Fog (0..1)</label>
                <input
                  type="number"
                  step="0.1"
                  value={ws.fog}
                  onChange={(e) => updateWorldState((w) => ({ ...w, fog: Number(e.target.value) || 0 }))}
                />
              </div>
            </div>
          </div>

          <div className="card">
            <h3>Fungal Shifts ({ws.changedMaterials.length})</h3>
            {ws.changedMaterials.length === 0 ? (
              <p className="muted">No fungal material transformations active in this run.</p>
            ) : (
              <div className="table-wrap" style={{ marginBottom: 10 }}>
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>From Material</th>
                      <th>To Material</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {ws.changedMaterials.map((sh, i) => (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        <td>
                          {getMaterialDisplayName(sh.from)}{' '}
                          <span className="muted mono">({sh.from})</span>
                        </td>
                        <td>
                          {getMaterialDisplayName(sh.to)}{' '}
                          <span className="muted mono">({sh.to})</span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="danger"
                            onClick={() =>
                              updateWorldState((w) => ({
                                ...w,
                                changedMaterials: w.changedMaterials.filter((_, idx) => idx !== i),
                              }))
                            }
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="row">
              <select value={newShiftFrom} onChange={(e) => setNewShiftFrom(e.target.value)}>
                {CATALOG.materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    From: {m.name} ({m.id})
                  </option>
                ))}
              </select>
              <span>→</span>
              <select value={newShiftTo} onChange={(e) => setNewShiftTo(e.target.value)}>
                {CATALOG.materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    To: {m.name} ({m.id})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  updateWorldState((w) => ({
                    ...w,
                    changedMaterials: [...w.changedMaterials, { from: newShiftFrom, to: newShiftTo }],
                  }))
                }
              >
                + Add Shift
              </button>
            </div>
          </div>

          <div className="grid-2">
            <div className="card">
              <h3>Run Flags ({ws.flags.length})</h3>
              <div className="row" style={{ marginBottom: 10 }}>
                {ws.flags.map((fl) => (
                  <span key={fl} className="spell-pill mono">
                    {fl}
                    <button
                      type="button"
                      className="danger"
                      onClick={() =>
                        updateWorldState((w) => ({ ...w, flags: w.flags.filter((f) => f !== fl) }))
                      }
                      style={{ padding: '1px 5px' }}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className="row">
                <input
                  type="text"
                  placeholder="Add run flag..."
                  value={newRunFlag}
                  onChange={(e) => setNewRunFlag(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => {
                    const v = newRunFlag.trim();
                    if (!v) return;
                    updateWorldState((w) => ({
                      ...w,
                      flags: w.flags.includes(v) ? w.flags : [...w.flags, v],
                    }));
                    setNewRunFlag('');
                  }}
                >
                  + Add
                </button>
              </div>
            </div>

            <div className="card">
              <h3>Lua Globals ({Object.keys(ws.luaGlobals).length})</h3>
              <div className="table-wrap" style={{ maxHeight: 260, marginBottom: 10 }}>
                <table>
                  <thead>
                    <tr>
                      <th>Key</th>
                      <th>Value</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(ws.luaGlobals)
                      .sort(([a], [b]) => a.localeCompare(b))
                      .map(([k, v]) => (
                        <tr key={k}>
                          <td className="mono">{k}</td>
                          <td>
                            <input
                              type="text"
                              value={v}
                              onChange={(e) =>
                                updateWorldState((w) => ({
                                  ...w,
                                  luaGlobals: { ...w.luaGlobals, [k]: e.target.value },
                                }))
                              }
                            />
                          </td>
                          <td>
                            <button
                              type="button"
                              className="danger"
                              onClick={() =>
                                updateWorldState((w) => {
                                  const next = { ...w.luaGlobals };
                                  delete next[k];
                                  return { ...w, luaGlobals: next };
                                })
                              }
                            >
                              ×
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              <div className="row">
                <input
                  type="text"
                  placeholder="Global key"
                  value={newLuaKey}
                  onChange={(e) => setNewLuaKey(e.target.value)}
                />
                <input
                  type="text"
                  placeholder="Value"
                  value={newLuaVal}
                  onChange={(e) => setNewLuaVal(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => {
                    const k = newLuaKey.trim();
                    if (!k) return;
                    updateWorldState((w) => ({
                      ...w,
                      luaGlobals: { ...w.luaGlobals, [k]: newLuaVal },
                    }));
                    setNewLuaKey('');
                    setNewLuaVal('');
                  }}
                >
                  + Set
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'session' && (
        <div>
          <div className="card">
            <h3>Terrain Chunks (`world/`)</h3>
            <p className="muted" style={{ marginTop: 0 }}>
              Loaded terrain files: <strong>{save.activeRun.worldFilesCount}</strong> (
              {(save.activeRun.worldBytes / 1024 / 1024).toFixed(2)} MB). Clearing `world/` on export
              regenerates the map while keeping your player, wands, and perks.
            </p>
            <label className="row">
              <input
                type="checkbox"
                checked={save.activeRun.clearWorldOnExport}
                onChange={(e) =>
                  onMutate((prev) => ({
                    ...prev,
                    activeRun: { ...prev.activeRun, clearWorldOnExport: e.target.checked },
                  }))
                }
              />
              Clear `world/` terrain chunks on export (force world regeneration)
            </label>
          </div>

          {sn && (
            <div className="card">
              <h3>Session Numbers (`session_numbers.salakieli`)</h3>
              <div className="grid-3">
                {Object.entries(sn.attrs).map(([k, v]) => (
                  <div key={k} className="field">
                    <label className="mono">{k}</label>
                    <input
                      type="text"
                      value={v}
                      onChange={(e) =>
                        onMutate((prev) =>
                          prev.activeRun.sessionNumbers
                            ? {
                                ...prev,
                                activeRun: {
                                  ...prev.activeRun,
                                  sessionNumbers: {
                                    ...prev.activeRun.sessionNumbers,
                                    attrs: {
                                      ...prev.activeRun.sessionNumbers.attrs,
                                      [k]: e.target.value,
                                    },
                                  },
                                },
                              }
                            : prev,
                        )
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
