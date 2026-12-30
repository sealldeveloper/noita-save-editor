import { FileText, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  decryptSalakieliText,
  detectSalakieliKind,
  exportNoitaSaveToFiles,
  type NoitaSave,
} from '../../core';

interface RawFilesPanelProps {
  save: NoitaSave;
}

const decoder = new TextDecoder('utf-8');

export function RawFilesPanel({ save }: RawFilesPanelProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [files, setFiles] = useState<Map<string, Uint8Array>>(new Map());
  const [selected, setSelected] = useState<string>('');
  const [preview, setPreview] = useState<string>('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let alive = true;
    exportNoitaSaveToFiles(save)
      .then((map) => {
        if (alive) setFiles(map);
      })
      .catch((err) => {
        if (alive) setError(String(err));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [save]);

  const sortedPaths = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Array.from(files.keys())
      .filter((p) => !q || p.toLowerCase().includes(q))
      .sort();
  }, [files, search]);

  useEffect(() => {
    if (!selected) {
      setPreview('');
      return;
    }
    const bytes = files.get(selected);
    if (!bytes) {
      setPreview('');
      return;
    }
    let alive = true;
    const salKind = detectSalakieliKind(selected);
    if (salKind) {
      decryptSalakieliText(bytes, salKind)
        .then((txt) => {
          if (alive) setPreview(`<!-- Decrypted .salakieli (${salKind}) -->\n${txt}`);
        })
        .catch((err) => {
          if (alive) setPreview(`Decrypt error: ${(err as Error).message}`);
        });
    } else if (
      selected.endsWith('.xml') ||
      selected.endsWith('.vdf') ||
      selected.endsWith('.txt')
    ) {
      setPreview(decoder.decode(bytes));
    } else if (bytes.byteLength === 0) {
      setPreview('(0-byte marker file)');
    } else {
      const hex = Array.from(bytes.subarray(0, 256))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join(' ');
      setPreview(
        `Binary file (${bytes.byteLength.toLocaleString()} bytes)\nFirst 256 bytes:\n${hex}`,
      );
    }
    return () => {
      alive = false;
    };
  }, [selected, files]);

  if (loading) return <p role="status">Preparing export preview…</p>;
  if (error) return <p role="alert">{error}</p>;
  return (
    <div className="file-browser">
      <section>
        <label className="search">
          <Search />
          <input
            type="search"
            placeholder="Filter file paths"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <p className="result-count">
          {sortedPaths.length} files in <code>{save.rootPrefix || 'save00/'}</code>
        </p>
        <div className="file-list">
          {sortedPaths.map((path) => (
            <button key={path} aria-pressed={selected === path} onClick={() => setSelected(path)}>
              <code>{path}</code>
              <small>{files.get(path)!.byteLength.toLocaleString()} B</small>
            </button>
          ))}
          {!sortedPaths.length && <p>No matching files.</p>}
        </div>
      </section>
      {selected ? (
        <section className="file-preview">
          <h3>{selected}</h3>
          <textarea aria-label="File contents" className="code-editor" readOnly value={preview} />
        </section>
      ) : (
        <div className="empty">
          <FileText />
          <h2>Export preview</h2>
          <p>Select a file to inspect its contents before export.</p>
        </div>
      )}
    </div>
  );
}
