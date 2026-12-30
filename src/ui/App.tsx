import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ChartNoAxesColumn,
  ChevronDown,
  FilePenLine,
  Files,
  Folder,
  GitMerge,
  HeartPulse,
  Images,
  LayoutDashboard,
  LockKeyhole,
  Puzzle,
  ScrollText,
  Swords,
  WandSparkles,
  X,
} from 'lucide-react';
import {
  useNoitaWorkspace,
  type EditorTab,
  type NoitaWorkspaceController,
} from '../state/useNoitaWorkspace';
import type { NoitaSave } from '../core';
import { DropZone, Locations } from './components/DropZone';
import { OverviewPanel } from './components/OverviewPanel';
import { ProgressPanel, type ProgressSubTab } from './components/ProgressPanel';
import { ActiveRunPanel } from './components/ActiveRunPanel';
import { StatsPanel } from './components/StatsPanel';
import { BonesPanel } from './components/BonesPanel';
import { ModsPanel } from './components/ModsPanel';
import { RawFilesPanel } from './components/RawFilesPanel';
import { MergerPanel } from './components/MergerPanel';
import { RecoveryPanel } from './components/RecoveryPanel';
import { ExportActions } from './components/ExportActions';

const sections = {
  overview: ['Overview', LayoutDashboard],
  progress: ['Progress', ScrollText],
  active_run: ['Active run', Swords],
  stats: ['Stats & sessions', ChartNoAxesColumn],
  bones: ['Ghost wands', WandSparkles],
  mods: ['Mods & settings', Puzzle],
  raw_files: ['Save files', Files],
} as const;
const tabs = Object.keys(sections) as EditorTab[];

function Header({ ws }: { ws: NoitaWorkspaceController }) {
  const sprites = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  return (
    <header className="appbar">
      <div className="bar">
        <div className="brand">
          <img src="./noita.ico" width="32" height="32" alt="" />
          Noita <span>Save Editor</span>
        </div>
        <nav className="modes" aria-label="Workspace">
          {(['editor', 'merger', 'recovery'] as const).map((mode) => (
            <button
              key={mode}
              aria-current={ws.mode === mode ? 'page' : undefined}
              disabled={ws.busy}
              onClick={() => {
                ws.setMode(mode);
                ws.setError(null);
              }}
            >
              {mode === 'editor' ? (
                <>
                  <FilePenLine />
                  Editor
                </>
              ) : mode === 'merger' ? (
                <>
                  <GitMerge />
                  Merge saves
                </>
              ) : (
                <>
                  <HeartPulse />
                  Recover run
                </>
              )}
            </button>
          ))}
        </nav>
        <div className="bar-right">
          <span className="local">
            <LockKeyhole />
            Saves stay on this device
          </span>
          <button className="quiet" onClick={() => sprites.current?.showModal()}>
            <Images />
            {ws.localSprites ? 'Local sprites' : 'Sprites'}
          </button>
        </div>
      </div>
      <dialog ref={sprites} aria-labelledby="sprites-title">
        <div className="row-between">
          <h2 id="sprites-title">Game sprites</h2>
          <button className="icon" aria-label="Close" onClick={() => sprites.current?.close()}>
            <X />
          </button>
        </div>
        <p>
          {ws.localSprites
            ? `Using ${ws.localSprites.count.toLocaleString()} local sprites.`
            : 'Item icons load from the Noita Wiki by default.'}
        </p>
        <p>
          For offline icons, open <code>data.wak</code> from your Noita installation. It stays in
          this browser until you reload the page.
        </p>
        <button className="primary" disabled={ws.busy} onClick={() => input.current?.click()}>
          <Folder />
          Open data.wak
        </button>
        <input
          type="file"
          ref={input}
          hidden
          accept=".wak"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              sprites.current?.close();
              void ws.loadDataWakFile(file);
            }
            e.target.value = '';
          }}
        />
      </dialog>
    </header>
  );
}

