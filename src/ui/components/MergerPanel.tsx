import {
  formatPlaytime,
  type MergeActiveRunStrategy,
  type MergeBonesStrategy,
  type MergeFlagStrategy,
  type MergeModsStrategy,
  type MergeOptions,
  type MergeResult,
  type MergeStatsStrategy,
  type NoitaSave,
} from '../../core';
import { DropZone } from './DropZone';

interface MergerPanelProps {
  saveA: NoitaSave | null;
  saveB: NoitaSave | null;
  options: MergeOptions;
  preview: MergeResult | null;
  busy: boolean;
  onChangeOptions: (next: MergeOptions) => void;
  onLoadA: (files: FileList | File[]) => void;
  onLoadB: (files: FileList | File[]) => void;
  onPickDirA: () => void;
  onPickDirB: () => void;
  onLoadDemoPair: () => void;
  onExportMergedZip: () => void;
  onExportMergedFolder: () => void;
  onOpenMergedInEditor: () => void;
}

function SaveSummaryBox({ title, save }: { title: string; save: NoitaSave }) {
  const g = save.gameStats?.global;
  return (
    <div style={{ marginTop: 12 }}>
      <div className="row-between" style={{ marginBottom: 8 }}>
        <strong>{title}: {save.label}</strong>
        <span className="badge ok">Loaded</span>
      </div>
      <div className="grid-3" style={{ gap: 8 }}>
        <div className="stat-tile">
          <div className="label">Flags / Orbs</div>
          <div className="value" style={{ fontSize: '1.05rem' }}>
            {save.persistent.flags.length} / {save.persistent.orbs.length}
          </div>
        </div>
        <div className="stat-tile">
          <div className="label">Bones / Sessions</div>
          <div className="value" style={{ fontSize: '1.05rem' }}>
            {save.persistent.bones.length} / {save.sessions.length}
          </div>
        </div>
        <div className="stat-tile">
          <div className="label">Playtime / Kills</div>
          <div className="value" style={{ fontSize: '1.05rem' }}>
            {g ? `${formatPlaytime(Number(g.playtime ?? 0))} · ${g.enemies_killed}` : 'N/A'}
          </div>
        </div>
      </div>
      <div className="muted" style={{ fontSize: '0.8rem', marginTop: 8 }}>
        Active run:{' '}
        {save.activeRun.player
          ? `Yes (HP ${save.activeRun.player.hp}/${save.activeRun.player.maxHp}, Gold ${save.activeRun.player.gold}, ${save.activeRun.worldFilesCount} terrain files)`
          : 'None'}{' '}
        · Mods: {save.modConfig.length} · Mod Settings: {save.modSettings?.entries.length ?? 0}
      </div>
    </div>
  );
}

