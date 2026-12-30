import { useCallback, useEffect, useMemo, useState } from 'react';
import { unzipSync, zipSync } from 'fflate';
import {
  applyRecoveryPlan,
  buildLocalSpritePack,
  createDemoRecoveryBundle,
  createDemoSave,
  createRecommendedRecoveryPlan,
  DEFAULT_MERGE_OPTIONS,
  exportNoitaSaveToFiles,
  exportNoitaSaveToZip,
  inspectRecoverySave,
  mergeNoitaSaves,
  normalizeSaveFileMap,
  parseNoitaSaveFromFileList,
  parseNoitaSaveFromFiles,
  parseNoitaSaveFromZip,
  parseRecoveryLogBytes,
  type LocalSpritePack,
  type MergeOptions,
  type MergeResult,
  type NoitaSave,
  type RecoveryLog,
  type RecoveryPlan,
  type RecoveryScan,
} from '../core';

export type AppMode = 'editor' | 'merger' | 'recovery';
export type LoadTarget = 'editor' | 'mergeA' | 'mergeB' | 'recovery';

export interface RecoverySource {
  label: string;
  files: Map<string, Uint8Array>;
  sharedConfig: Uint8Array | null;
}
export type EditorTab =
  | 'overview'
  | 'progress'
  | 'active_run'
  | 'stats'
  | 'bones'
  | 'mods'
  | 'raw_files';

/**
 * UI-agnostic React controller hook for the Noita Save Editor & Merger.
 * Any future UI redesign in `src/ui/` can consume this hook directly without modifying `src/core/`.
 */