function Editor({ ws, save }: { ws: NoitaWorkspaceController; save: NoitaSave }) {
  const [progressTab, setProgressTab] = useState<ProgressSubTab>('spells');
  const { tab, setTab, mutateSave: onMutate, localSprites } = ws;
  const props = { save, onMutate, localSprites };
  const close = () => {
    if (!ws.dirty || window.confirm('Close this save and discard unexported changes?')) {
      ws.setSave(null);
      ws.setError(null);
    }
  };
  return (
    <main className="workspace">
      <aside>
        <div className="source">
          <Folder />
          <div>
            <strong title={save.label}>{save.label}</strong>
            {ws.dirty ? (
              <small className="dirty" role="status">
                Edited
              </small>
            ) : (
              <small>
                {save.rawFiles.size
                  ? `${save.rawFiles.size.toLocaleString()} source files`
                  : 'In memory'}
              </small>
            )}
          </div>
          <button
            className="icon"
            title="Close save"
            aria-label="Close save"
            disabled={ws.busy}
            onClick={close}
          >
            <X />
          </button>
        </div>
        <nav aria-label="Edit save" className="sections">
          {tabs.map((key) => {
            const [name, Icon] = sections[key];
            return (
              <button
                key={key}
                aria-current={tab === key ? 'page' : undefined}
                onClick={() => setTab(key)}
              >
                <Icon />
                {name}
              </button>
            );
          })}
        </nav>
        <div className="mobile-nav">
          <select
            aria-label="Edit section"
            value={tab}
            onChange={(e) => setTab(e.target.value as EditorTab)}
          >
            {tabs.map((key) => (
              <option key={key} value={key}>
                {sections[key][0]}
              </option>
            ))}
          </select>
          <ChevronDown />
        </div>
      </aside>
      <section className="editor-content">
        <div className="page-title row-between">
          <h1>{sections[tab][0]}</h1>
          <div className="row">
            <ExportActions ws={ws} save={save} />
          </div>
        </div>
        <div inert={ws.busy}>
          {tab === 'overview' && (
            <OverviewPanel
              save={save}
              onJumpTab={setTab}
              onProgress={(target) => {
                setProgressTab(target);
                setTab('progress');
              }}
            />
          )}
          {tab === 'progress' && <ProgressPanel {...props} initialTab={progressTab} />}
          {tab === 'active_run' && <ActiveRunPanel {...props} />}
          {tab === 'stats' && <StatsPanel {...props} />}
          {tab === 'bones' && <BonesPanel {...props} />}
          {tab === 'mods' && <ModsPanel {...props} />}
          {tab === 'raw_files' && <RawFilesPanel save={save} />}
        </div>
      </section>
    </main>
  );
}

function Feedback({ ws }: { ws: NoitaWorkspaceController }) {
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (
      ws.busy ||
      ws.error ||
      !ws.statusMessage ||
      ws.statusMessage.startsWith('Loaded synthetic') ||
      ws.statusMessage.startsWith('Scanned ')
    ) {
      setNotice('');
      return;
    }
    setNotice(ws.statusMessage);
    const id = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(id);
  }, [ws.statusMessage, ws.busy, ws.error]);
  useEffect(() => {
    setNotice('');
  }, [ws.mode]);
  useEffect(() => {
    if (!ws.save && ws.mode === 'editor') setNotice('');
  }, [ws.mode, ws.save === null]);
  if (ws.error)
    return (
      <div className="toast error" role="alert">
        <AlertCircle />
        {ws.error}
        <button className="icon" aria-label="Dismiss error" onClick={() => ws.setError(null)}>
          <X />
        </button>
      </div>
    );
  return (
    <div role="status">
      {(ws.busy || notice) && (
        <div className="toast">{ws.busy ? 'Reading or writing local files…' : notice}</div>
      )}
    </div>
  );
}

export function App() {
  const ws = useNoitaWorkspace();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [ws.tab, ws.mode, ws.save === null]);
  const unsaved = Boolean(ws.save && ws.dirty);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);
  return (
    <>
      <Header ws={ws} />
      <Feedback ws={ws} />
      {ws.mode === 'merger' ? (
        <MergerPanel ws={ws} />
      ) : ws.mode === 'recovery' ? (
        <RecoveryPanel ws={ws} />
      ) : ws.save ? (
        <Editor ws={ws} save={ws.save} />
      ) : (
        <main className="welcome">
          <DropZone ws={ws} />
          <Locations />
        </main>
      )}
    </>
  );
}
