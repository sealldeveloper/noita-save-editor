import { ArrowRight, FilePenLine, GitMerge, X } from 'lucide-react';
import {
  DEFAULT_MERGE_OPTIONS,
  formatPlaytime,
  type MergeOptions,
  type NoitaSave,
} from '../../core';
import type { NoitaWorkspaceController } from '../../state/useNoitaWorkspace';
import { DropZone, Locations } from './DropZone';
import { ExportActions } from './ExportActions';
import { Warnings } from './OverviewPanel';

function Source({
  ws,
  id,
  save,
}: {
  ws: NoitaWorkspaceController;
  id: 'A' | 'B';
  save: NoitaSave | null;
}) {
  if (!save) return <DropZone ws={ws} source={id === 'A' ? 'mergeA' : 'mergeB'} />;
  const stats = save.gameStats?.global;
  const player = save.activeRun.player;
  return (
    <section className="card merge-source">
      <div className="row-between">
        <h2>
          <span className="letter">{id}</span>
          {save.label}
        </h2>
        <button
          className="icon"
          aria-label={`Remove save ${id}`}
          title="Remove save"
          disabled={ws.busy}
          onClick={() => (id === 'A' ? ws.setSaveA(null) : ws.setSaveB(null))}
        >
          <X />
        </button>
      </div>
      <p>
        {stats && (
          <>
            {formatPlaytime(Number(stats.playtime ?? 0))} played · {stats.enemies_killed} kills
            ·{' '}
          </>
        )}
        {save.sessions.length} {save.sessions.length === 1 ? 'session' : 'sessions'}
      </p>
      <p>
        {save.persistent.flags.length} flags · {save.persistent.orbs.length} orbs ·{' '}
        {save.persistent.bones.length} ghost wands
      </p>
      <small>
        {player
          ? `${player.hp}/${player.maxHp} HP · ${player.hasReachedInfiniteGold ? '∞' : player.gold} gold · ${save.activeRun.worldFilesCount} world files`
          : 'No active player'}
      </small>
      <Warnings save={save} />
    </section>
  );
}

const labels = {
  union: 'Combine both',
  a: 'Save A',
  b: 'Save B',
  none: 'Fresh run',
  union_dedup: 'Combine unique',
  union_all: 'Keep duplicates',
  sum: 'Sum',
  max: 'Maximum',
  newer_or_a: 'Higher seed',
  clear: 'Clear lock',
  union_prefer_a: 'Combine, prefer A',
  union_prefer_b: 'Combine, prefer B',
};
const combined = ['union', 'a', 'b'] as const;
const stats = ['sum', 'max', 'a', 'b'] as const;
const mods = ['union_prefer_a', 'union_prefer_b', 'a', 'b'] as const;

function Rules({ ws }: { ws: NoitaWorkspaceController }) {
  const { mergeOptions: options, setMergeOptions: set } = ws;
  function rule<K extends Exclude<keyof MergeOptions, 'bonesLimit'>>(
    key: K,
    name: string,
    choices: readonly MergeOptions[K][],
  ) {
    return (
      <label className="rule">
        {name}
        <select value={options[key]} onChange={(e) => set({ ...options, [key]: e.target.value })}>
          {choices.map((value) => (
            <option key={value} value={value}>
              {labels[value]}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <section className="rules">
      <div className="row-between">
        <h2>Merge settings</h2>
        <button className="link" onClick={() => set(DEFAULT_MERGE_OPTIONS)}>
          Reset defaults
        </button>
      </div>
      {rule('activeRun', 'Active run & terrain', ['a', 'b', 'none'])}
      {rule('flags', 'Persistent flags', combined)}
      {rule('orbs', 'Orbs', combined)}
      {rule('bones', 'Ghost wands', ['union_dedup', 'union_all', 'a', 'b'])}
      <label className="rule">
        Wand limit
        <input
          type="number"
          min="1"
          max="200"
          value={options.bonesLimit}
          onChange={(e) =>
            set({
              ...options,
              bonesLimit: Math.min(200, Math.max(1, Math.floor(Number(e.target.value)))),
            })
          }
        />
      </label>
      <h3>Stats & sessions</h3>
      <p>
        Use Maximum for saves that share a backup. Sum adds both totals, including any shared
        progress.
      </p>
      {rule('keyValueStats', 'Progress counters', stats)}
      {rule('globalStats', 'Lifetime stats', stats)}
      {rule('enemyStats', 'Enemy stats', stats)}
      {rule('highestStats', 'Personal bests', ['max', 'a', 'b'])}
      {rule('sessions', 'Session history', combined)}
      {rule('dailyRun', 'Daily run lock', ['newer_or_a', 'a', 'b', 'clear'])}
      <h3>Configuration</h3>
      {rule('modConfig', 'Mod load order', mods)}
      {rule('modSettings', 'Mod settings', mods)}
      {rule('sharedConfig', 'Preferred game config', ['a', 'b'])}
    </section>
  );
}

function Result({ ws }: { ws: NoitaWorkspaceController }) {
  if (!ws.mergePreview) return null;
  const { merged, summary: s } = ws.mergePreview;
  const details = [
    [
      'Persistent flags',
      s.flagsTotal,
      `${s.flagsAddedFromA} unique to A · ${s.flagsAddedFromB} unique to B`,
    ],
    ['Orbs', s.orbsTotal, `${s.orbsAddedFromA} unique to A · ${s.orbsAddedFromB} unique to B`],
    ['Ghost wands', s.bonesTotal, `${s.bonesDuplicatesSkipped} duplicates skipped`],
    ['Enemy records', s.enemiesTotal],
    ['Stat counters', s.keyValueKeysTotal],
    ['Sessions', s.sessionsTotal],
    ['Mods', s.modConfigTotal],
    ['Mod settings', s.modSettingsTotal],
    ['Active run', labels[s.activeRunSource]],
  ];
  const open = () => {
    if (
      !ws.save ||
      !ws.dirty ||
      window.confirm('Replace the open save and discard unexported edits?')
    )
      ws.openMergedInEditor();
  };
  return (
    <section className="card result" id="result">
      <h2>
        <GitMerge />
        Merge preview
      </h2>
      <dl className="facts">
        {details.map(([label, value, note]) => (
          <div key={label}>
            <dt>
              {label}
              {note && <small>{note}</small>}
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {s.notes.map((note) => (
        <p key={note} className="caution">
          {note}
        </p>
      ))}
      <ExportActions ws={ws} save={merged} merged />
      <button className="quiet" disabled={ws.busy} onClick={open}>
        <FilePenLine />
        Open in editor
      </button>
    </section>
  );
}

export function MergerPanel({ ws }: { ws: NoitaWorkspaceController }) {
  return (
    <main className={`merger ${ws.mergePreview ? 'ready' : ''}`}>
      <div className="row-between">
        <h1>Merge saves</h1>
        {!ws.saveA && !ws.saveB && (
          <button className="link" disabled={ws.busy} onClick={ws.loadDemoPairForMerger}>
            Try two demo saves
            <ArrowRight />
          </button>
        )}
      </div>
      <p>Combine progress from two computers and choose which active run to keep.</p>
      <div className="grid-2 sources">
        <Source ws={ws} save={ws.saveA} id="A" />
        <Source ws={ws} save={ws.saveB} id="B" />
      </div>
      {ws.mergePreview ? (
        <div className="merge-editor" inert={ws.busy}>
          <a className="jump-result" href="#result">
            Jump to merge preview <ArrowRight />
          </a>
          <Rules ws={ws} />
          <Result ws={ws} />
        </div>
      ) : (
        <Locations />
      )}
    </main>
  );
}
