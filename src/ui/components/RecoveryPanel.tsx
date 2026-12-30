import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ChevronDown,
  Coins,
  Download,
  FileCode2,
  FilePenLine,
  FileText,
  Folder,
  FolderOutput,
  Heart,
  HeartPulse,
  Info,
  MapPin,
  RotateCcw,
  ShieldCheck,
  WandSparkles,
  X,
} from 'lucide-react';
import {
  countRecoveryPlanEdits,
  createRecommendedRecoveryPlan,
  getRecoveryLogFindings,
  getSpellDisplayName,
  TERRAIN_AIR,
  TERRAIN_BRICK,
  TERRAIN_HAZARD,
  TERRAIN_SOLID,
  TERRAIN_UNKNOWN,
  TERRAIN_WATER,
  type LandingSpot,
  type RecoveryScan,
  type RecoveryPlan,
} from '../../core';
import type { NoitaWorkspaceController } from '../../state/useNoitaWorkspace';
import { DropZone, Locations } from './DropZone';

type WorkspaceProps = { ws: NoitaWorkspaceController };
type ScanProps = WorkspaceProps & { scan: RecoveryScan };
const count = (n: number, label: string) => `${n.toLocaleString()} ${label}${n === 1 ? '' : 's'}`;
const coords = (x: number, y: number) => `${x.toFixed(2)}, ${y.toFixed(2)}`;

const PREVIEW_W = 160;
const PREVIEW_H = 72;

// Color palette matching noita-recovery's material preview
const MAT_RGB: Record<number, [number, number, number]> = {
  [TERRAIN_AIR]: [22, 23, 27],
  [TERRAIN_SOLID]: [78, 82, 92],
  [TERRAIN_BRICK]: [148, 126, 98],
  [TERRAIN_WATER]: [68, 134, 196],
  [TERRAIN_HAZARD]: [214, 92, 82],
  [TERRAIN_UNKNOWN]: [52, 52, 60],
};

function TerrainCanvas({ spot }: { spot: LandingSpot }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(PREVIEW_W, PREVIEW_H);
    const data = img.data;
    for (let i = 0; i < spot.preview.length; i++) {
      const rgb = MAT_RGB[spot.preview[i]] ?? MAT_RGB[TERRAIN_UNKNOWN];
      const o = i * 4;
      data[o] = rgb[0];
      data[o + 1] = rgb[1];
      data[o + 2] = rgb[2];
      data[o + 3] = 255;
    }
    // Mark proposed player landing footprint in bright green around (80, 36)
    const paint = (x: number, y: number, r: number, g: number, b: number) => {
      if (x < 0 || x >= PREVIEW_W || y < 0 || y >= PREVIEW_H) return;
      const o = (y * PREVIEW_W + x) * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = 255;
    };
    for (let dy = -6; dy <= 6; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (Math.abs(dx) === 3 || Math.abs(dy) === 6 || (dx === 0 && dy === 0)) {
          paint(80 + dx, 36 + dy, 127, 206, 162);
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [spot]);

  return (
    <div className="terrain-preview">
      <canvas
        ref={ref}
        width={PREVIEW_W}
        height={PREVIEW_H}
        aria-label={`Terrain preview around (${spot.x}, ${spot.y})`}
      />
      <div className="terrain-legend">
        <span>
          <i style={{ background: '#7fcea2' }} />
          Landing
        </span>
        <span>
          <i style={{ background: '#34343c' }} />
          Unknown
        </span>
        <span>
          <i style={{ background: '#4e525c' }} />
          Solid
        </span>
        <span>
          <i style={{ background: '#947e62' }} />
          Temple brick
        </span>
        <span>
          <i style={{ background: '#4486c4' }} />
          Water
        </span>
        <span>
          <i style={{ background: '#d65c52' }} />
          Hazard
        </span>
      </div>
    </div>
  );
}

function LogPicker({ ws }: WorkspaceProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        disabled={ws.busy}
        onClick={() => input.current?.click()}
        title="Add logger.txt or ew_log.txt"
      >
        <FileText />
        Add logs
      </button>
      <input
        hidden
        ref={input}
        type="file"
        multiple
        accept=".txt,.log"
        onChange={(e) => {
          if (e.target.files?.length) void ws.addRecoveryLogs(Array.from(e.target.files));
          e.target.value = '';
        }}
      />
    </>
  );
}

