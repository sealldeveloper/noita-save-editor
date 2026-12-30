import { CATALOG, formatPlaytime, type NoitaSave } from '../../core';

interface OverviewPanelProps {
  save: NoitaSave;
  spoilerSafe: boolean;
  onExportZip: () => void;
  onExportFolder: () => void;
  onJumpTab: (tab: 'progress' | 'active_run' | 'stats' | 'bones' | 'mods' | 'raw_files') => void;
}

export function OverviewPanel({
  save,
  spoilerSafe,
  onExportZip,
  onExportFolder,
  onJumpTab,
}: OverviewPanelProps) {
  const flagSet = new Set(save.persistent.flags);
  const spellsFound = CATALOG.spells.filter((s) => flagSet.has(s.flag)).length;
  const perksFound = CATALOG.perks.filter((p) => flagSet.has(p.flag)).length;
  const progressEnemies = CATALOG.enemies.filter((e) => e.inProgressMenu);
  const enemiesKilled = progressEnemies.filter(
    (e) => (save.enemyStats[e.id]?.deaths ?? 0) > 0 || (save.gameStats?.keyValueStats[e.id] ?? 0) > 0,
  ).length;

  const global = save.gameStats?.global;
  const activePlayer = save.activeRun.player;

  return (
    <div>
      <div className="card">
        <div className="row-between">
          <div>
            <h2 style={{ marginBottom: 4 }}>{save.label}</h2>
            <div className="muted" style={{ fontSize: '0.84rem' }}>
              Root prefix: <span className="mono">{save.rootPrefix}</span> · {save.rawFiles.size}{' '}
              loaded files · Spoiler-Safe Mode:{' '}
              <strong>{spoilerSafe ? 'ON (undiscovered secrets hidden)' : 'OFF (all items visible)'}</strong>
            </div>
          </div>
          <div className="row">
            <button type="button" className="primary" onClick={onExportZip}>
              Export Edited save00.zip
            </button>
            {typeof window !== 'undefined' && 'showDirectoryPicker' in window && (
              <button type="button" onClick={onExportFolder}>
                Export to Folder
              </button>
            )}
          </div>
        </div>
      </div>

      {save.warnings.length > 0 && (
        <div className="card" style={{ borderColor: 'var(--warn)' }}>
          <h3 style={{ color: 'var(--warn)' }}>Parse Warnings ({save.warnings.length})</h3>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {save.warnings.map((w, i) => (
              <li key={i} className="mono">
                {w}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid-4" style={{ marginBottom: 16 }}>
        <div className="stat-tile">
          <div className="label">Spells Discovered</div>
          <div className="value">
            {spellsFound} / {CATALOG.spells.length}
          </div>
        </div>
        <div className="stat-tile">
          <div className="label">Perks Discovered</div>
          <div className="value">
            {perksFound} / {CATALOG.perks.length}
          </div>
        </div>
        <div className="stat-tile">
          <div className="label">Progress Enemies</div>
          <div className="value">
            {enemiesKilled} / {progressEnemies.length}
          </div>
        </div>
        <div className="stat-tile">
          <div className="label">Orbs Collected</div>
          <div className="value">{save.persistent.orbs.length}</div>
        </div>
        <div className="stat-tile">
          <div className="label">Persistent Flags</div>
          <div className="value">{save.persistent.flags.length}</div>
        </div>
        <div className="stat-tile">
          <div className="label">Ghost Wands (Bones)</div>
          <div className="value">{save.persistent.bones.length}</div>
        </div>
        <div className="stat-tile">
          <div className="label">Total Playtime</div>
          <div className="value">
            {global ? formatPlaytime(Number(global.playtime ?? 0)) : 'N/A'}
          </div>
        </div>
        <div className="stat-tile">
          <div className="label">Total Deaths / Kills</div>
          <div className="value">
            {global ? `${global.death_count} / ${global.enemies_killed}` : 'N/A'}
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3>Active Run Status</h3>
          {activePlayer ? (
            <div>
              <p style={{ marginTop: 0 }}>
                Active run detected (<span className="mono">{activePlayer.sourcePath}</span>).
              </p>
              <div className="grid-2" style={{ gap: 8, marginBottom: 12 }}>
                <div className="stat-tile">
                  <div className="label">HP / Max HP</div>
                  <div className="value" style={{ fontSize: '1.05rem' }}>
                    {activePlayer.hp} / {activePlayer.maxHp}
                  </div>
                </div>
                <div className="stat-tile">
                  <div className="label">Gold</div>
                  <div className="value" style={{ fontSize: '1.05rem' }}>
                    {activePlayer.hasReachedInfiniteGold ? '∞' : activePlayer.gold.toLocaleString()}
                  </div>
                </div>
                <div className="stat-tile">
                  <div className="label">Position</div>
                  <div className="value mono" style={{ fontSize: '0.95rem' }}>
                    ({activePlayer.x.toFixed(0)}, {activePlayer.y.toFixed(0)})
                  </div>
                </div>
                <div className="stat-tile">
                  <div className="label">Wands / World Chunks</div>
                  <div className="value" style={{ fontSize: '1.05rem' }}>
                    {activePlayer.wands.length} / {save.activeRun.worldFilesCount}
                  </div>
                </div>
              </div>
              <button type="button" onClick={() => onJumpTab('active_run')}>
                Edit Active Run →
              </button>
            </div>
          ) : (
            <div>
              <p className="muted" style={{ marginTop: 0 }}>
                No in-progress run (`player.xml`) in this save — persistent progress, stats, bones,
                and mod settings are all loaded and editable.
              </p>
              <button type="button" onClick={() => onJumpTab('progress')}>
                Edit Persistent Progress →
              </button>
            </div>
          )}
        </div>

        <div className="card">
          <h3>Quick Actions &amp; Safety</h3>
          <ul style={{ marginTop: 0, paddingLeft: 18, fontSize: '0.88rem' }}>
            <li>Always close Noita before replacing your `save00` folder.</li>
            <li>Keep a backup copy of your original `save00` before testing edited saves.</li>
            <li>
              All `.salakieli` encrypted files and `mod_settings.bin` are decrypted and re-encrypted
              natively in your browser.
            </li>
            <li>
              Untouched terrain chunks (`world/*`) and unknown files are preserved byte-for-byte on
              export.
            </li>
          </ul>
          <div className="row">
            <button type="button" onClick={() => onJumpTab('stats')}>
              Stats &amp; Sessions
            </button>
            <button type="button" onClick={() => onJumpTab('bones')}>
              Ghost Wands
            </button>
            <button type="button" onClick={() => onJumpTab('mods')}>
              Mods ({save.modConfig.length})
            </button>
            <button type="button" onClick={() => onJumpTab('raw_files')}>
              Raw Files
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
