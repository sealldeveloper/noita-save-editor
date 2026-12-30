import { spells, perks, typeName } from '../catalogItems';
import { Search, Plus } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CATALOG,
  FLAG_BY_ID,
  type EnemyStatsData,
  type LocalSpritePack,
  type NoitaSave,
} from '../../core';
import { AssetIcon } from './AssetIcon';

interface ProgressPanelProps {
  save: NoitaSave;
  initialTab: ProgressSubTab;
  localSprites: LocalSpritePack | null;
  onMutate: (updater: (prev: NoitaSave) => NoitaSave) => void;
}

export type ProgressSubTab = 'spells' | 'perks' | 'enemies' | 'orbs' | 'flags';

export function ProgressPanel({ save, initialTab, localSprites, onMutate }: ProgressPanelProps) {
  const [subTab, setSubTab] = useState<ProgressSubTab>(initialTab);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'discovered' | 'missing'>('all');
  const [progressEnemiesOnly, setProgressEnemiesOnly] = useState(false);
  const [flagCategory, setFlagCategory] = useState<string>('all');
  const [customOrb, setCustomOrb] = useState('');
  const [customFlag, setCustomFlag] = useState('');

  const top = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView();
  }, [subTab, search, filterMode, progressEnemiesOnly, flagCategory]);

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

  const matches = (seen: boolean, ...fields: string[]) =>
    (filterMode === 'all' || seen === (filterMode === 'discovered')) &&
    (!q || fields.some((v) => v.toLowerCase().includes(q)));

  const items = subTab === 'spells' ? spells : perks;
  const visibleItems = items.filter((item) =>
    matches(flagSet.has(item.flag), item.name, item.id, 'type' in item ? item.type : ''),
  );
  const enemies = CATALOG.enemies.filter((enemy) => {
    const st = save.enemyStats[enemy.id];
    const seen =
      Boolean(st && (st.deaths > 0 || st.kills > 0 || st.playerKills > 0)) ||
      (save.gameStats?.keyValueStats[enemy.id] ?? 0) > 0;
    return (!progressEnemiesOnly || enemy.inProgressMenu) && matches(seen, enemy.name, enemy.id);
  });
  const flags = [
    ...CATALOG.flags,
    ...save.persistent.flags
      .filter(
        (id) => !id.startsWith('action_') && !id.startsWith('perk_picked_') && !FLAG_BY_ID.has(id),
      )
      .map((id) => ({ id, label: id, description: 'Custom flag', category: 'custom' })),
  ];
  const visibleFlags = flags.filter(
    (f) =>
      (flagCategory === 'all' || flagCategory === f.category) &&
      matches(flagSet.has(f.id), f.id, f.label, f.description),
  );
  const orbs = [
    ...CATALOG.orbs,
    ...save.persistent.orbs
      .filter((id) => !CATALOG.orbs.some((o) => o.id === id))
      .map((id) => ({ id, label: `Custom orb ${id}` })),
  ];
  const visibleOrbs = orbs.filter((o) => matches(orbSet.has(o.id), o.label, o.id));
  const rows = {
    spells: visibleItems,
    perks: visibleItems,
    enemies,
    orbs: visibleOrbs,
    flags: visibleFlags,
  }[subTab];
  const reset = () => {
    setSearch('');
    setFilterMode('all');
    setFlagCategory('all');
    setProgressEnemiesOnly(false);
  };
  const bulkDiscover = () => {
    if (
      !window.confirm(
        subTab === 'spells'
          ? 'Unlock and discover all spells in this save?'
          : 'Discover all perks in this save?',
      )
    )
      return;
    onMutate((prev) => {
      const updated = new Set(prev.persistent.flags);
      for (const item of items) {
        updated.add(item.flag);
        if ('requiresFlag' in item && item.requiresFlag) updated.add(item.requiresFlag);
      }
      return { ...prev, persistent: { ...prev.persistent, flags: Array.from(updated).sort() } };
    });
  };
  const isOrb = subTab === 'orbs';
  const custom = isOrb ? customOrb : customFlag;
  const setCustom = isOrb ? setCustomOrb : setCustomFlag;
  const customId = custom.trim();
  const countInput = (
    label: string,
    value: number,
    set: (next: number) => void,
    disabled = false,
  ) => (
    <input
      type="number"
      aria-label={label}
      min="0"
      value={value}
      disabled={disabled}
      onChange={(e) => set(Math.max(0, Number(e.target.value)))}
    />
  );
  return (
    <>
      <div ref={top} />
      <div className="catalog-controls">
        <nav className="subtabs" aria-label="Progress categories">
          {(['spells', 'perks', 'enemies', 'orbs', 'flags'] as const).map((key) => (
            <button
              key={key}
              aria-current={subTab === key ? 'page' : undefined}
              onClick={() => {
                setSubTab(key);
                reset();
              }}
            >
              {key[0].toUpperCase() + key.slice(1)}
            </button>
          ))}
        </nav>
        <div className="toolbar">
          <label className="search">
            <Search />
            <input
              type="search"
              aria-label="Search catalog"
              placeholder={`Search ${subTab} by name or ID`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter by status"
            value={filterMode}
            onChange={(e) => setFilterMode(e.target.value as typeof filterMode)}
          >
            <option value="all">All {subTab}</option>
            <option value="discovered">
              {isOrb ? 'Collected' : subTab === 'flags' ? 'Set' : 'Discovered'}
            </option>
            <option value="missing">Missing</option>
          </select>
          {subTab === 'enemies' && (
            <label className="row">
              <input
                type="checkbox"
                checked={progressEnemiesOnly}
                onChange={(e) => setProgressEnemiesOnly(e.target.checked)}
              />
              Progress screen only
            </label>
          )}
          {subTab === 'flags' && (
            <select
              aria-label="Category"
              value={flagCategory}
              onChange={(e) => setFlagCategory(e.target.value)}
            >
              <option value="all">All categories</option>
              {Array.from(new Set(flags.map((f) => f.category)))
                .sort()
                .map((category) => (
                  <option key={category} value={category}>
                    {category.replaceAll('_', ' ')}
                  </option>
                ))}
            </select>
          )}
          {(subTab === 'spells' || subTab === 'perks') && (
            <button onClick={bulkDiscover}>
              {subTab === 'spells' ? 'Unlock & discover all' : 'Discover all perks'}
            </button>
          )}
        </div>
      </div>
      {(isOrb || subTab === 'flags') && (
        <form
          className="row custom"
          onSubmit={(e) => {
            e.preventDefault();
            if (!customId) return;
            if (isOrb) {
              if (!orbSet.has(customId)) toggleOrb(customId);
            } else toggleFlag(customId, true);
            setCustom('');
            reset();
          }}
        >
          <input
            placeholder={isOrb ? 'Custom orb ID' : 'Custom flag ID'}
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
          />
          <button disabled={!customId || (isOrb ? orbSet : flagSet).has(customId)}>
            <Plus />
            {isOrb ? 'Add orb' : 'Add flag'}
          </button>
        </form>
      )}
      <p className="result-count" role="status">
        {rows.length}{' '}
        {rows.length === 1 ? (subTab === 'enemies' ? 'enemy' : subTab.slice(0, -1)) : subTab}
      </p>
      {!rows.length ? (
        <div className="empty">
          <h2>No matching {subTab}</h2>
          <button onClick={reset}>Clear filters</button>
        </div>
      ) : isOrb ? (
        <div className="orb-list">
          {visibleOrbs.map((o) => (
            <label key={o.id}>
              <input type="checkbox" checked={orbSet.has(o.id)} onChange={() => toggleOrb(o.id)} />
              <span>
                {o.label}
                <small className="mono">orbs_new/{o.id}</small>
              </span>
            </label>
          ))}
        </div>
      ) : (
        <div
          className="table-wrap catalog"
          key={subTab + filterMode + search + flagCategory + progressEnemiesOnly}
        >
          {(subTab === 'spells' || subTab === 'perks') && (
            <table>
              <thead>
                <tr>
                  <th>{subTab === 'spells' ? 'Spell' : 'Perk'}</th>
                  {subTab === 'spells' ? (
                    <>
                      <th>Type</th>
                      <th>Mana</th>
                      <th>Unlocked</th>
                    </>
                  ) : (
                    <th>Stackable</th>
                  )}
                  <th>Seen</th>
                  <th>{subTab === 'spells' ? 'Casts' : 'Picks'}</th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((item) => {
                  const requirement = 'requiresFlag' in item ? item.requiresFlag : null;
                  return (
                    <tr key={item.id}>
                      <td>
                        <div className="item">
                          <AssetIcon
                            kind={subTab === 'spells' ? 'spell' : 'perk'}
                            spritePath={item.sprite}
                            fallbackId={item.id}
                            alt={item.name}
                            localSprites={localSprites}
                          />
                          <div>
                            <strong>{item.name}</strong> <code>{item.id}</code>
                            <small>{item.description}</small>
                          </div>
                        </div>
                      </td>
                      {'type' in item ? (
                        <>
                          <td data-label="Type">{typeName(item.type)}</td>
                          <td data-label="Mana">{item.mana}</td>
                          <td data-label="Unlocked">
                            {requirement ? (
                              <input
                                type="checkbox"
                                title={requirement}
                                aria-label={`Unlock ${item.name}`}
                                checked={flagSet.has(requirement)}
                                onChange={() => toggleFlag(requirement)}
                              />
                            ) : (
                              '—'
                            )}
                          </td>
                        </>
                      ) : (
                        <td data-label="Stackable">{item.stackable}</td>
                      )}
                      <td data-label="Seen">
                        <input
                          type="checkbox"
                          aria-label={`Seen ${item.name}`}
                          checked={flagSet.has(item.flag)}
                          onChange={() => toggleFlag(item.flag)}
                        />
                      </td>
                      <td data-label={subTab === 'spells' ? 'Casts' : 'Picks'}>
                        {countInput(
                          `Count for ${item.name}`,
                          save.gameStats?.keyValueStats[item.flag] ?? 0,
                          (v) => setKeyValueStat(item.flag, v),
                          !save.gameStats,
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {subTab === 'enemies' && (
            <table>
              <thead>
                <tr>
                  <th>Enemy</th>
                  <th>HP</th>
                  <th>Times slain</th>
                  <th>Killed player</th>
                  <th>Direct kills</th>
                </tr>
              </thead>
              <tbody>
                {enemies.map((enemy) => (
                  <tr key={enemy.id}>
                    <td>
                      <div className="item">
                        <AssetIcon
                          kind="enemy"
                          spritePath={enemy.sprite}
                          fallbackId={enemy.id}
                          alt={enemy.name}
                          localSprites={localSprites}
                        />
                        <div>
                          <strong>{enemy.name}</strong> <code>{enemy.id}</code>
                        </div>
                      </div>
                    </td>
                    <td data-label="HP">{enemy.hp ?? '—'}</td>
                    {(
                      [
                        ['deaths', 'Times slain'],
                        ['kills', 'Killed player'],
                        ['playerKills', 'Direct kills'],
                      ] as const
                    ).map(([key, label]) => (
                      <td data-label={label} key={key}>
                        {countInput(
                          `${enemy.name} ${label}`,
                          save.enemyStats[enemy.id]?.[key] ?? 0,
                          (v) => updateEnemyStat(enemy.id, { [key]: v }),
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {subTab === 'flags' && (
            <table>
              <thead>
                <tr>
                  <th>Persistent flag</th>
                  <th>Category</th>
                  <th>Set</th>
                </tr>
              </thead>
              <tbody>
                {visibleFlags.map((f) => (
                  <tr key={f.id}>
                    <td>
                      <strong>{f.label}</strong> {f.id !== f.label && <code>{f.id}</code>}
                      <small>{f.description}</small>
                    </td>
                    <td data-label="Category">{f.category.replaceAll('_', ' ')}</td>
                    <td data-label="Set">
                      <input
                        type="checkbox"
                        aria-label={`Set ${f.id}`}
                        checked={flagSet.has(f.id)}
                        onChange={() => toggleFlag(f.id)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </>
  );
}
