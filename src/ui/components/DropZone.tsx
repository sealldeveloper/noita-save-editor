import { useRef, useState } from 'react';
import { ArrowRight, Check, Copy, FileArchive, FolderOpen, Monitor } from 'lucide-react';
import type { NoitaWorkspaceController } from '../../state/useNoitaWorkspace';

async function collectFiles(transfer: DataTransfer) {
  // The browser only exposes the transfer during the synchronous drop event.
  const entries = Array.from(transfer.items, (item) => item.webkitGetAsEntry?.());
  if (!entries.some(Boolean)) return Array.from(transfer.files);
  const files: File[] = [];
  const visit = async (entry: FileSystemEntry, prefix: string) => {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) =>
        (entry as FileSystemFileEntry).file(resolve, reject),
      );
      Object.defineProperty(file, 'webkitRelativePath', {
        value: prefix + file.name,
        configurable: true,
      });
      files.push(file);
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
          reader.readEntries(resolve, reject),
        );
        if (!batch.length) break;
        for (const child of batch) await visit(child, prefix + entry.name + '/');
      }
    }
  };
  for (const entry of entries) if (entry) await visit(entry, '');
  return files;
}

type Source = 'editor' | 'mergeA' | 'mergeB' | 'recovery';
export function DropZone({
  ws,
  source = 'editor',
}: {
  ws: NoitaWorkspaceController;
  source?: Source;
}) {
  const compact = source === 'mergeA' || source === 'mergeB';
  const [over, setOver] = useState(false);
  const [reading, setReading] = useState(false);
  const folder = useRef<HTMLInputElement>(null);
  const zip = useRef<HTMLInputElement>(null);
  const busy = ws.busy || reading;

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (busy) return;
    setReading(true);
    try {
      const files = await collectFiles(e.dataTransfer);
      if (!files.length) ws.setError('No files found. Choose your save00 folder or a ZIP archive.');
      else if (source === 'recovery' && files.length > 1) {
        // A ZIP must reach the save loader on its own, even if logs were dropped with it.
        const archive = files.find((file) => /\.zip$/i.test(file.name));
        const logs = files.filter((file) => /\.(txt|log)$/i.test(file.name));
        if (archive && logs.length === files.length - 1) {
          await ws.addRecoveryLogs(logs);
          await ws.loadFromFileList([archive], source);
        } else {
          await ws.loadFromFileList(files, source);
        }
      } else await ws.loadFromFileList(files, source);
    } catch {
      ws.setError('Could not read the dropped files. Try the folder or ZIP picker.');
    } finally {
      setReading(false);
    }
  };
  const select = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) void ws.loadFromFileList(Array.from(e.target.files), source);
    e.target.value = '';
  };

  return (
    <div
      className={`dropzone ${compact ? 'compact' : ''} ${over ? 'dragover' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!busy) setOver(true);
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget))
          setOver(false);
      }}
      onDrop={handleDrop}
    >
      {!compact && (
        <img className="chest" src="./treasure-chest.png" width="72" height="52" alt="" />
      )}
      {compact ? (
        <h2>Save {source === 'mergeA' ? 'A' : 'B'}</h2>
      ) : source === 'recovery' ? (
        <h1>Recover a run</h1>
      ) : (
        <h1>Open a save</h1>
      )}
      <p>
        {reading ? (
          'Reading files…'
        ) : over ? (
          'Drop your save here'
        ) : source === 'recovery' ? (
          <>
            Drop a <code>save00</code> folder or ZIP to check for Entangled Worlds issues and find
            Holy Mountain landing sites.
          </>
        ) : (
          <>
            Drop your <code>save00</code> folder or ZIP archive here
          </>
        )}
      </p>
      <div className="row centered">
        <button
          className={compact ? '' : 'primary'}
          disabled={busy}
          onClick={() =>
            'showDirectoryPicker' in window
              ? ws.loadFromDirectoryPicker(source)
              : folder.current?.click()
          }
        >
          <FolderOpen />
          Open folder
        </button>
        <button disabled={busy} onClick={() => zip.current?.click()}>
          <FileArchive />
          Open ZIP
        </button>
      </div>
      {source === 'editor' && (
        <button className="link demo" disabled={busy} onClick={ws.loadDemo}>
          Try a demo save <ArrowRight />
        </button>
      )}
      {source === 'recovery' && (
        <button className="link demo" disabled={busy} onClick={ws.loadDemoForRecovery}>
          Try a demo run <ArrowRight />
        </button>
      )}
      <input ref={folder} type="file" multiple webkitdirectory="" hidden onChange={select} />
      <input ref={zip} type="file" accept=".zip,application/zip" hidden onChange={select} />
    </div>
  );
}

const paths = {
  Windows: '%USERPROFILE%\\AppData\\LocalLow\\Nolla_Games_Noita\\save00',
  'Linux / Proton':
    '~/.local/share/Steam/steamapps/compatdata/881100/pfx/drive_c/users/steamuser/AppData/LocalLow/Nolla_Games_Noita/save00',
};
export function Locations() {
  const [system, setSystem] = useState<keyof typeof paths>('Windows');
  const [feedback, setFeedback] = useState('');
  const path = paths[system];
  async function copy() {
    try {
      await navigator.clipboard.writeText(path);
      setFeedback('Copied');
    } catch {
      setFeedback('Select and copy the path manually');
    }
    window.setTimeout(() => setFeedback(''), 2500);
  }
  return (
    <section className="locations">
      <div className="row-between">
        <h2>
          <Monitor />
          Save location
        </h2>
        <div className="switcher">
          {(Object.keys(paths) as (keyof typeof paths)[]).map((os) => (
            <button
              key={os}
              aria-pressed={os === system}
              onClick={() => {
                setSystem(os);
                setFeedback('');
              }}
            >
              {os}
            </button>
          ))}
        </div>
      </div>
      <div className="path">
        <code>{path}</code>
        <button className="icon" aria-label="Copy save path" title="Copy save path" onClick={copy}>
          {feedback === 'Copied' ? <Check /> : <Copy />}
        </button>
        {feedback && (
          <span className="copy-note" role="status">
            {feedback}
          </span>
        )}
      </div>
      <p>Close Noita and back up your save before replacing any files.</p>
    </section>
  );
}