export function useNoitaWorkspace() {
  const [mode, setMode] = useState<AppMode>('editor');
  const [tab, setTab] = useState<EditorTab>('overview');
  const [spoilerSafe, setSpoilerSafe] = useState<boolean>(true);

  const [save, setSave] = useState<NoitaSave | null>(null);
  const [dirty, setDirty] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [localSprites, setLocalSprites] = useState<LocalSpritePack | null>(null);

  useEffect(() => {
    return () => {
      localSprites?.revokeAll();
    };
  }, [localSprites]);

  const loadDataWakFile = useCallback(async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const pack = buildLocalSpritePack(bytes, file.name);
      setLocalSprites((prev) => {
        prev?.revokeAll();
        return pack;
      });
      setStatusMessage(`Loaded ${pack.count} local sprites from ${file.name} (offline icons active).`);
    } catch (err) {
      setError(`Failed to parse data.wak: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }, []);

  // Merger state
  const [saveA, setSaveA] = useState<NoitaSave | null>(null);
  const [saveB, setSaveB] = useState<NoitaSave | null>(null);
  const [mergeOptions, setMergeOptions] = useState<MergeOptions>(DEFAULT_MERGE_OPTIONS);

  // Save Uncorruptor / Recovery state
  const [recoverySource, setRecoverySource] = useState<RecoverySource | null>(null);
  const [recoveryScan, setRecoveryScan] = useState<RecoveryScan | null>(null);
  const [recoveryPlan, setRecoveryPlan] = useState<RecoveryPlan>({
    clear: false,
    dedup: false,
    relocate: false,
    spot: 0,
  });
  const [recoveryLogs, setRecoveryLogs] = useState<RecoveryLog[]>([]);

  const mergePreview: MergeResult | null = useMemo(() => {
    if (!saveA || !saveB) return null;
    return mergeNoitaSaves(saveA, saveB, mergeOptions);
  }, [saveA, saveB, mergeOptions]);

  const loadRecoveryFromMap = useCallback(
    (rawMap: Map<string, Uint8Array>, label: string, extraLogs: RecoveryLog[] = []) => {
      const { files, sharedConfig } = normalizeSaveFileMap(rawMap);
      const detectedLogs: RecoveryLog[] = [...extraLogs];
      for (const [k, v] of rawMap.entries()) {
        const base = k.replace(/\\/g, '/').split('/').pop()?.toLowerCase() ?? '';
        if (base === 'logger.txt' || base === 'ew_log.txt' || base.endsWith('.log')) {
          detectedLogs.push(parseRecoveryLogBytes(base, v));
        }
      }
      const scan = inspectRecoverySave(files);
      setRecoverySource({ label, files, sharedConfig });
      setRecoveryScan(scan);
      setRecoveryPlan(createRecommendedRecoveryPlan(scan));
      if (detectedLogs.length > 0) {
        setRecoveryLogs((prev) => {
          const map = new Map<string, RecoveryLog>();
          for (const l of prev) map.set(l.name, l);
          for (const l of detectedLogs) map.set(l.name, l);
          return Array.from(map.values());
        });
      }
      setStatusMessage(
        `Scanned ${label}: ${scan.terrain.chunks} terrain chunks, ${scan.terrain.spots.length} landing spots`,
      );
    },
    [],
  );

  const addRecoveryLogs = useCallback(async (fileList: FileList | File[]) => {
    setBusy(true);
    setError(null);
    try {
      const arr = Array.from(fileList);
      const parsed: RecoveryLog[] = [];
      for (const f of arr) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        parsed.push(parseRecoveryLogBytes(f.name, bytes));
      }
      setRecoveryLogs((prev) => {
        const map = new Map<string, RecoveryLog>();
        for (const l of prev) map.set(l.name, l);
        for (const l of parsed) map.set(l.name, l);
        return Array.from(map.values());
      });
      setStatusMessage(`Loaded ${parsed.length} log file${parsed.length === 1 ? '' : 's'}.`);
    } catch (err) {
      setError(`Failed to read log file: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }, []);

  const removeRecoveryLog = useCallback((name: string) => {
    setRecoveryLogs((prev) => prev.filter((l) => l.name !== name));
  }, []);

  const clearRecovery = useCallback(() => {
    setRecoverySource(null);
    setRecoveryScan(null);
    setRecoveryPlan({ clear: false, dedup: false, relocate: false, spot: 0 });
    setRecoveryLogs([]);
  }, []);

  const loadDemoForRecovery = useCallback(() => {
    setError(null);
    try {
      const demo = createDemoRecoveryBundle();
      const scan = inspectRecoverySave(demo.files);
      setRecoverySource({ label: demo.label, files: demo.files, sharedConfig: null });
      setRecoveryScan(scan);
      setRecoveryPlan(createRecommendedRecoveryPlan(scan));
      setRecoveryLogs(demo.logs);
      setMode('recovery');
      setStatusMessage('Loaded synthetic corrupted run demo for recovery testing.');
    } catch (err) {
      setError(`Failed to load recovery demo: ${(err as Error).message}`);
    }
  }, []);

  const openEditorSaveInRecovery = useCallback(async () => {
    if (!save) return;
    setBusy(true);
    setError(null);
    try {
      const files = await exportNoitaSaveToFiles(save);
      const scan = inspectRecoverySave(files);
      setRecoverySource({ label: save.label, files, sharedConfig: null });
      setRecoveryScan(scan);
      setRecoveryPlan(createRecommendedRecoveryPlan(scan));
      setMode('recovery');
      setStatusMessage(`Scanned open save "${save.label}" in Recover run.`);
    } catch (err) {
      setError(`Cannot scan in Recover run: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }, [save]);

  const exportRecoveryZip = useCallback(async () => {
    if (!recoverySource || !recoveryScan) return;
    setBusy(true);
    setError(null);
    try {
      const patched = applyRecoveryPlan(recoverySource.files, recoveryScan, recoveryPlan);
      const zipObj: Record<string, Uint8Array> = {};
      for (const [rel, bytes] of patched.entries()) {
        zipObj[`save00/${rel}`] = bytes;
      }
      const zipBytes = zipSync(zipObj, { level: 6 });
      const copy = new Uint8Array(new ArrayBuffer(zipBytes.byteLength));
      copy.set(zipBytes);
      const blob = new Blob([copy], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'noita-recovery-save00.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setStatusMessage(
        `Exported verified recovery copy noita-recovery-save00.zip (${(zipBytes.byteLength / 1024).toFixed(1)} KB)`,
      );
    } catch (err) {
      setError(`Recovery export failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }, [recoverySource, recoveryScan, recoveryPlan]);

  const exportRecoveryFolder = useCallback(async () => {
    if (!recoverySource || !recoveryScan) return;
    const showDir = (
      window as unknown as {
        showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
      }
    ).showDirectoryPicker;
    if (!showDir) {
      setError('Direct folder export requires a Chromium-based browser; use Export ZIP instead.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const patched = applyRecoveryPlan(recoverySource.files, recoveryScan, recoveryPlan);
      const rootDir = await showDir({ mode: 'readwrite' });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const wrapper = await rootDir.getDirectoryHandle(`noita-recovery-${stamp}`, { create: true });
      const outDir = await wrapper.getDirectoryHandle('save00', { create: true });
      for (const [rel, bytes] of patched.entries()) {
        const parts = rel.split('/');
        const fileName = parts.pop()!;
        let cur = outDir;
        for (const p of parts) {
          cur = await cur.getDirectoryHandle(p, { create: true });
        }
        const fh = await cur.getFileHandle(fileName, { create: true });
        const ws = await fh.createWritable();
        const copy = new Uint8Array(new ArrayBuffer(bytes.byteLength));
        copy.set(bytes);
        await ws.write(copy);
        await ws.close();
      }
      setStatusMessage(`Exported verified recovery copy into "${rootDir.name}/noita-recovery-${stamp}/save00/"`);
    } catch (err) {
      if ((err as { name?: string }).name !== 'AbortError') {
        setError(`Recovery folder export failed: ${(err as Error).message}`);
      }
    } finally {
      setBusy(false);
    }
  }, [recoverySource, recoveryScan, recoveryPlan]);

  const openRecoveredInEditor = useCallback(async () => {
    if (!recoverySource || !recoveryScan) return;
    setBusy(true);
    setError(null);
    try {
      const patched = applyRecoveryPlan(recoverySource.files, recoveryScan, recoveryPlan);
      const parsed = await parseNoitaSaveFromFiles(patched, `${recoverySource.label} (Recovered)`);
      setSave(parsed);
      setDirty(true);
      setMode('editor');
      setTab('overview');
      setStatusMessage('Opened recovered save in Editor.');
    } catch (err) {
      setError(`Failed to open recovered save: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }, [recoverySource, recoveryScan, recoveryPlan]);

  const mutateSave = useCallback((updater: (prev: NoitaSave) => NoitaSave) => {
    setSave((prev) => {
      if (!prev) return prev;
      return updater(prev);
    });
    setDirty(true);
  }, []);

  const loadFromFileList = useCallback(
    async (files: FileList | File[], target: LoadTarget = 'editor') => {
      setBusy(true);
      setError(null);
      try {
        const arr = Array.from(files);
        if (target === 'recovery') {
          const onlyLogs =
            arr.length > 0 &&
            arr.every((f) => {
              const low = f.name.toLowerCase();
              return low === 'logger.txt' || low === 'ew_log.txt' || low.endsWith('.log') || low.endsWith('.txt');
            });
          if (onlyLogs) {
            const parsedLogs: RecoveryLog[] = [];
            for (const f of arr) {
              parsedLogs.push(parseRecoveryLogBytes(f.name, new Uint8Array(await f.arrayBuffer())));
            }
            setRecoveryLogs((prev) => {
              const map = new Map<string, RecoveryLog>();
              for (const l of prev) map.set(l.name, l);
              for (const l of parsedLogs) map.set(l.name, l);
              return Array.from(map.values());
            });
            setStatusMessage(`Loaded ${parsedLogs.length} log file${parsedLogs.length === 1 ? '' : 's'}.`);
            return;
          }

          const rawMap = new Map<string, Uint8Array>();
          const extraLogs: RecoveryLog[] = [];
          let label = 'save00';
          if (arr.length === 1 && arr[0].name.toLowerCase().endsWith('.zip')) {
            label = arr[0].name;
            const unzipped = unzipSync(new Uint8Array(await arr[0].arrayBuffer()));
            for (const [k, v] of Object.entries(unzipped)) rawMap.set(k, v);
          } else {
            label =
              ((arr[0] as File & { webkitRelativePath?: string }).webkitRelativePath?.split('/')[0] ||
                arr[0]?.name ||
                'save00');
            for (const f of arr) {
              const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
              const low = f.name.toLowerCase();
              const bytes = new Uint8Array(await f.arrayBuffer());
              if (low === 'logger.txt' || low === 'ew_log.txt') {
                extraLogs.push(parseRecoveryLogBytes(f.name, bytes));
              } else {
                rawMap.set(rel, bytes);
              }
            }
          }
          loadRecoveryFromMap(rawMap, label, extraLogs);
          return;
        }

        const label =
          arr.length === 1
            ? arr[0].name
            : ((arr[0] as File & { webkitRelativePath?: string }).webkitRelativePath?.split(
                '/',
              )[0] || 'save00');
        const parsed = await parseNoitaSaveFromFileList(arr, label);
        if (target === 'editor') {
          setSave(parsed);
          setDirty(false);
          setTab('overview');
          setStatusMessage(`Loaded ${parsed.label} (${parsed.rawFiles.size} files)`);
        } else if (target === 'mergeA') {
          setSaveA(parsed);
          setStatusMessage(`Loaded PC A: ${parsed.label}`);
        } else {
          setSaveB(parsed);
          setStatusMessage(`Loaded PC B: ${parsed.label}`);
        }
      } catch (err) {
        setError(`Failed to load save: ${(err as Error).message}`);
      } finally {
        setBusy(false);
      }
    },
    [loadRecoveryFromMap],
  );

  const loadFromDirectoryPicker = useCallback(
    async (target: LoadTarget = 'editor') => {
      const showDir = (
        window as unknown as { showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle> }
      ).showDirectoryPicker;
      if (!showDir) {
        setError('Directory picker is not supported in this browser; use the Folder or ZIP upload button.');
        return;
      }
      setBusy(true);
      setError(null);
      try {
        const dirHandle = await showDir();
        const fileMap = new Map<string, Uint8Array>();
        const walk = async (handle: FileSystemDirectoryHandle, prefix: string) => {
          const iter = (
            handle as unknown as {
              entries: () => AsyncIterableIterator<[string, FileSystemHandle]>;
            }
          ).entries();
          for await (const [name, entry] of iter) {
            const rel = prefix ? `${prefix}/${name}` : name;
            if (entry.kind === 'file') {
              const file = await (entry as FileSystemFileHandle).getFile();
              fileMap.set(rel, new Uint8Array(await file.arrayBuffer()));
            } else if (entry.kind === 'directory') {
              await walk(entry as FileSystemDirectoryHandle, rel);
            }
          }
        };
        await walk(dirHandle, dirHandle.name);
        if (target === 'recovery') {
          loadRecoveryFromMap(fileMap, dirHandle.name);
          return;
        }
        const parsed = await parseNoitaSaveFromFiles(fileMap, dirHandle.name);
        if (target === 'editor') {
          setSave(parsed);
          setDirty(false);
          setTab('overview');
          setStatusMessage(`Loaded folder "${dirHandle.name}" (${parsed.rawFiles.size} files)`);
        } else if (target === 'mergeA') {
          setSaveA(parsed);
          setStatusMessage(`Loaded PC A folder: ${dirHandle.name}`);
        } else {
          setSaveB(parsed);
          setStatusMessage(`Loaded PC B folder: ${dirHandle.name}`);
        }
      } catch (err) {
        if ((err as { name?: string }).name !== 'AbortError') {
          setError(`Failed to read folder: ${(err as Error).message}`);
        }
      } finally {
        setBusy(false);
      }
    },
    [loadRecoveryFromMap],
  );

  const loadFromZipBytes = useCallback(
    async (bytes: Uint8Array, label: string, target: 'editor' | 'mergeA' | 'mergeB' = 'editor') => {
      setBusy(true);
      setError(null);
      try {
        const parsed = await parseNoitaSaveFromZip(bytes, label);
        if (target === 'editor') {
          setSave(parsed);
          setDirty(false);
        } else if (target === 'mergeA') {
          setSaveA(parsed);
        } else {
          setSaveB(parsed);
        }
      } catch (err) {
        setError(`Failed to load ZIP: ${(err as Error).message}`);
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  const loadDemo = useCallback(() => {
    const demo = createDemoSave('pc1');
    setSave(demo);
    setDirty(false);
    setMode('editor');
    setTab('overview');
    setError(null);
    setStatusMessage('Loaded synthetic demo save (no spoilers, no personal files).');
  }, []);

  const loadDemoPairForMerger = useCallback(() => {
    setSaveA(createDemoSave('pc1'));
    setSaveB(createDemoSave('pc2'));
    setMode('merger');
    setError(null);
    setStatusMessage('Loaded synthetic PC A + PC B demo saves for merger testing.');
  }, []);

  const downloadZip = useCallback(async (targetSave: NoitaSave, filename = 'save00-edited.zip') => {
    setBusy(true);
    setError(null);
    try {
      const zipBytes = await exportNoitaSaveToZip(targetSave, true);
      const copy = new Uint8Array(new ArrayBuffer(zipBytes.byteLength));
      copy.set(zipBytes);
      const blob = new Blob([copy], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setStatusMessage(`Exported ${filename} (${(zipBytes.byteLength / 1024).toFixed(1)} KB)`);
      if (targetSave === save) setDirty(false);
    } catch (err) {
      setError(`Export failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }, [save]);

  const exportToFolder = useCallback(async (targetSave: NoitaSave) => {
    const showDir = (
      window as unknown as {
        showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
      }
    ).showDirectoryPicker;
    if (!showDir) {
      setError('Direct folder export requires a Chromium-based browser; use Export ZIP instead.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const rootDir = await showDir({ mode: 'readwrite' });
      const outDir = await rootDir.getDirectoryHandle('save00', { create: true });
      const files = await exportNoitaSaveToFiles(targetSave);
      for (const [rel, bytes] of files.entries()) {
        const parts = rel.split('/');
        const fileName = parts.pop()!;
        let cur = outDir;
        for (const p of parts) {
          cur = await cur.getDirectoryHandle(p, { create: true });
        }
        const fh = await cur.getFileHandle(fileName, { create: true });
        const ws = await fh.createWritable();
        const copy = new Uint8Array(new ArrayBuffer(bytes.byteLength));
        copy.set(bytes);
        await ws.write(copy);
        await ws.close();
      }
      setStatusMessage(`Exported ${files.size} files into "${rootDir.name}/save00/"`);
      if (targetSave === save) setDirty(false);
    } catch (err) {
      if ((err as { name?: string }).name !== 'AbortError') {
        setError(`Folder export failed: ${(err as Error).message}`);
      }
    } finally {
      setBusy(false);
    }
  }, [save]);

  const openMergedInEditor = useCallback(() => {
    if (!mergePreview) return;
    setSave(mergePreview.merged);
    setDirty(true);
    setMode('editor');
    setTab('overview');
    setStatusMessage('Opened merged save in Editor — review or fine-tune before exporting.');
  }, [mergePreview]);

  return {
    mode,
    setMode,
    tab,
    setTab,
    spoilerSafe,
    setSpoilerSafe,
    save,
    setSave,
    mutateSave,
    dirty,
    busy,
    statusMessage,
    error,
    setError,
    saveA,
    setSaveA,
    saveB,
    setSaveB,
    mergeOptions,
    setMergeOptions,
    mergePreview,
    loadFromFileList,
    loadFromDirectoryPicker,
    loadFromZipBytes,
    loadDemo,
    loadDemoPairForMerger,
    localSprites,
    loadDataWakFile,
    downloadZip,
    exportToFolder,
    openMergedInEditor,
    recoverySource,
    recoveryScan,
    recoveryPlan,
    setRecoveryPlan,
    recoveryLogs,
    addRecoveryLogs,
    removeRecoveryLog,
    clearRecovery,
    loadDemoForRecovery,
    openEditorSaveInRecovery,
    exportRecoveryZip,
    exportRecoveryFolder,
    openRecoveredInEditor,
  };
}

export type NoitaWorkspaceController = ReturnType<typeof useNoitaWorkspace>;
