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
  const [files, setFiles] = useState<Map<string, Uint8Array>>(new Map());
  const [selected, setSelected] = useState<string>('');
  const [preview, setPreview] = useState<string>('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let alive = true;
    exportNoitaSaveToFiles(save).then((map) => {
      if (alive) setFiles(map);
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
      setPreview(`Binary file (${bytes.byteLength.toLocaleString()} bytes)\nFirst 256 bytes:\n${hex}`);
    }
    return () => {
      alive = false;
    };
  }, [selected, files]);

  return (
    <div className="grid-2">
      <div className="card">
        <div className="row-between" style={{ marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Export File Tree ({files.size} files)</h3>
          <input
            type="search"
            placeholder="Filter paths..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="table-wrap" style={{ maxHeight: 520 }}>
          <table>
            <thead>
              <tr>
                <th>Path (relative to save00/)</th>
                <th>Size</th>
              </tr>
            </thead>
            <tbody>
              {sortedPaths.map((p) => {
                const sz = files.get(p)?.byteLength ?? 0;
                return (
                  <tr
                    key={p}
                    onClick={() => setSelected(p)}
                    style={{
                      cursor: 'pointer',
                      background: selected === p ? 'rgba(168,117,255,0.14)' : undefined,
                    }}
                  >
                    <td className="mono">{p}</td>
                    <td className="muted">{sz.toLocaleString()} B</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h3>Inspector {selected ? `— ${selected}` : ''}</h3>
        {selected ? (
          <textarea className="code-editor" readOnly value={preview} />
        ) : (
          <p className="muted">
            Select any file on the left to inspect its live serialized output (`.salakieli` files
            are decrypted on the fly).
          </p>
        )}
      </div>
    </div>
  );
}
