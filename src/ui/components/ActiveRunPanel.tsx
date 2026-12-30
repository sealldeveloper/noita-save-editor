import { CatalogPicker } from './CatalogPicker';
import { useState } from 'react';
import {
  CATALOG,
  createNewWand,
  getMaterialDisplayName,
  getSpellDisplayName,
  type LocalSpritePack,
  type NoitaSave,
  type PlayerData,
  type WorldStateData,
} from '../../core';
import { WandEditorCard } from './WandEditorCard';

interface ActiveRunPanelProps {
  save: NoitaSave;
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

export function ActiveRunPanel({ save, localSprites, onMutate }: ActiveRunPanelProps) {
  const [subTab, setSubTab] = useState<'player' | 'wands' | 'flasks' | 'world' | 'session'>(
    save.activeRun.player ? 'player' : save.activeRun.worldState ? 'world' : 'session',
  );
  const [newInvSpell, setNewInvSpell] = useState('LIGHT_BULLET');
  const [newShiftFrom, setNewShiftFrom] = useState('water');
  const [newShiftTo, setNewShiftTo] = useState('gold');
  const [newRunFlag, setNewRunFlag] = useState('');
  const [newLuaKey, setNewLuaKey] = useState('');
  const [newLuaVal, setNewLuaVal] = useState('');
  const [flaskMatAdd, setFlaskMatAdd] = useState('water');
  const [flaskAmtAdd, setFlaskAmtAdd] = useState(500);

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

  if (!player && !ws && !sn && !save.activeRun.worldFilesCount) {
    return (
      <div className="empty">
        <h2>No active run</h2>
        <p>Start a run in Noita and choose Save &amp; Quit to edit your player and world here.</p>
      </div>
    );
  }
  return (
    <div>
      <nav className="subtabs" aria-label="Run sections">
        {(
          [
            ['player', 'Player', player],
            ['wands', 'Wands', player],
            ['flasks', 'Flasks', player],
            ['world', 'World', ws],
            ['session', 'Session', true],
          ] as const
        ).map(
          ([key, name, available]) =>
            available && (
              <button
                key={key}
                aria-current={key === subTab ? 'page' : undefined}
                onClick={() => setSubTab(key)}
              >
                {name}
              </button>
            ),
        )}
      </nav>
      {subTab === 'player' && player && (
        <>
          <div className="card">
            <h3>Health, gold &amp; position</h3>
            <div className="grid-4" style={{ marginBottom: 14 }}>
              <label className="field">
                <span>Health</span>
                <input
                  type="number"
                  step="5"
                  value={player.hp}
                  onChange={(e) => updatePlayer((p) => ({ ...p, hp: Number(e.target.value) || 0 }))}
                />
              </label>
              <label className="field">
                <span>Max health</span>
                <input
                  type="number"
                  step="25"
                  value={player.maxHp}
                  onChange={(e) =>
                    updatePlayer((p) => ({ ...p, maxHp: Number(e.target.value) || 1 }))
                  }
                />
              </label>
              <label className="field">
                <span>Gold</span>
                <input
                  type="number"
                  value={player.gold}
                  onChange={(e) =>
                    updatePlayer((p) => ({ ...p, gold: Number(e.target.value) || 0 }))
                  }
                />
              </label>
              <label className="field">
                <span>Infinite gold</span>
                <select
                  value={player.hasReachedInfiniteGold ? '1' : '0'}
                  onChange={(e) =>
                    updatePlayer((p) => ({ ...p, hasReachedInfiniteGold: e.target.value === '1' }))
                  }
                >
                  <option value="0">No</option>
                  <option value="1">Yes (∞)</option>
                </select>
              </label>
              <label className="field">
                <span>Position X</span>
                <input
                  type="number"
                  step="10"
                  value={player.x}
                  onChange={(e) => updatePlayer((p) => ({ ...p, x: Number(e.target.value) || 0 }))}
                />
              </label>
              <label className="field">
                <span>Position Y</span>
                <input
                  type="number"
                  step="10"
                  value={player.y}
                  onChange={(e) => updatePlayer((p) => ({ ...p, y: Number(e.target.value) || 0 }))}
                />
              </label>
              <label className="field">
                <span>Air</span>
                <input
                  type="number"
                  step="0.5"
                  value={player.airInLungs}
                  onChange={(e) =>
                    updatePlayer((p) => ({ ...p, airInLungs: Number(e.target.value) || 0 }))
                  }
                />
              </label>
              <label className="field">
                <span>Max air</span>
                <input
                  type="number"
                  step="0.5"
                  value={player.airInLungsMax}
                  onChange={(e) =>
                    updatePlayer((p) => ({ ...p, airInLungsMax: Number(e.target.value) || 1 }))
                  }
                />
              </label>
            </div>

            <div className="row">
              <button type="button" onClick={() => updatePlayer((p) => ({ ...p, hp: p.maxHp }))}>
                Full heal
              </button>
              <select
                aria-label="Move player to"
                defaultValue=""
                onChange={(e) => {
                  if (!e.target.value) return;
                  const preset = TELEPORT_PRESETS[Number(e.target.value)];
                  if (preset) {
                    updatePlayer((p) => ({ ...p, x: preset.x, y: preset.y }));
                  }
                  e.target.value = '';
                }}
              >
                <option value="">Move player to…</option>
                {TELEPORT_PRESETS.map((tp, idx) => (
                  <option key={tp.label} value={idx}>
                    {tp.label} ({tp.x}, {tp.y})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="card">
            <h3>Damage multipliers</h3>
            <p className="description">Set a value to 0 for immunity or 1 for normal damage.</p>
            <div className="grid-4">
              {Object.entries(player.damageMultipliers)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([key, val]) => (
                  <label key={key} className="field">
                    <span>{key.replaceAll('_', ' ')}</span>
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
                  </label>
                ))}
            </div>
          </div>
        </>
      )}

      {subTab === 'wands' && player && (
        <div>
          <div className="row-between" style={{ marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Equipped wands ({player.wands.length})</h3>
            <button
              type="button"
              onClick={() =>
                updatePlayer((p) => ({
                  ...p,
                  wands: [...p.wands, createNewWand(`wand_${Date.now()}`)],
                }))
              }
            >
              + Add wand
            </button>
          </div>

          {player.wands.map((wand, idx) => (
            <WandEditorCard
              key={wand.id}
              wand={wand}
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
            <h3>Inventory spells ({player.inventorySpells.length})</h3>
            <div className="row" style={{ marginBottom: 10 }}>
              {player.inventorySpells.length === 0 && (
                <span className="muted">No loose spells in your inventory.</span>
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
                    aria-label="Remove"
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
              <CatalogPicker
                kind="spell"
                label="Inventory spell"
                value={newInvSpell}
                onChange={setNewInvSpell}
                localSprites={localSprites}
              />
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
                + Add inventory spell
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
                          aria-label={getMaterialDisplayName(mat)}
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
                          aria-label="Remove"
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
                  <CatalogPicker
                    kind="material"
                    label="Flask material"
                    value={flaskMatAdd}
                    onChange={setFlaskMatAdd}
                    localSprites={localSprites}
                  />
                  <input
                    type="number"
                    min={1}
                    aria-label="Amount to add"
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
                    + Add material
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
            <h3>Environment</h3>
            <div className="grid-4">
              <label className="field">
                <span>Time of day (0–1)</span>
                <input
                  type="number"
                  step="0.05"
                  value={ws.time}
                  onChange={(e) =>
                    updateWorldState((w) => ({ ...w, time: Number(e.target.value) || 0 }))
                  }
                />
              </label>
              <label className="field">
                <span>Days</span>
                <input
                  type="number"
                  value={ws.dayCount}
                  onChange={(e) =>
                    updateWorldState((w) => ({ ...w, dayCount: Number(e.target.value) || 0 }))
                  }
                />
              </label>
              <label className="field">
                <span>Rain (0–1)</span>
                <input
                  type="number"
                  step="0.1"
                  value={ws.rain}
                  onChange={(e) =>
                    updateWorldState((w) => ({ ...w, rain: Number(e.target.value) || 0 }))
                  }
                />
              </label>
              <label className="field">
                <span>Fog (0–1)</span>
                <input
                  type="number"
                  step="0.1"
                  value={ws.fog}
                  onChange={(e) =>
                    updateWorldState((w) => ({ ...w, fog: Number(e.target.value) || 0 }))
                  }
                />
              </label>
            </div>
          </div>

          <div className="card">
            <h3>Fungal shifts ({ws.changedMaterials.length})</h3>
            {ws.changedMaterials.length === 0 ? (
              <p className="muted">No fungal material transformations active in this run.</p>
            ) : (
              <div className="table-wrap" style={{ marginBottom: 10 }}>
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>From</th>
                      <th>To</th>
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
                            aria-label="Remove"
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
            <div className="row shift">
              <CatalogPicker
                kind="material"
                label="Original material"
                value={newShiftFrom}
                onChange={setNewShiftFrom}
                localSprites={localSprites}
              />
              <span aria-hidden="true">→</span>
              <CatalogPicker
                kind="material"
                label="Replacement material"
                value={newShiftTo}
                onChange={setNewShiftTo}
                localSprites={localSprites}
              />
              <button
                type="button"
                onClick={() =>
                  updateWorldState((w) => ({
                    ...w,
                    changedMaterials: [
                      ...w.changedMaterials,
                      { from: newShiftFrom, to: newShiftTo },
                    ],
                  }))
                }
              >
                + Add shift
              </button>
            </div>
          </div>

          <div className="grid-2">
            <div className="card">
              <h3>Run flags ({ws.flags.length})</h3>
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
              <h3>Lua globals ({Object.keys(ws.luaGlobals).length})</h3>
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
                              aria-label={k}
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
                              aria-label="Remove"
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
            <h3>Terrain</h3>
            <p className="muted" style={{ marginTop: 0 }}>
              <strong>{save.activeRun.worldFilesCount}</strong> world files (
              {(save.activeRun.worldBytes / 1024 / 1024).toFixed(2)} MB). Clearing terrain
              regenerates the map while keeping your player, wands, and perks.
            </p>
            <label className="row terrain">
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
              Clear terrain on export
            </label>
          </div>

          {sn && (
            <div className="card">
              <h3>Session &amp; New Game+</h3>
              <div className="grid-3">
                {Object.entries(sn.attrs).map(([k, v]) => (
                  <label key={k} className="field">
                    <span className="mono">{k}</span>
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
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
