import { useState } from 'react';
import { formatPlaytime, type NoitaSave, type RunStatsBlock } from '../../core';

interface StatsPanelProps {
  save: NoitaSave;
  onMutate: (updater: (prev: NoitaSave) => NoitaSave) => void;
}

const EDITABLE_STAT_FIELDS: Array<{ key: keyof RunStatsBlock; label: string; isText?: boolean }> = [
  { key: 'playtime', label: 'Playtime (seconds)' },
  { key: 'death_count', label: 'Deaths' },
  { key: 'enemies_killed', label: 'Enemies Killed' },
  { key: 'gold', label: 'Gold' },
  { key: 'gold_all', label: 'Total Gold Collected' },
  { key: 'hp', label: 'HP' },
  { key: 'heart_containers', label: 'Heart Containers' },
  { key: 'items', label: 'Items Picked Up' },
  { key: 'places_visited', label: 'Places Visited' },
  { key: 'biomes_visited_with_wands', label: 'Biomes Visited w/ Wands' },
  { key: 'kicks', label: 'Kicks' },
  { key: 'projectiles_shot', label: 'Projectiles Shot' },
  { key: 'teleports', label: 'Teleports' },
  { key: 'wands_edited', label: 'Wands Edited' },
  { key: 'streaks', label: 'Streaks' },
  { key: 'damage_taken', label: 'Damage Taken' },
  { key: 'healed', label: 'Healed' },
  { key: 'world_seed', label: 'World Seed' },
  { key: 'killed_by', label: 'Killed By', isText: true },
];

export function StatsPanel({ save, onMutate }: StatsPanelProps) {
  const [blockKey, setBlockKey] = useState<'global' | 'highest' | 'prevBest' | 'session'>('global');

  const gs = save.gameStats;
  const activeBlock = gs ? gs[blockKey] : null;

  const updateBlockField = (field: string, raw: string, isText?: boolean) => {
    onMutate((prev) => {
      if (!prev.gameStats || !prev.gameStats[blockKey]) return prev;
      const cur = prev.gameStats[blockKey]!;
      const val = isText ? raw : Number(raw) || 0;
      const nextBlock: RunStatsBlock = {
        ...cur,
        [field]: val,
      };
      if (field === 'playtime' && typeof val === 'number') {
        nextBlock.playtime_str = formatPlaytime(val);
      }
      return {
        ...prev,
        gameStats: {
          ...prev.gameStats,
          [blockKey]: nextBlock,
        },
      };
    });
  };

  return (
    <div>
      <div className="card">
        <div className="row-between" style={{ marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Encrypted Game Stats (`stats/_stats.salakieli`)</h3>
          <div className="subtabs" style={{ margin: 0 }}>
            {(['global', 'highest', 'prevBest', 'session'] as const).map((k) => (
              <button
                key={k}
                type="button"
                className={blockKey === k ? 'active' : ''}
                onClick={() => setBlockKey(k)}
              >
                {k === 'prevBest' ? 'Prev Best' : k[0].toUpperCase() + k.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {activeBlock ? (
          <div className="grid-4">
            {EDITABLE_STAT_FIELDS.map((f) => (
              <div key={String(f.key)} className="field">
                <label>{f.label}</label>
                <input
                  type={f.isText ? 'text' : 'number'}
                  value={activeBlock[f.key] ?? (f.isText ? '' : 0)}
                  onChange={(e) => updateBlockField(String(f.key), e.target.value, f.isText)}
                />
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">No `{blockKey}` stats block present in this save.</p>
        )}
      </div>

      <div className="grid-2">
        <div className="card">
          <h3>Streaks (`stats/_streaks.salakieli`)</h3>
          {save.streaks ? (
            <div className="grid-2">
              {Object.entries(save.streaks.attrs).map(([k, v]) => (
                <div key={k} className="field">
                  <label className="mono">{k}</label>
                  <input
                    type="text"
                    value={v}
                    onChange={(e) =>
                      onMutate((prev) =>
                        prev.streaks
                          ? {
                              ...prev,
                              streaks: {
                                ...prev.streaks,
                                attrs: { ...prev.streaks.attrs, [k]: e.target.value },
                              },
                            }
                          : prev,
                      )
                    }
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">No `_streaks.salakieli` file in this save.</p>
          )}
        </div>

        <div className="card">
          <h3>Daily Run Lock (`_last_daily_run_played.xml`)</h3>
          <div className="row">
            <input
              type="text"
              placeholder="Seed (empty = unlocked)"
              value={save.lastDailyRunSeed ?? ''}
              onChange={(e) =>
                onMutate((prev) => ({
                  ...prev,
                  lastDailyRunSeed: e.target.value.trim() || null,
                }))
              }
            />
            <button
              type="button"
              onClick={() => onMutate((prev) => ({ ...prev, lastDailyRunSeed: null }))}
            >
              Clear Daily Lock
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <h3>Run Session History (`stats/sessions/` — {save.sessions.length} runs)</h3>
        {save.sessions.length === 0 ? (
          <p className="muted">No recorded sessions found.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Session ID</th>
                  <th>Seed</th>
                  <th>Playtime</th>
                  <th>Kills</th>
                  <th>Gold</th>
                  <th>Cause of Death</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {save.sessions.map((sess) => (
                  <tr key={sess.id}>
                    <td className="mono">{sess.id}</td>
                    <td className="mono">{sess.stats?.world_seed ?? '—'}</td>
                    <td>
                      {sess.stats ? formatPlaytime(Number(sess.stats.playtime ?? 0)) : '—'}
                    </td>
                    <td>{sess.stats?.enemies_killed ?? sess.kills?.kills ?? '—'}</td>
                    <td>{sess.stats?.gold ?? '—'}</td>
                    <td>{sess.stats?.killed_by || '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="danger"
                        onClick={() =>
                          onMutate((prev) => ({
                            ...prev,
                            sessions: prev.sessions.filter((s) => s.id !== sess.id),
                          }))
                        }
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
