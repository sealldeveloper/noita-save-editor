import { useMemo, useState } from 'react';
import {
  CATALOG,
  FLAG_BY_ID,
  isVisibleUnderSpoilerMode,
  type EnemyStatsData,
  type LocalSpritePack,
  type NoitaSave,
} from '../../core';
import { AssetIcon } from './AssetIcon';

interface ProgressPanelProps {
  save: NoitaSave;
  spoilerSafe: boolean;
  localSprites: LocalSpritePack | null;
  onMutate: (updater: (prev: NoitaSave) => NoitaSave) => void;
}

type ProgressSubTab = 'spells' | 'perks' | 'enemies' | 'orbs' | 'flags';

export function ProgressPanel({ save, spoilerSafe, localSprites, onMutate }: ProgressPanelProps) {
  const [subTab, setSubTab] = useState<ProgressSubTab>('spells');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'discovered' | 'missing'>('all');
  const [progressEnemiesOnly, setProgressEnemiesOnly] = useState(true);
  const [flagCategory, setFlagCategory] = useState<string>('all');
  const [customOrb, setCustomOrb] = useState('');
  const [customFlag, setCustomFlag] = useState('');

  const flagSet = useMemo(() => new Set(save.persistent.flags), [save.persistent.flags]);
  const orbSet = useMemo(() => new Set(save.persistent.orbs), [save.persistent.orbs]);
  const q = search.trim().toLowerCase();

  const toggleFlag = (flag: string, nextOn?: boolean) => {
    onMutate((prev) => {
      const s = new Set(prev.persistent.flags);
      const enable = nextOn ?? !s.has(flag);
      if (enable) s.add(flag);
      else s.delete(flag);
      return {
        ...prev,
        persistent: { ...prev.persistent, flags: Array.from(s).sort() },
      };
    });
  };

  const setKeyValueStat = (key: string, value: number) => {
    onMutate((prev) => {
      if (!prev.gameStats) return prev;
      const nextKv = { ...prev.gameStats.keyValueStats };
      if (value <= 0) delete nextKv[key];
      else nextKv[key] = Math.floor(value);
      return {
        ...prev,
        gameStats: { ...prev.gameStats, keyValueStats: nextKv },
      };
    });
  };

  const toggleOrb = (orbId: string) => {
    onMutate((prev) => {
      const s = new Set(prev.persistent.orbs);
      if (s.has(orbId)) s.delete(orbId);
      else s.add(orbId);
      const sorted = Array.from(s).sort((a, b) => {
        const na = Number(a);
        const nb = Number(b);
        return Number.isFinite(na) && Number.isFinite(nb) ? na - nb : a.localeCompare(b);
      });
      return {
        ...prev,
        persistent: { ...prev.persistent, orbs: sorted },
      };
    });
  };

  const updateEnemyStat = (enemyId: string, patch: Partial<EnemyStatsData>) => {
    onMutate((prev) => {
      const cur: EnemyStatsData = prev.enemyStats[enemyId] ?? {
        enemyId,
        deaths: 0,
        kills: 0,
        playerKills: 0,
        playerProjectileCount: 0,
        deathMap: {},
        killMap: {},
      };
      const next = { ...cur, ...patch };
      const nextEnemyStats = { ...prev.enemyStats, [enemyId]: next };
      const nextGameStats = prev.gameStats
        ? {
            ...prev.gameStats,
            keyValueStats: {
              ...prev.gameStats.keyValueStats,
              [enemyId]: Math.max(next.deaths, prev.gameStats.keyValueStats[enemyId] ?? 0),
            },
          }
        : prev.gameStats;
      return { ...prev, enemyStats: nextEnemyStats, gameStats: nextGameStats };
    });
  };

  // Spells view
  const spellState = useMemo(() => {
    let hiddenCount = 0;
    const rows = CATALOG.spells.filter((sp) => {
      const disc = flagSet.has(sp.flag);
      const unlocked = !sp.requiresFlag || flagSet.has(sp.requiresFlag);
      if (!isVisibleUnderSpoilerMode(spoilerSafe, sp.spoilerLevel, disc || (Boolean(sp.requiresFlag) && unlocked))) {
        hiddenCount++;
        return false;
      }
      if (filterMode === 'discovered' && !disc) return false;
      if (filterMode === 'missing' && disc) return false;
      if (q && !sp.name.toLowerCase().includes(q) && !sp.id.toLowerCase().includes(q) && !sp.type.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return { rows, hiddenCount };
  }, [flagSet, spoilerSafe, filterMode, q]);

  // Perks view
  const perkState = useMemo(() => {
    let hiddenCount = 0;
    const rows = CATALOG.perks.filter((pk) => {
      const disc = flagSet.has(pk.flag);
      if (!isVisibleUnderSpoilerMode(spoilerSafe, pk.spoilerLevel, disc)) {
        hiddenCount++;
        return false;
      }
      if (filterMode === 'discovered' && !disc) return false;
      if (filterMode === 'missing' && disc) return false;
      if (q && !pk.name.toLowerCase().includes(q) && !pk.id.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return { rows, hiddenCount };
  }, [flagSet, spoilerSafe, filterMode, q]);

  // Enemies view
  const enemyState = useMemo(() => {
    let hiddenCount = 0;
    const rows = CATALOG.enemies.filter((en) => {
      if (progressEnemiesOnly && !en.inProgressMenu) return false;
      const st = save.enemyStats[en.id];
      const kv = save.gameStats?.keyValueStats[en.id] ?? 0;
      const seen = Boolean(st && (st.deaths > 0 || st.kills > 0 || st.playerKills > 0)) || kv > 0;
      if (!isVisibleUnderSpoilerMode(spoilerSafe, en.spoilerLevel, seen)) {
        hiddenCount++;
        return false;
      }
      if (filterMode === 'discovered' && !seen) return false;
      if (filterMode === 'missing' && seen) return false;
      if (q && !en.name.toLowerCase().includes(q) && !en.id.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return { rows, hiddenCount };
  }, [progressEnemiesOnly, save.enemyStats, save.gameStats, spoilerSafe, filterMode, q]);

  // Orbs view
  const orbState = useMemo(() => {
    let hiddenCount = 0;
    const rows = CATALOG.orbs.filter((orb) => {
      const has = orbSet.has(orb.id);
      if (!isVisibleUnderSpoilerMode(spoilerSafe, orb.spoilerLevel, has)) {
        hiddenCount++;
        return false;
      }
      return true;
    });
    const knownOrbIds = new Set(CATALOG.orbs.map((o) => o.id));
    const customOrbs = save.persistent.orbs.filter((id) => !knownOrbIds.has(id));
    return { rows, hiddenCount, customOrbs };
  }, [orbSet, spoilerSafe, save.persistent.orbs]);

  // Persistent flags view (non-action, non-perk_picked)
  const flagState = useMemo(() => {
    let hiddenCount = 0;
    const rows = CATALOG.flags.filter((fl) => {
      const has = flagSet.has(fl.id);
      if (!isVisibleUnderSpoilerMode(spoilerSafe, fl.spoilerLevel, has)) {
        hiddenCount++;
        return false;
      }
      if (flagCategory !== 'all' && fl.category !== flagCategory) return false;
      if (filterMode === 'discovered' && !has) return false;
      if (filterMode === 'missing' && has) return false;
      if (
        q &&
        !fl.id.toLowerCase().includes(q) &&
        !fl.label.toLowerCase().includes(q) &&
        !fl.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    const customFlags = save.persistent.flags.filter(
      (f) => !f.startsWith('action_') && !f.startsWith('perk_picked_') && !FLAG_BY_ID.has(f),
    );
    return { rows, hiddenCount, customFlags };
  }, [flagSet, spoilerSafe, flagCategory, filterMode, q, save.persistent.flags]);

  return (
    <div>
      <div className="subtabs">
        <button
          type="button"
          className={subTab === 'spells' ? 'active' : ''}
          onClick={() => setSubTab('spells')}
        >
          Spells ({CATALOG.spells.length})
        </button>
        <button
          type="button"
          className={subTab === 'perks' ? 'active' : ''}
          onClick={() => setSubTab('perks')}
        >
          Perks ({CATALOG.perks.length})
        </button>
        <button
          type="button"
          className={subTab === 'enemies' ? 'active' : ''}
          onClick={() => setSubTab('enemies')}
        >
          Enemies ({CATALOG.enemies.filter((e) => e.inProgressMenu).length} Progress)
        </button>
        <button
          type="button"
          className={subTab === 'orbs' ? 'active' : ''}
          onClick={() => setSubTab('orbs')}
        >
          Orbs ({save.persistent.orbs.length})
        </button>
        <button
          type="button"
          className={subTab === 'flags' ? 'active' : ''}
          onClick={() => setSubTab('flags')}
        >
          Flags &amp; Unlocks ({save.persistent.flags.length} total)
        </button>
      </div>

      <div className="card">
        <div className="row-between" style={{ marginBottom: 12 }}>
          <div className="row">
            {subTab !== 'orbs' && (
              <>
                <input
                  type="search"
                  placeholder="Filter by name or ID..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ minWidth: 240 }}
                />
                <select
                  value={filterMode}
                  onChange={(e) => setFilterMode(e.target.value as 'all' | 'discovered' | 'missing')}
                >
                  <option value="all">All Visible</option>
                  <option value="discovered">Discovered / Set</option>
                  <option value="missing">Not Yet Discovered</option>
                </select>
              </>
            )}
            {subTab === 'enemies' && (
              <label className="row" style={{ fontSize: '0.84rem' }}>
                <input
                  type="checkbox"
                  checked={progressEnemiesOnly}
                  onChange={(e) => setProgressEnemiesOnly(e.target.checked)}
                />
                Progress-screen enemies only
              </label>
            )}
            {subTab === 'flags' && (
              <select value={flagCategory} onChange={(e) => setFlagCategory(e.target.value)}>
                <option value="all">All Categories</option>
                <option value="spell_unlock">Spell Unlocks</option>
                <option value="orb_progress">Orb Progress</option>
                <option value="progress">Milestones</option>
                <option value="boss">Boss Flags</option>
                <option value="essence">Essences</option>
                <option value="secret">Secrets</option>
                <option value="misc">Misc</option>
              </select>
            )}
          </div>

          {subTab === 'spells' && !spoilerSafe && (
            <div className="row">
              <button
                type="button"
                onClick={() =>
                  onMutate((prev) => {
                    const s = new Set(prev.persistent.flags);
                    for (const sp of CATALOG.spells) {
                      s.add(sp.flag);
                      if (sp.requiresFlag) s.add(sp.requiresFlag);
                    }
                    return { ...prev, persistent: { ...prev.persistent, flags: Array.from(s).sort() } };
                  })
                }
              >
                Unlock &amp; Discover All Spells
              </button>
            </div>
          )}

          {subTab === 'perks' && !spoilerSafe && (
            <button
              type="button"
              onClick={() =>
                onMutate((prev) => {
                  const s = new Set(prev.persistent.flags);
                  for (const pk of CATALOG.perks) s.add(pk.flag);
                  return { ...prev, persistent: { ...prev.persistent, flags: Array.from(s).sort() } };
                })
              }
            >
              Discover All Perks
            </button>
          )}
        </div>

        {subTab === 'spells' && (
          <>
            {spellState.hiddenCount > 0 && (
              <p className="muted" style={{ fontSize: '0.82rem', marginTop: 0 }}>
                Spoiler-Safe Mode is hiding {spellState.hiddenCount} undiscovered unlockable spells.
                Turn off Spoiler-Safe Mode in the top bar to reveal them.
              </p>
            )}
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Seen</th>
                    <th>Unlock</th>
                    <th>Spell</th>
                    <th>Type</th>
                    <th>Mana</th>
                    <th>Cast Count</th>
                  </tr>
                </thead>
                <tbody>
                  {spellState.rows.map((sp) => {
                    const seen = flagSet.has(sp.flag);
                    const unlocked = sp.requiresFlag ? flagSet.has(sp.requiresFlag) : true;
                    const count = save.gameStats?.keyValueStats[sp.flag] ?? 0;
                    return (
                      <tr key={sp.id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={seen}
                            onChange={(e) => toggleFlag(sp.flag, e.target.checked)}
                          />
                        </td>
                        <td>
                          {sp.requiresFlag ? (
                            <input
                              type="checkbox"
                              checked={unlocked}
                              title={`Flag: ${sp.requiresFlag}`}
                              onChange={(e) => toggleFlag(sp.requiresFlag!, e.target.checked)}
                            />
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                        <td>
                          <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                            <AssetIcon
                              kind="spell"
                              spritePath={sp.sprite}
                              fallbackId={sp.id}
                              alt={sp.name}
                              size={24}
                              localSprites={localSprites}
                            />
                            <div>
                              <strong>{sp.name}</strong>{' '}
                              <span className="muted mono">{sp.id}</span>
                              {sp.description && (
                                <div className="muted" style={{ fontSize: '0.76rem' }}>
                                  {sp.description}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="badge">{sp.type}</span>
                        </td>
                        <td>{sp.mana}</td>
                        <td>
                          <input
                            type="number"
                            min={0}
                            value={count}
                            disabled={!save.gameStats}
                            onChange={(e) => setKeyValueStat(sp.flag, Number(e.target.value) || 0)}
                            style={{ width: 84 }}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {subTab === 'perks' && (
          <>
            {perkState.hiddenCount > 0 && (
              <p className="muted" style={{ fontSize: '0.82rem', marginTop: 0 }}>
                Spoiler-Safe Mode is hiding {perkState.hiddenCount} undiscovered special perks.
              </p>
            )}
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Seen</th>
                    <th>Perk</th>
                    <th>Stackable</th>
                    <th>Pickup Count</th>
                  </tr>
                </thead>
                <tbody>
                  {perkState.rows.map((pk) => {
                    const seen = flagSet.has(pk.flag);
                    const count = save.gameStats?.keyValueStats[pk.flag] ?? 0;
                    return (
                      <tr key={pk.id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={seen}
                            onChange={(e) => toggleFlag(pk.flag, e.target.checked)}
                          />
                        </td>
                        <td>
                          <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                            <AssetIcon
                              kind="perk"
                              spritePath={pk.sprite}
                              fallbackId={pk.id}
                              alt={pk.name}
                              size={24}
                              localSprites={localSprites}
                            />
                            <div>
                              <strong>{pk.name}</strong>{' '}
                              <span className="muted mono">{pk.id}</span>
                              {pk.description && (
                                <div className="muted" style={{ fontSize: '0.76rem' }}>
                                  {pk.description}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="badge">{pk.stackable}</span>
                        </td>
                        <td>
                          <input
                            type="number"
                            min={0}
                            value={count}
                            disabled={!save.gameStats}
                            onChange={(e) => setKeyValueStat(pk.flag, Number(e.target.value) || 0)}
                            style={{ width: 84 }}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {subTab === 'enemies' && (
          <>
            {enemyState.hiddenCount > 0 && (
              <p className="muted" style={{ fontSize: '0.82rem', marginTop: 0 }}>
                Spoiler-Safe Mode is hiding {enemyState.hiddenCount} undiscovered secret/boss enemies.
              </p>
            )}
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Enemy</th>
                    <th>HP</th>
                    <th>Times Slain (Enemy Deaths)</th>
                    <th>Killed Player</th>
                    <th>Player Direct Kills</th>
                  </tr>
                </thead>
                <tbody>
                  {enemyState.rows.map((en) => {
                    const st = save.enemyStats[en.id];
                    return (
                      <tr key={en.id}>
                        <td>
                          <div className="row" style={{ flexWrap: 'nowrap' }}>
                            <AssetIcon
                              kind="enemy"
                              spritePath={en.sprite}
                              fallbackId={en.id}
                              alt={en.name}
                              size={24}
                              localSprites={localSprites}
                            />
                            <div>
                              <strong>{en.name}</strong>{' '}
                              <span className="muted mono">{en.id}</span>
                            </div>
                          </div>
                        </td>
                        <td>{en.hp ?? '—'}</td>
                        <td>
                          <input
                            type="number"
                            min={0}
                            value={st?.deaths ?? 0}
                            onChange={(e) =>
                              updateEnemyStat(en.id, { deaths: Math.max(0, Number(e.target.value) || 0) })
                            }
                            style={{ width: 86 }}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min={0}
                            value={st?.kills ?? 0}
                            onChange={(e) =>
                              updateEnemyStat(en.id, { kills: Math.max(0, Number(e.target.value) || 0) })
                            }
                            style={{ width: 86 }}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min={0}
                            value={st?.playerKills ?? 0}
                            onChange={(e) =>
                              updateEnemyStat(en.id, {
                                playerKills: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            style={{ width: 86 }}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {subTab === 'orbs' && (
          <div>
            {orbState.hiddenCount > 0 && (
              <p className="muted" style={{ fontSize: '0.82rem', marginTop: 0 }}>
                Spoiler-Safe Mode is hiding {orbState.hiddenCount} undiscovered secret orb slots.
              </p>
            )}
            <div className="grid-3" style={{ marginBottom: 14 }}>
              {orbState.rows.map((orb) => {
                const collected = orbSet.has(orb.id);
                return (
                  <label key={orb.id} className="stat-tile row" style={{ cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={collected}
                      onChange={() => toggleOrb(orb.id)}
                    />
                    <span>
                      <strong>{orb.label}</strong>
                      <div className="muted mono" style={{ fontSize: '0.74rem' }}>
                        orbs_new/{orb.id}
                      </div>
                    </span>
                  </label>
                );
              })}
            </div>

            {orbState.customOrbs.length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <div className="muted" style={{ fontSize: '0.82rem', marginBottom: 6 }}>
                  Additional / NG+ Orb IDs in save:
                </div>
                <div className="row">
                  {orbState.customOrbs.map((id) => (
                    <span key={id} className="spell-pill">
                      <span className="mono">Orb #{id}</span>
                      <button
                        type="button"
                        className="danger"
                        onClick={() => toggleOrb(id)}
                        style={{ padding: '1px 5px' }}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="row">
              <input
                type="text"
                placeholder="Add custom orb ID (e.g. 128)"
                value={customOrb}
                onChange={(e) => setCustomOrb(e.target.value)}
              />
              <button
                type="button"
                onClick={() => {
                  const id = customOrb.trim();
                  if (!id) return;
                  if (!orbSet.has(id)) toggleOrb(id);
                  setCustomOrb('');
                }}
              >
                + Add Orb ID
              </button>
            </div>
          </div>
        )}

        {subTab === 'flags' && (
          <div>
            {flagState.hiddenCount > 0 && (
              <p className="muted" style={{ fontSize: '0.82rem', marginTop: 0 }}>
                Spoiler-Safe Mode is hiding {flagState.hiddenCount} undiscovered persistent flags,
                unlocks, and milestones. Turn off Spoiler-Safe Mode in the top bar to reveal and
                edit all of them.
              </p>
            )}
            <div className="table-wrap" style={{ marginBottom: 12 }}>
              <table>
                <thead>
                  <tr>
                    <th>Set</th>
                    <th>Flag ID</th>
                    <th>Category</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {flagState.rows.map((fl) => (
                    <tr key={fl.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={flagSet.has(fl.id)}
                          onChange={(e) => toggleFlag(fl.id, e.target.checked)}
                        />
                      </td>
                      <td className="mono">{fl.id}</td>
                      <td>
                        <span className="badge">{fl.category}</span>
                      </td>
                      <td>
                        <strong>{fl.label}</strong>
                        <div className="muted" style={{ fontSize: '0.76rem' }}>
                          {fl.description}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {flagState.customFlags.map((fid) => (
                    <tr key={fid}>
                      <td>
                        <input
                          type="checkbox"
                          checked={true}
                          onChange={() => toggleFlag(fid, false)}
                        />
                      </td>
                      <td className="mono">{fid}</td>
                      <td>
                        <span className="badge">custom / mod</span>
                      </td>
                      <td className="muted">Present in save</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="row">
              <input
                type="text"
                placeholder="Add custom persistent flag ID..."
                value={customFlag}
                onChange={(e) => setCustomFlag(e.target.value)}
                style={{ minWidth: 260 }}
              />
              <button
                type="button"
                onClick={() => {
                  const id = customFlag.trim();
                  if (!id) return;
                  toggleFlag(id, true);
                  setCustomFlag('');
                }}
              >
                + Add Flag
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