function LogFindings({ ws }: WorkspaceProps) {
  if (!ws.recoveryLogs.length) return null;
  return (
    <section className="run-logs" aria-label="Run logs" aria-live="polite">
      {ws.recoveryLogs.map((log) => {
        const findings = ws.recoveryScan
          ? getRecoveryLogFindings(log, ws.recoveryScan.terrain.seed)
          : [];
        return (
          <div className="run-log" key={log.name}>
            <div className="log-name">
              <FileText />
              <strong>{log.name}</strong>
              {log.seed !== null && <small>Seed {log.seed}</small>}
              <button
                className="icon"
                disabled={ws.busy}
                aria-label={`Remove ${log.name}`}
                title="Remove log"
                onClick={() => ws.removeRecoveryLog(log.name)}
              >
                <X />
              </button>
            </div>
            {findings.map((note) => (
              <p key={note}>{note}</p>
            ))}
          </div>
        );
      })}
    </section>
  );
}

function RecoveryHome({ ws }: WorkspaceProps) {
  return (
    <main className="welcome recovery-home">
      <DropZone ws={ws} source="recovery" />
      {ws.save?.activeRun.player && (
        <div className="recovery-input row-between">
          <div>
            <h2>Current editor save</h2>
            <p>{ws.save.label}</p>
          </div>
          <button disabled={ws.busy} onClick={() => void ws.openEditorSaveInRecovery()}>
            <HeartPulse />
            Scan open save
          </button>
        </div>
      )}
      <div className="recovery-input row-between">
        <div>
          <h2>
            Run logs <small>Optional</small>
          </h2>
          <p>
            Add <code>logger.txt</code> or <code>ew_log.txt</code> to check what happened before the
            crash.
          </p>
        </div>
        <LogPicker ws={ws} />
      </div>
      <LogFindings ws={ws} />
      <Locations />
    </main>
  );
}

function RunMetrics({ scan }: { scan: RecoveryScan }) {
  const { hp, position, gold, wands, spells } = scan;
  return (
    <section className="metrics run-metrics" aria-label="Run details">
      <div>
        <span>
          <Heart />
          Health
        </span>
        <strong>
          {hp ? (
            <>
              {Math.round(hp[0])} <small>/ {Math.round(hp[1])} HP</small>
            </>
          ) : (
            'Unknown'
          )}
        </strong>
      </div>
      <div>
        <span>
          <Coins />
          Gold
        </span>
        <strong>{/^\d+$/.test(gold) ? BigInt(gold).toLocaleString() : gold}</strong>
      </div>
      <div>
        <span>
          <WandSparkles />
          Inventory
        </span>
        <strong>
          {count(wands, 'wand')} <small>· {count(spells, 'spell')}</small>
        </strong>
      </div>
      <div>
        <span>
          <MapPin />
          Position
        </span>
        <strong>{coords(...position)}</strong>
      </div>
    </section>
  );
}

interface RepairOptionProps {
  title: string;
  enabled: boolean;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}
