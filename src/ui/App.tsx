import { useRef } from 'react';
import { useNoitaWorkspace, type EditorTab } from '../state/useNoitaWorkspace';
import { ActiveRunPanel } from './components/ActiveRunPanel';
import { BonesPanel } from './components/BonesPanel';
import { DropZone } from './components/DropZone';
import { MergerPanel } from './components/MergerPanel';
import { ModsPanel } from './components/ModsPanel';
import { OverviewPanel } from './components/OverviewPanel';
import { ProgressPanel } from './components/ProgressPanel';
import { RawFilesPanel } from './components/RawFilesPanel';
import { StatsPanel } from './components/StatsPanel';

const EDITOR_TABS: Array<{ id: EditorTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'progress', label: 'Progress & Unlocks' },
  { id: 'active_run', label: 'Active Run' },
  { id: 'stats', label: 'Stats & Sessions' },
  { id: 'bones', label: 'Ghost Wands' },
  { id: 'mods', label: 'Mods & Settings' },
  { id: 'raw_files', label: 'Raw Files' },
];

export function App() {
  const ws = useNoitaWorkspace();
  const wakInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <h1>Noita Save Editor &amp; Merger</h1>
          <span className="badge">Offline · Client-Side</span>
          {ws.dirty && <span className="badge warn">Unsaved Changes</span>}
        </div>

        <div className="topbar-controls">
          <div className="segmented" role="tablist" aria-label="Workspace mode">
            <button
              type="button"
              className={ws.mode === 'editor' ? 'active' : ''}
              onClick={() => ws.setMode('editor')}
            >
              Save Editor
            </button>
            <button
              type="button"
              className={ws.mode === 'merger' ? 'active' : ''}
              onClick={() => ws.setMode('merger')}
            >
              2-PC Save Merger
            </button>
          </div>

          <button
            type="button"
            disabled={ws.busy}
            title="Optional: load your local Noita data/data.wak to use instant offline sprites instead of Noita Wiki icons"
            onClick={() => wakInputRef.current?.click()}
          >
            {ws.localSprites ? `Icons: Local (${ws.localSprites.count})` : 'Icons: Wiki (Load data.wak)'}
          </button>
          <input
            ref={wakInputRef}
            type="file"
            accept=".wak"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                ws.loadDataWakFile(f);
                e.target.value = '';
              }
            }}
          />

          <label
            className={`spoiler-toggle ${ws.spoilerSafe ? 'safe' : ''}`}
            title="Hides undiscovered secret flags, bosses, orbs, and unlockable spells"
          >
            <input
              type="checkbox"
              checked={ws.spoilerSafe}
              onChange={(e) => ws.setSpoilerSafe(e.target.checked)}
            />
            Spoiler-Safe: <strong>{ws.spoilerSafe ? 'ON' : 'OFF'}</strong>
          </label>

          {ws.mode === 'editor' && ws.save && (
            <>
              <button
                type="button"
                className="primary"
                disabled={ws.busy}
                onClick={() => ws.downloadZip(ws.save!, 'save00-edited.zip')}
              >
                Export ZIP
              </button>
              <button
                type="button"
                disabled={ws.busy}
                onClick={() => {
                  ws.setSave(null);
                }}
              >
                Load Another
              </button>
            </>
          )}
        </div>
      </header>

      {ws.error && (
        <div className="banner error" role="alert">
          <span>{ws.error}</span>
          <button type="button" onClick={() => ws.setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {ws.statusMessage && !ws.error && (
        <div className="banner info">
          <span>{ws.statusMessage}</span>
          {ws.busy && <span>Working...</span>}
        </div>
      )}

      {ws.mode === 'merger' ? (
        <main className="main-content">
          <MergerPanel
            saveA={ws.saveA}
            saveB={ws.saveB}
            options={ws.mergeOptions}
            preview={ws.mergePreview}
            busy={ws.busy}
            onChangeOptions={ws.setMergeOptions}
            onLoadA={(f) => ws.loadFromFileList(f, 'mergeA')}
            onLoadB={(f) => ws.loadFromFileList(f, 'mergeB')}
            onPickDirA={() => ws.loadFromDirectoryPicker('mergeA')}
            onPickDirB={() => ws.loadFromDirectoryPicker('mergeB')}
            onLoadDemoPair={ws.loadDemoPairForMerger}
            onExportMergedZip={() =>
              ws.mergePreview && ws.downloadZip(ws.mergePreview.merged, 'save00-merged.zip')
            }
            onExportMergedFolder={() =>
              ws.mergePreview && ws.exportToFolder(ws.mergePreview.merged)
            }
            onOpenMergedInEditor={ws.openMergedInEditor}
          />
        </main>
      ) : !ws.save ? (
        <main className="main-content" style={{ maxWidth: 820, paddingTop: 42 }}>
          <DropZone
            title="Drop your Noita save00 folder or ZIP archive"
            subtitle="Edit persistent unlocks, spells, perks, enemies, orbs, ghost wands, stats, mod settings, and active runs — or switch to 2-PC Save Merger to combine saves from two computers."
            busy={ws.busy}
            onSelectFiles={(f) => ws.loadFromFileList(f, 'editor')}
            onPickDirectory={() => ws.loadFromDirectoryPicker('editor')}
            onLoadDemo={ws.loadDemo}
          />
        </main>
      ) : (
        <div className="workspace">
          <nav className="sidebar" aria-label="Editor sections">
            {EDITOR_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={ws.tab === t.id ? 'active' : ''}
                onClick={() => ws.setTab(t.id)}
              >
                <span>{t.label}</span>
              </button>
            ))}
          </nav>

          <main className="main-content">
            {ws.tab === 'overview' && (
              <OverviewPanel
                save={ws.save}
                spoilerSafe={ws.spoilerSafe}
                onExportZip={() => ws.downloadZip(ws.save!, 'save00-edited.zip')}
                onExportFolder={() => ws.exportToFolder(ws.save!)}
                onJumpTab={(t) => ws.setTab(t)}
              />
            )}
            {ws.tab === 'progress' && (
              <ProgressPanel
                save={ws.save}
                spoilerSafe={ws.spoilerSafe}
                localSprites={ws.localSprites}
                onMutate={ws.mutateSave}
              />
            )}
            {ws.tab === 'active_run' && (
              <ActiveRunPanel
                save={ws.save}
                spoilerSafe={ws.spoilerSafe}
                localSprites={ws.localSprites}
                onMutate={ws.mutateSave}
              />
            )}
            {ws.tab === 'stats' && <StatsPanel save={ws.save} onMutate={ws.mutateSave} />}
            {ws.tab === 'bones' && (
              <BonesPanel
                save={ws.save}
                spoilerSafe={ws.spoilerSafe}
                localSprites={ws.localSprites}
                onMutate={ws.mutateSave}
              />
            )}
            {ws.tab === 'mods' && <ModsPanel save={ws.save} onMutate={ws.mutateSave} />}
            {ws.tab === 'raw_files' && <RawFilesPanel save={ws.save} />}
          </main>
        </div>
      )}
    </div>
  );
}
