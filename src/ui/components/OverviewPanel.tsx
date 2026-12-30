import { spells, perks } from '../catalogItems';
import {
  BookOpen,
  ChevronRight,
  Clock,
  Coins,
  Files,
  Map,
  Crosshair,
  Flag,
  Heart,
  MapPin,
  Orbit,
  Puzzle,
  Shield,
  Skull,
  Swords,
  TriangleAlert,
  WandSparkles,
} from 'lucide-react';
import { CATALOG, formatPlaytime, type NoitaSave } from '../../core';
import type { EditorTab } from '../../state/useNoitaWorkspace';
import type { ProgressSubTab } from './ProgressPanel';

interface OverviewPanelProps {
  save: NoitaSave;
  onJumpTab: (tab: EditorTab) => void;
  onProgress: (target: ProgressSubTab) => void;
}
export function OverviewPanel({ save, onJumpTab, onProgress }: OverviewPanelProps) {
  const flags = new Set(save.persistent.flags);
  const enemies = CATALOG.enemies.filter((e) => e.inProgressMenu);
  const orbs = new Set(save.persistent.orbs);
  const progress = [
    ['spells', BookOpen, 'Spells', spells.filter((s) => flags.has(s.flag)).length, spells.length],
    ['perks', Shield, 'Perks', perks.filter((p) => flags.has(p.flag)).length, perks.length],
    [
      'enemies',
      Swords,
      'Progress enemies',
      enemies.filter(
        (e) =>
          (save.enemyStats[e.id]?.deaths ?? 0) > 0 ||
          (save.gameStats?.keyValueStats[e.id] ?? 0) > 0,
      ).length,
      enemies.length,
    ],
    [
      'orbs',
      Orbit,
      'Orb slots',
      CATALOG.orbs.filter((o) => orbs.has(o.id)).length,
      CATALOG.orbs.length,
    ],
    ['flags', Flag, 'Persistent flags', flags.size, null],
  ] as const;
  const global = save.gameStats?.global;
  const player = save.activeRun.player;
  const metrics = [
    [Clock, 'Time played', global ? formatPlaytime(Number(global.playtime ?? 0)) : '—'],
    [Skull, 'Deaths', global?.death_count?.toLocaleString() ?? '—'],
    [Crosshair, 'Enemies slain', global?.enemies_killed?.toLocaleString() ?? '—'],
    [BookOpen, 'Sessions', save.sessions.length.toLocaleString()],
  ] as const;
  return (
    <>
      <Warnings save={save} />
      <div className="metrics">
        {metrics.map(([Icon, name, value]) => (
          <div key={name}>
            <span>
              <Icon />
              {name}
            </span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="overview-grid">
        <section className="card">
          <h2>Progress</h2>
          {progress.map(([key, Icon, name, count, total]) => (
            <button key={key} className="progress-link" onClick={() => onProgress(key)}>
              <Icon />
              <span>{name}</span>
              {total ? <progress value={count} max={total} aria-label={name} /> : <span />}
              <span>
                {count}
                {total && <span className="muted"> / {total}</span>}
              </span>
              <ChevronRight />
            </button>
          ))}
        </section>
        <section className="card">
          <div className="row-between">
            <h2>Active run</h2>
            <button className="link" onClick={() => onJumpTab('active_run')}>
              View run
              <ChevronRight />
            </button>
          </div>
          {player ? (
            <dl className="facts">
              <div>
                <dt>
                  <Heart />
                  Health
                </dt>
                <dd>
                  {player.hp} <span className="muted">/ {player.maxHp}</span>
                </dd>
              </div>
              <div>
                <dt>
                  <Coins />
                  Gold
                </dt>
                <dd>{player.hasReachedInfiniteGold ? '∞' : player.gold.toLocaleString()}</dd>
              </div>
              <div>
                <dt>
                  <MapPin />
                  Position
                </dt>
                <dd>
                  {player.x.toFixed(0)}, {player.y.toFixed(0)}
                </dd>
              </div>
              <div>
                <dt>
                  <WandSparkles />
                  Wands
                </dt>
                <dd>{player.wands.length}</dd>
              </div>
              <div>
                <dt>
                  <Map />
                  World files
                </dt>
                <dd>{save.activeRun.worldFilesCount.toLocaleString()}</dd>
              </div>
            </dl>
          ) : (
            <p>No player data in this save.</p>
          )}
        </section>
      </div>
      <div className="shortcuts">
        <button onClick={() => onJumpTab('bones')}>
          <WandSparkles />
          Ghost wands <span>{save.persistent.bones.length}</span>
          <ChevronRight />
        </button>
        <button onClick={() => onJumpTab('mods')}>
          <Puzzle />
          Mods <span>{save.modConfig.length}</span>
          <ChevronRight />
        </button>
        <button onClick={() => onJumpTab('raw_files')}>
          <Files />
          Save files <span>Preview</span>
          <ChevronRight />
        </button>
      </div>
      <p className="hint">
        Changes stay in this tab until you export. Keep a backup before replacing your save.
      </p>
    </>
  );
}

export function Warnings({ save }: { save: NoitaSave }) {
  return save.warnings.length ? (
    <details className="warnings">
      <summary>
        <TriangleAlert />
        {save.warnings.length} issues reading {save.label}
      </summary>
      <ul>
        {save.warnings.map((warning, i) => (
          <li key={i}>{warning}</li>
        ))}
      </ul>
    </details>
  ) : null;
}