function RepairOption({ title, enabled, checked, onChange, children }: RepairOptionProps) {
  const description = useId();
  return (
    <label className="repair-option">
      <input
        type="checkbox"
        aria-label={title}
        aria-describedby={description}
        checked={checked}
        disabled={!enabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <strong>{title}</strong>
        <small id={description}>{children}</small>
      </span>
    </label>
  );
}

function LandingPreview({ ws, scan }: ScanProps) {
  const [preview, setPreview] = useState(false);
  const { terrain, position } = scan;
  const plan = ws.recoveryPlan;
  const spot = terrain.spots[plan.spot];
  if (!spot || !scan.movable) return null;
  const distance = (site: LandingSpot) =>
    Math.round(Math.hypot(site.x - position[0], site.y - position[1])).toLocaleString();
  return (
    <div className="landing">
      {!plan.relocate && (
        <button className="link" aria-expanded={preview} onClick={() => setPreview(!preview)}>
          {preview ? 'Hide preview' : 'Preview landing'}
          <ChevronDown />
        </button>
      )}
      {(plan.relocate || preview) && (
        <>
          {terrain.spots.length > 1 && (
            <select
              aria-label="Landing site"
              value={plan.spot}
              onChange={(e) => ws.setRecoveryPlan({ ...plan, spot: Number(e.target.value) })}
            >
              {terrain.spots.map((site, i) => (
                <option key={i} value={i}>
                  {i === 0 ? 'Nearest site' : `Site ${i + 1}`} · {site.x}, {site.y} ·{' '}
                  {distance(site)} px
                </option>
              ))}
            </select>
          )}
          <div className="landing-target">
            <MapPin />
            <strong>
              {spot.x}, {spot.y}
            </strong>
            <small>{distance(spot)} px away</small>
          </div>
          <TerrainCanvas spot={spot} />
        </>
      )}
    </div>
  );
}

function Plan({ ws, scan }: ScanProps) {
  const plan = ws.recoveryPlan;
  const recommended = createRecommendedRecoveryPlan(scan);
  const { terrain, duplicateRanges, staleRange, movable } = scan;
  const canMove = movable && terrain.spots.length > 0;
  const affected = Array.from(new Set(scan.duplicates.map(getSpellDisplayName)));
  const change = (key: Exclude<keyof RecoveryPlan, 'spot'>) => (next: boolean) =>
    ws.setRecoveryPlan({ ...plan, [key]: next });
  const isDefault =
    plan.clear === recommended.clear &&
    plan.dedup === recommended.dedup &&
    plan.relocate === recommended.relocate &&
    plan.spot === recommended.spot;
  return (
    <section className="repair-plan">
      <div className="row-between">
        <h2>Recovery plan</h2>
        <button
          className="link"
          disabled={isDefault}
          onClick={() => ws.setRecoveryPlan(recommended)}
        >
          <RotateCcw />
          Reset to recommended
        </button>
      </div>
      {scan.notes.map((note) => (
        <p className="run-note" key={note}>
          <Info />
          {note}
        </p>
      ))}
      <RepairOption
        title="Clear inactive death record"
        enabled={!!staleRange}
        checked={plan.clear}
        onChange={change('clear')}
      >
        {staleRange
          ? `Entangled Worlds kept a death record for a living player (${scan.snapshot.toLocaleString()} bytes).`
          : !movable
            ? 'The player’s revival state could not be verified.'
            : 'No inactive Entangled Worlds death record found.'}
      </RepairOption>
      <RepairOption
        title="Remove duplicate throw callbacks"
        enabled={duplicateRanges.length > 0}
        checked={plan.dedup}
        onChange={change('dedup')}
      >
        {!movable ? (
          'Callback edits are locked for this player.'
        ) : duplicateRanges.length ? (
          <>
            Found {count(duplicateRanges.length, 'duplicate')} on {affected.join(', ')}. Keep one
            copy of each callback.
          </>
        ) : (
          'No duplicate Entangled Worlds callbacks found.'
        )}
      </RepairOption>
      <RepairOption
        title="Move to a Holy Mountain"
        enabled={canMove}
        checked={plan.relocate}
        onChange={change('relocate')}
      >
        {!movable ? (
          'Only a living player in normal form can move.'
        ) : canMove ? (
          <>
            {count(terrain.spots.length, 'verified landing site')} on temple brick.{' '}
            {plan.relocate
              ? 'The copy will use the selected landing.'
              : 'Leave unchecked to keep your position.'}
          </>
        ) : (
          'No verified landing site found in this save.'
        )}
      </RepairOption>
      <LandingPreview ws={ws} scan={scan} />
      <div className="terrain-notes">
        <small>
          Terrain scan · {count(terrain.chunks, 'readable chunk')} ·{' '}
          {count(scan.temples, 'temple marker')}
        </small>
        {terrain.issues.length > 0 && (
          <details>
            <summary>{count(terrain.issues.length, 'terrain warning')}</summary>
            <ul>
              {terrain.issues.map((issue, i) => (
                <li key={i}>{issue}</li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}

function RecoveryCopy({ ws, scan }: ScanProps) {
  const plan = ws.recoveryPlan;
  const site = scan.terrain.spots[plan.spot];
  const [x, y] = scan.position;
  const edits = countRecoveryPlanEdits(plan);
  const total = ws.recoverySource?.files.size ?? 0;
  const changed = Number(plan.dedup || plan.relocate) + Number(plan.clear);
  const target =
    plan.relocate && site
      ? coords(x + (site.x - Math.floor(x)), y + (site.y - Math.floor(y)))
      : null;
  const openCopy = () => {
    if (
      !ws.save ||
      !ws.dirty ||
      window.confirm('Replace the open editor save and discard unexported edits?')
    )
      void ws.openRecoveredInEditor();
  };
  const disabled = ws.busy || !edits;
  return (
    <section className="card result recovery-copy" id="recovery-copy">
      <h2>
        <ShieldCheck />
        Recovery copy
      </h2>
      <div aria-live="polite" aria-atomic="true" className="file-changes">
        {edits ? (
          <>
            <p>
              {count(edits, 'edit')} across {count(changed, 'file')} · {total - changed} unchanged
            </p>
            {plan.clear && (
              <div>
                <FileCode2 />
                <div>
                  <code>world_state.xml</code>
                  <small>Remove the inactive death record</small>
                </div>
              </div>
            )}
            {(plan.dedup || target) && (
              <div>
                <FileCode2 />
                <div>
                  <code>player.xml</code>
                  {plan.dedup && (
                    <small>Remove {count(scan.duplicateRanges.length, 'duplicate callback')}</small>
                  )}
                  {target && <small>Move to {target}</small>}
                </div>
              </div>
            )}
          </>
        ) : (
          <p>
            {!scan.movable
              ? 'Recovery is locked for this player.'
              : scan.staleRange || scan.duplicateRanges.length
                ? 'Select a repair to create a copy.'
                : scan.terrain.spots.length
                  ? 'No cleanup needed. You can still move the player.'
                  : 'No available repairs for this save.'}
          </p>
        )}
      </div>
      <div className="export row">
        <button className="primary" disabled={disabled} onClick={() => void ws.exportRecoveryZip()}>
          <Download />
          Export recovery ZIP
        </button>
        {'showDirectoryPicker' in window && (
          <button
            className="icon folder-export"
            title="Export recovery folder"
            aria-label="Export recovery folder"
            disabled={disabled}
            onClick={() => void ws.exportRecoveryFolder()}
          >
            <FolderOutput />
          </button>
        )}
      </div>
      <button className="quiet" disabled={disabled} onClick={openCopy}>
        <FilePenLine />
        Open copy in editor
      </button>
      <details className="test-copy">
        <summary>
          How to test the copy <ChevronDown />
        </summary>
        <ol>
          <li>
            Close Noita and the Entangled Worlds proxy. Back up your current <code>save00</code>{' '}
            folder.
          </li>
          <li>
            Replace it with the exported <code>save00</code> folder. Keep the two folders separate.
          </li>
          <li>Pause Steam Cloud if it overwrites local changes.</li>
          <li>
            Start Noita and choose <strong>Continue</strong>. Loading an autosave will bypass these
            edits.
          </li>
        </ol>
      </details>
    </section>
  );
}

export function RecoveryPanel({ ws }: WorkspaceProps) {
  const { recoverySource: source, recoveryScan: scan } = ws;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [source]);
  if (!source || !scan) return <RecoveryHome ws={ws} />;
  return (
    <main className="recovery">
      <div className="run-header row-between">
        <div>
          <h1>Recover run</h1>
          <p role="status">
            <span className="run-source">
              <Folder />
              <span title={source.label}>{source.label}</span>
            </span>
            {scan.ew && <span>Entangled Worlds</span>}
            {scan.terrain.seed !== null && <span>Seed {scan.terrain.seed}</span>}
          </p>
        </div>
        <div className="row">
          <LogPicker ws={ws} />
          <button
            className="quiet"
            disabled={ws.busy}
            onClick={() => {
              ws.clearRecovery();
              ws.setError(null);
            }}
          >
            <X />
            Close save
          </button>
        </div>
      </div>
      <RunMetrics scan={scan} />
      <a className="jump-result" href="#recovery-copy">
        Jump to recovery copy <ArrowDown />
      </a>
      <div className="merge-editor" inert={ws.busy}>
        <div>
          <Plan ws={ws} scan={scan} />
          {ws.recoveryLogs.length > 0 && (
            <div className="run-findings">
              <h2>Log findings</h2>
              <LogFindings ws={ws} />
            </div>
          )}
        </div>
        <RecoveryCopy ws={ws} scan={scan} />
      </div>
    </main>
  );
}
