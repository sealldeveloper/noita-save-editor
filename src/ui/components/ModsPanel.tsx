import { useState } from 'react';
import type { ModSettingType, ModSettingValue, NoitaSave } from '../../core';

interface ModsPanelProps {
  save: NoitaSave;
  onMutate: (updater: (prev: NoitaSave) => NoitaSave) => void;
}

export function ModsPanel({ save, onMutate }: ModsPanelProps) {
  const [search, setSearch] = useState('');
  const [newModName, setNewModName] = useState('');
  const [newSettingKey, setNewSettingKey] = useState('');
  const [newSettingType, setNewSettingType] = useState<ModSettingType>(3);
  const [newSettingVal, setNewSettingVal] = useState('');

  const q = search.trim().toLowerCase();

  const moveMod = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= save.modConfig.length) return;
    onMutate((prev) => {
      const next = [...prev.modConfig];
      const tmp = next[idx];
      next[idx] = next[target];
      next[target] = tmp;
      return { ...prev, modConfig: next };
    });
  };

  const updateModSetting = (key: string, nextVal: ModSettingValue) => {
    onMutate((prev) => {
      if (!prev.modSettings) return prev;
      return {
        ...prev,
        modSettings: {
          ...prev.modSettings,
          entries: prev.modSettings.entries.map((e) =>
            e.key === key
              ? {
                  ...e,
                  value: nextVal,
                  nextValue: e.nextValueType === e.valueType ? nextVal : e.nextValue,
                }
              : e,
          ),
        },
      };
    });
  };

  const deleteModSetting = (key: string) => {
    onMutate((prev) => {
      if (!prev.modSettings) return prev;
      return {
        ...prev,
        modSettings: {
          ...prev.modSettings,
          entries: prev.modSettings.entries.filter((e) => e.key !== key),
        },
      };
    });
  };

  const filteredSettings = (save.modSettings?.entries ?? []).filter(
    (e) => !q || e.key.toLowerCase().includes(q) || String(e.value ?? '').toLowerCase().includes(q),
  );

  return (
    <div>
      <div className="card">
        <h3>Mod Load Order (`mod_config.xml` — {save.modConfig.length} mods)</h3>
        {save.modConfig.length === 0 ? (
          <p className="muted">No `mod_config.xml` entries found.</p>
        ) : (
          <div className="table-wrap" style={{ marginBottom: 12 }}>
            <table>
              <thead>
                <tr>
                  <th>Enabled</th>
                  <th>Mod Name</th>
                  <th>Workshop ID</th>
                  <th>Order</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {save.modConfig.map((m, idx) => (
                  <tr key={`${m.name}-${idx}`}>
                    <td>
                      <input
                        type="checkbox"
                        checked={m.enabled}
                        onChange={(e) =>
                          onMutate((prev) => ({
                            ...prev,
                            modConfig: prev.modConfig.map((x, i) =>
                              i === idx ? { ...x, enabled: e.target.checked } : x,
                            ),
                          }))
                        }
                      />
                    </td>
                    <td className="mono">{m.name}</td>
                    <td className="mono muted">{m.workshopItemId}</td>
                    <td>
                      <div className="row" style={{ gap: 4 }}>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveMod(idx, -1)}
                          style={{ padding: '2px 7px' }}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={idx === save.modConfig.length - 1}
                          onClick={() => moveMod(idx, 1)}
                          style={{ padding: '2px 7px' }}
                        >
                          ↓
                        </button>
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="danger"
                        onClick={() =>
                          onMutate((prev) => ({
                            ...prev,
                            modConfig: prev.modConfig.filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="row">
          <input
            type="text"
            placeholder="Add mod ID..."
            value={newModName}
            onChange={(e) => setNewModName(e.target.value)}
          />
          <button
            type="button"
            onClick={() => {
              const name = newModName.trim();
              if (!name) return;
              onMutate((prev) => ({
                ...prev,
                modConfig: [
                  ...prev.modConfig,
                  { name, enabled: true, settingsFoldOpen: false, workshopItemId: '0' },
                ],
              }));
              setNewModName('');
            }}
          >
            + Add Mod
          </button>
        </div>
      </div>

      <div className="card">
        <div className="row-between" style={{ marginBottom: 10 }}>
          <div>
            <h3 style={{ marginBottom: 2 }}>
              Binary Mod Settings (`mod_settings.bin` — {save.modSettings?.entries.length ?? 0} keys)
            </h3>
            <span className="muted" style={{ fontSize: '0.8rem' }}>
              Native FastLZ + binary parser &amp; re-encoder (preserved across 2-PC merges!)
            </span>
          </div>
          <input
            type="search"
            placeholder="Filter mod settings..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {filteredSettings.length === 0 ? (
          <p className="muted">No matching `mod_settings.bin` entries.</p>
        ) : (
          <div className="table-wrap" style={{ marginBottom: 12 }}>
            <table>
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Type</th>
                  <th>Value</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filteredSettings.map((e) => (
                  <tr key={e.key}>
                    <td className="mono">{e.key}</td>
                    <td>
                      <span className="badge">
                        {e.valueType === 1
                          ? 'bool'
                          : e.valueType === 2
                            ? 'number'
                            : e.valueType === 3
                              ? 'string'
                              : 'none'}
                      </span>
                    </td>
                    <td>
                      {e.valueType === 1 ? (
                        <input
                          type="checkbox"
                          checked={Boolean(e.value)}
                          onChange={(ev) => updateModSetting(e.key, ev.target.checked)}
                        />
                      ) : e.valueType === 2 ? (
                        <input
                          type="number"
                          step="any"
                          value={typeof e.value === 'number' ? e.value : 0}
                          onChange={(ev) => updateModSetting(e.key, Number(ev.target.value) || 0)}
                        />
                      ) : (
                        <input
                          type="text"
                          value={String(e.value ?? '')}
                          onChange={(ev) => updateModSetting(e.key, ev.target.value)}
                          style={{ width: '100%', minWidth: 220 }}
                        />
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="danger"
                        onClick={() => deleteModSetting(e.key)}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="row">
          <input
            type="text"
            placeholder="mod_id.setting_key"
            value={newSettingKey}
            onChange={(e) => setNewSettingKey(e.target.value)}
            style={{ minWidth: 220 }}
          />
          <select
            value={newSettingType}
            onChange={(e) => setNewSettingType(Number(e.target.value) as ModSettingType)}
          >
            <option value={1}>bool</option>
            <option value={2}>number</option>
            <option value={3}>string</option>
          </select>
          <input
            type="text"
            placeholder="value"
            value={newSettingVal}
            onChange={(e) => setNewSettingVal(e.target.value)}
          />
          <button
            type="button"
            onClick={() => {
              const key = newSettingKey.trim();
              if (!key) return;
              const parsed: ModSettingValue =
                newSettingType === 1
                  ? newSettingVal === 'true' || newSettingVal === '1'
                  : newSettingType === 2
                    ? Number(newSettingVal) || 0
                    : newSettingVal;
              onMutate((prev) => {
                const base = prev.modSettings ?? { version: 0, entries: [] };
                const filtered = base.entries.filter((x) => x.key !== key);
                return {
                  ...prev,
                  modSettings: {
                    ...base,
                    entries: [
                      ...filtered,
                      {
                        key,
                        valueType: newSettingType,
                        value: parsed,
                        nextValueType: newSettingType,
                        nextValue: parsed,
                      },
                    ].sort((a, b) => a.key.localeCompare(b.key)),
                  },
                };
              });
              setNewSettingKey('');
              setNewSettingVal('');
            }}
          >
            + Add Setting
          </button>
        </div>
      </div>

      {save.sharedConfigXml !== null && (
        <div className="card">
          <h3>Shared Game Config (`save_shared/config.xml`)</h3>
          <textarea
            className="code-editor"
            value={save.sharedConfigXml}
            onChange={(e) => onMutate((prev) => ({ ...prev, sharedConfigXml: e.target.value }))}
          />
        </div>
      )}
    </div>
  );
}
