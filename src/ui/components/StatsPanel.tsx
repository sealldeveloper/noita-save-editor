import { useState } from 'react';
import { formatPlaytime, type NoitaSave, type RunStatsBlock } from '../../core';

interface StatsPanelProps {
  save: NoitaSave;
  onMutate: (updater: (prev: NoitaSave) => NoitaSave) => void;
}

const EDITABLE_STAT_FIELDS: Array<{ key: keyof RunStatsBlock; label: string; isText?: boolean }> = [
  { key: 'playtime', label: 'Playtime (seconds)' },
  { key: 'death_count', label: 'Deaths' },
  { key: 'enemies_killed', label: 'Enemies killed' },
  { key: 'gold', label: 'Gold' },
  { key: 'gold_all', label: 'Total gold collected' },
  { key: 'hp', label: 'HP' },
  { key: 'heart_containers', label: 'Heart containers' },
  { key: 'items', label: 'Items picked up' },
  { key: 'places_visited', label: 'Places visited' },
  { key: 'biomes_visited_with_wands', label: 'Biomes visited with wands' },
  { key: 'kicks', label: 'Kicks' },
  { key: 'projectiles_shot', label: 'Projectiles shot' },
  { key: 'teleports', label: 'Teleports' },
  { key: 'wands_edited', label: 'Wands edited' },
  { key: 'streaks', label: 'Streaks' },
  { key: 'damage_taken', label: 'Damage taken' },
  { key: 'healed', label: 'Healed' },
  { key: 'world_seed', label: 'World seed' },
  { key: 'killed_by', label: 'Killed by', isText: true },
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
      <nav className="subtabs" aria-label="Statistics">
        {(
          [
            ['global', 'Lifetime'],
            ['highest', 'Best'],
            ['prevBest', 'Previous best'],
            ['session', 'Session'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            aria-current={blockKey === key ? 'page' : undefined}
            onClick={() => setBlockKey(key)}
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="card">
        {activeBlock ? (
          <div className="grid-4">
            {EDITABLE_STAT_FIELDS.map((f) => (
              <label key={String(f.key)} className="field">
                <span>{f.label}</span>
                <input
                  type={f.isText ? 'text' : 'number'}
                  value={activeBlock[f.key] ?? (f.isText ? '' : 0)}
                  onChange={(e) => updateBlockField(String(f.key), e.target.value, f.isText)}
                />
              </label>
            ))}
          </div>
        ) : (
          <p className="muted">This save has no records for this category.</p>
        )}
      </div>

      <div className="grid-2">
        <div className="card">
          <h3>Streaks</h3>
          {save.streaks ? (
            <div className="grid-2">
              {Object.entries(save.streaks.attrs).map(([k, v]) => (
                <label key={k} className="field">
                  <span className="mono">{k}</span>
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
                </label>
              ))}
            </div>
          ) : (
            <p className="muted">No streaks in this save.</p>
          )}
        </div>

        <div className="card">
          <h3>Daily run lock</h3>
          <div className="row">
            <input
              type="text"
              placeholder="Daily seed"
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
              Clear lock
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <h3>
          Session history <small>{save.sessions.length} runs</small>
        </h3>
        {save.sessions.length === 0 ? (
          <p className="muted">No recorded sessions found.</p>
        ) : (
          <div className="table-wrap adaptive">
            <table>
              <thead>
                <tr>
                  <th>Session ID</th>
                  <th>Seed</th>
                  <th>Playtime</th>
                  <th>Kills</th>
                  <th>Gold</th>
                  <th>Cause of death</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {save.sessions.map((sess) => (
                  <tr key={sess.id}>
                    <td className="mono">{sess.id}</td>
                    <td className="mono" data-label="Seed">
                      {sess.stats?.world_seed ?? '—'}
                    </td>
                    <td data-label="Playtime">
                      {sess.stats ? formatPlaytime(Number(sess.stats.playtime ?? 0)) : '—'}
                    </td>
                    <td data-label="Kills">
                      {sess.stats?.enemies_killed ?? sess.kills?.kills ?? '—'}
                    </td>
                    <td data-label="Gold">{sess.stats?.gold ?? '—'}</td>
                    <td data-label="Cause of death">{sess.stats?.killed_by || '—'}</td>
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