export function MergerPanel({
  saveA,
  saveB,
  options,
  preview,
  busy,
  onChangeOptions,
  onLoadA,
  onLoadB,
  onPickDirA,
  onPickDirB,
  onLoadDemoPair,
  onExportMergedZip,
  onExportMergedFolder,
  onOpenMergedInEditor,
}: MergerPanelProps) {
  const setOpt = <K extends keyof MergeOptions>(k: K, v: MergeOptions[K]) => {
    onChangeOptions({ ...options, [k]: v });
  };

  return (
    <div>
      <div className="card">
        <div className="row-between">
          <div>
            <h2 style={{ marginBottom: 4 }}>Two-PC Noita Save Merger</h2>
            <p className="muted" style={{ margin: 0, fontSize: '0.88rem' }}>
              Combine persistent unlocks, spells, perks, orbs, ghost wands, stats, session history,
              and mod settings from two computers into one unified `save00`.
            </p>
          </div>
          <button type="button" onClick={onLoadDemoPair} disabled={busy}>
            Load Demo PC A + PC B
          </button>
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: 16 }}>
        <div className="card" style={{ marginBottom: 0 }}>
          <DropZone
            compact
            title="Save A (Computer 1)"
            subtitle="Drop save00 folder or ZIP from PC 1"
            busy={busy}
            onSelectFiles={onLoadA}
            onPickDirectory={onPickDirA}
          />
          {saveA && <SaveSummaryBox title="Save A" save={saveA} />}
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <DropZone
            compact
            title="Save B (Computer 2)"
            subtitle="Drop save00 folder or ZIP from PC 2"
            busy={busy}
            onSelectFiles={onLoadB}
            onPickDirectory={onPickDirB}
          />
          {saveB && <SaveSummaryBox title="Save B" save={saveB} />}
        </div>
      </div>

      {saveA && saveB && preview && (
        <>
          <div className="card">
            <h3>Merge Strategy</h3>
            <p className="muted" style={{ marginTop: 0, fontSize: '0.84rem' }}>
              Tip: If both PCs started from a shared older backup and you want to avoid
              double-counting historical kills/playtime, set Global &amp; Enemy Stats to{' '}
              <strong>Max</strong>; if they represent completely separate play sessions, keep{' '}
              <strong>Sum</strong>.
            </p>

            <div className="grid-3">
              <div className="field">
                <label>Persistent Flags (Spells, Perks, Unlocks)</label>
                <select
                  value={options.flags}
                  onChange={(e) => setOpt('flags', e.target.value as MergeFlagStrategy)}
                >
                  <option value="union">Union (Keep all from A &amp; B)</option>
                  <option value="a">Save A only</option>
                  <option value="b">Save B only</option>
                </select>
              </div>

              <div className="field">
                <label>Collected Orbs (`orbs_new`)</label>
                <select
                  value={options.orbs}
                  onChange={(e) => setOpt('orbs', e.target.value as MergeFlagStrategy)}
                >
                  <option value="union">Union (Keep all from A &amp; B)</option>
                  <option value="a">Save A only</option>
                  <option value="b">Save B only</option>
                </select>
              </div>

              <div className="field">
                <label>Ghost Wands (`bones_new`)</label>
                <select
                  value={options.bones}
                  onChange={(e) => setOpt('bones', e.target.value as MergeBonesStrategy)}
                >
                  <option value="union_dedup">Union + Deduplicate identical wands</option>
                  <option value="union_all">Union (Keep all)</option>
                  <option value="a">Save A only</option>
                  <option value="b">Save B only</option>
                </select>
              </div>

              <div className="field">
                <label>Key-Value Progress Counters (`_stats.salakieli`)</label>
                <select
                  value={options.keyValueStats}
                  onChange={(e) => setOpt('keyValueStats', e.target.value as MergeStatsStrategy)}
                >
                  <option value="sum">Sum (A + B)</option>
                  <option value="max">Max (avoid double-counting shared base)</option>
                  <option value="a">Save A only</option>
                  <option value="b">Save B only</option>
                </select>
              </div>

              <div className="field">
                <label>Global Lifetime Stats (Playtime, Kills, Deaths)</label>
                <select
                  value={options.globalStats}
                  onChange={(e) => setOpt('globalStats', e.target.value as MergeStatsStrategy)}
                >
                  <option value="sum">Sum (A + B)</option>
                  <option value="max">Max (higher per field)</option>
                  <option value="a">Save A only</option>
                  <option value="b">Save B only</option>
                </select>
              </div>

              <div className="field">
                <label>Per-Enemy Stats (`stats_*.xml`)</label>
                <select
                  value={options.enemyStats}
                  onChange={(e) => setOpt('enemyStats', e.target.value as MergeStatsStrategy)}
                >
                  <option value="sum">Sum (A + B)</option>
                  <option value="max">Max (higher per enemy)</option>
                  <option value="a">Save A only</option>
                  <option value="b">Save B only</option>
                </select>
              </div>

              <div className="field">
                <label>Personal Best Records (`highest` / `prev_best`)</label>
                <select
                  value={options.highestStats}
                  onChange={(e) => setOpt('highestStats', e.target.value as 'max' | 'a' | 'b')}
                >
                  <option value="max">Max (best record per field)</option>
                  <option value="a">Save A only</option>
                  <option value="b">Save B only</option>
                </select>
              </div>

              <div className="field">
                <label>Run History (`stats/sessions/`)</label>
                <select
                  value={options.sessions}
                  onChange={(e) => setOpt('sessions', e.target.value as 'union' | 'a' | 'b')}
                >
                  <option value="union">Union (deduplicated by timestamp)</option>
                  <option value="a">Save A only</option>
                  <option value="b">Save B only</option>
                </select>
              </div>

              <div className="field">
                <label>Active Run &amp; Terrain Chunks (`player` + `world/`)</label>
                <select
                  value={options.activeRun}
                  onChange={(e) => setOpt('activeRun', e.target.value as MergeActiveRunStrategy)}
                >
                  <option value="a">Keep Save A&apos;s active run &amp; world</option>
                  <option value="b">Keep Save B&apos;s active run &amp; world</option>
                  <option value="none">No active run (fresh run, merged progress only)</option>
                </select>
              </div>

              <div className="field">
                <label>Mod Load Order (`mod_config.xml`)</label>
                <select
                  value={options.modConfig}
                  onChange={(e) => setOpt('modConfig', e.target.value as MergeModsStrategy)}
                >
                  <option value="union_prefer_a">Union (prefer A&apos;s enabled state)</option>
                  <option value="union_prefer_b">Union (prefer B&apos;s enabled state)</option>
                  <option value="a">Save A only</option>
                  <option value="b">Save B only</option>
                </select>
              </div>

              <div className="field">
                <label>Mod Settings (`mod_settings.bin`)</label>
                <select
                  value={options.modSettings}
                  onChange={(e) => setOpt('modSettings', e.target.value as MergeModsStrategy)}
                >
                  <option value="union_prefer_a">Union (prefer A on conflicts)</option>
                  <option value="union_prefer_b">Union (prefer B on conflicts)</option>
                  <option value="a">Save A only</option>
                  <option value="b">Save B only</option>
                </select>
              </div>

              <div className="field">
                <label>Ghost Wands Cap</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={options.bonesLimit}
                  onChange={(e) => setOpt('bonesLimit', Math.max(1, Number(e.target.value) || 40))}
                />
              </div>
            </div>
          </div>

          <div className="card">
            <div className="row-between" style={{ marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Merged Result Preview</h3>
              <div className="row">
                <button type="button" onClick={onOpenMergedInEditor}>
                  Inspect / Edit in Editor
                </button>
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
                  onClick={onExportMergedZip}
                >
                  Export Merged save00.zip
                </button>
                {typeof window !== 'undefined' && 'showDirectoryPicker' in window && (
                  <button type="button" disabled={busy} onClick={onExportMergedFolder}>
                    Export Merged Folder
                  </button>
                )}
              </div>
            </div>

            <div className="grid-4" style={{ marginBottom: 12 }}>
              <div className="stat-tile">
                <div className="label">Merged Flags</div>
                <div className="value">{preview.summary.flagsTotal}</div>
                <div className="muted" style={{ fontSize: '0.75rem' }}>
                  +{preview.summary.flagsAddedFromA} unique A · +{preview.summary.flagsAddedFromB}{' '}
                  unique B
                </div>
              </div>
              <div className="stat-tile">
                <div className="label">Merged Orbs</div>
                <div className="value">{preview.summary.orbsTotal}</div>
                <div className="muted" style={{ fontSize: '0.75rem' }}>
                  +{preview.summary.orbsAddedFromA} unique A · +{preview.summary.orbsAddedFromB}{' '}
                  unique B
                </div>
              </div>
              <div className="stat-tile">
                <div className="label">Ghost Wands (Bones)</div>
                <div className="value">{preview.summary.bonesTotal}</div>
                <div className="muted" style={{ fontSize: '0.75rem' }}>
                  {preview.summary.bonesDuplicatesSkipped} duplicates skipped
                </div>
              </div>
              <div className="stat-tile">
                <div className="label">Enemies / Sessions</div>
                <div className="value">
                  {preview.summary.enemiesTotal} / {preview.summary.sessionsTotal}
                </div>
                <div className="muted" style={{ fontSize: '0.75rem' }}>
                  {preview.summary.keyValueKeysTotal} stat counters
                </div>
              </div>
            </div>

            {preview.summary.notes.length > 0 && (
              <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--warn)', fontSize: '0.86rem' }}>
                {preview.summary.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
