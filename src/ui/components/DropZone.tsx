import { useRef, useState } from 'react';

interface DropZoneProps {
  title: string;
  subtitle?: string;
  compact?: boolean;
  busy?: boolean;
  onSelectFiles: (files: FileList | File[]) => void;
  onPickDirectory?: () => void;
  onLoadDemo?: () => void;
  demoLabel?: string;
}

export function DropZone({
  title,
  subtitle,
  compact = false,
  busy = false,
  onSelectFiles,
  onPickDirectory,
  onLoadDemo,
  demoLabel = 'Load Demo Save',
}: DropZoneProps) {
  const [dragover, setDragover] = useState(false);
  const zipRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragover(false);
    const items = e.dataTransfer.items;
    if (items && items.length > 0) {
      const collected: File[] = [];
      const readEntry = async (entry: FileSystemEntry, prefix: string): Promise<void> => {
        if (entry.isFile) {
          const file = await new Promise<File>((resolve, reject) =>
            (entry as FileSystemFileEntry).file(resolve, reject),
          );
          const rel = prefix ? `${prefix}/${file.name}` : file.name;
          Object.defineProperty(file, 'webkitRelativePath', { value: rel, configurable: true });
          collected.push(file);
        } else if (entry.isDirectory) {
          const reader = (entry as FileSystemDirectoryEntry).createReader();
          const readAll = async (): Promise<FileSystemEntry[]> => {
            const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
              reader.readEntries(resolve, reject),
            );
            if (batch.length === 0) return [];
            return [...batch, ...(await readAll())];
          };
          const children = await readAll();
          const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
          for (const ch of children) {
            await readEntry(ch, nextPrefix);
          }
        }
      };

      let usedEntries = false;
      for (const item of Array.from(items)) {
        const entry = item.webkitGetAsEntry?.();
        if (entry) {
          usedEntries = true;
          await readEntry(entry, '');
        }
      }
      if (usedEntries && collected.length > 0) {
        onSelectFiles(collected);
        return;
      }
    }
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onSelectFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      className={`dropzone ${dragover ? 'dragover' : ''}`}
      style={compact ? { padding: '16px 14px' } : undefined}
      onDragOver={(e) => {
        e.preventDefault();
        setDragover(true);
      }}
      onDragLeave={() => setDragover(false)}
      onDrop={handleDrop}
    >
      <h3 style={{ margin: '0 0 6px' }}>{title}</h3>
      {subtitle && (
        <p className="muted" style={{ margin: '0 0 12px', fontSize: '0.88rem' }}>
          {subtitle}
        </p>
      )}

      <div className="row" style={{ justifyContent: 'center', marginBottom: compact ? 0 : 12 }}>
        <button
          type="button"
          className="primary"
          disabled={busy}
          onClick={() => folderRef.current?.click()}
        >
          Open save00 Folder
        </button>
        <button type="button" disabled={busy} onClick={() => zipRef.current?.click()}>
          Open ZIP Archive
        </button>
        {onPickDirectory && typeof window !== 'undefined' && 'showDirectoryPicker' in window && (
          <button type="button" disabled={busy} onClick={onPickDirectory}>
            Browser Folder Picker
          </button>
        )}
        {onLoadDemo && (
          <button type="button" disabled={busy} onClick={onLoadDemo}>
            {demoLabel}
          </button>
        )}
      </div>

      {!compact && (
        <div className="muted" style={{ fontSize: '0.78rem', marginTop: 10 }}>
          <div>
            Windows save path:{' '}
            <span className="mono">%USERPROFILE%\AppData\LocalLow\Nolla_Games_Noita\save00</span>
          </div>
          <div>
            Steam Proton (Linux):{' '}
            <span className="mono">
              .../steamapps/compatdata/881100/pfx/drive_c/users/steamuser/AppData/LocalLow/Nolla_Games_Noita/save00
            </span>
          </div>
          <div style={{ marginTop: 4 }}>
            100% client-side in your browser — your save files are never uploaded anywhere.
          </div>
        </div>
      )}

      <input
        ref={folderRef}
        type="file"
        multiple
        webkitdirectory=""
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onSelectFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />
      <input
        ref={zipRef}
        type="file"
        accept=".zip,application/zip"
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onSelectFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />
    </div>
  );
}
