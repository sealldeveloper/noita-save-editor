import { useEffect, useRef } from 'react';
import {
  ArrowRight,
  Download,
  FilePenLine,
  FileText,
  FolderOutput,
  HeartPulse,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  countRecoveryPlanEdits,
  createRecommendedRecoveryPlan,
  getRecoveryLogFindings,
  TERRAIN_AIR,
  TERRAIN_BRICK,
  TERRAIN_HAZARD,
  TERRAIN_SOLID,
  TERRAIN_WATER,
  type LandingSpot,
} from '../../core';
import type { NoitaWorkspaceController } from '../../state/useNoitaWorkspace';
import { DropZone, Locations } from './DropZone';

const PREVIEW_W = 160;
const PREVIEW_H = 72;

// Color palette matching noita-recovery's material preview
const MAT_RGB: Record<number, [number, number, number]> = {
  [TERRAIN_AIR]: [22, 23, 27],
  [TERRAIN_SOLID]: [78, 82, 92],
  [TERRAIN_BRICK]: [148, 126, 98],
  [TERRAIN_WATER]: [68, 134, 196],
  [TERRAIN_HAZARD]: [214, 92, 82],
  5: [36, 36, 42], // UNKNOWN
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
      const rgb = MAT_RGB[spot.preview[i]] ?? MAT_RGB[5];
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
          Landing ({spot.x}, {spot.y})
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

export function RecoveryPanel({ ws }: { ws: NoitaWorkspaceController }) {
  const logInputRef = useRef<HTMLInputElement>(null);
  const { recoverySource: source, recoveryScan: scan, recoveryPlan: plan } = ws;
  const editCount = countRecoveryPlanEdits(plan);

  if (!source || !scan) {
    return (
      <main className="merger recovery">
        <div className="row-between">
          <h1>Recover run</h1>
          <div className="row">
            {ws.save && ws.save.activeRun.player && (
              <button
                className="quiet"
                disabled={ws.busy}
                onClick={() => void ws.openEditorSaveInRecovery()}
              >
                <HeartPulse />
                Scan open editor save
              </button>
            )}
            <button className="link" disabled={ws.busy} onClick={ws.loadDemoForRecovery}>
              Try a demo corrupted run
              <ArrowRight />
            </button>
          </div>
        </div>
        <p>
          Diagnose and surgically repair Continue saves (`player.xml`, `world_state.xml`) with
          Entangled Worlds cleanup and verified v24 Holy Mountain relocation. Never alters your
          original files.
        </p>

        <DropZone ws={ws} source="recovery" />
        <Locations />
      </main>
    );
  }

  const selectedSpot = scan.terrain.spots[plan.spot] ?? scan.terrain.spots[0] ?? null;
  const distTo = (spot: LandingSpot) =>
    Math.round(Math.hypot(spot.x - scan.position[0], spot.y - scan.position[1]));

  const targetCoords =
    plan.relocate && selectedSpot
      ? [
          selectedSpot.x + (scan.position[0] - Math.floor(scan.position[0])),
          selectedSpot.y + (scan.position[1] - Math.floor(scan.position[1])),
        ]
      : scan.position;

  return (
    <main className="merger recovery ready">
      <div className="row-between">
        <div>
          <h1>Recover run</h1>
          <p>
            Surgical Continue-save recovery for <code>{source.label}</code> — only{' '}
            <code>player.xml</code> and <code>world_state.xml</code> are patched; all other files
            stay byte-identical.
          </p>
        </div>
        <div className="row">
          <button
            className="quiet"
            disabled={ws.busy}
            onClick={() => logInputRef.current?.click()}
          >
            <FileText />
            Add logger.txt / ew_log.txt
          </button>
          <button
            className="icon"
            title="Close recovery save"
            aria-label="Close recovery save"
            disabled={ws.busy}
            onClick={ws.clearRecovery}
          >
            <X />
          </button>
          <input
            ref={logInputRef}
            type="file"
            multiple
            accept=".txt,.log"
            hidden
            onChange={(e) => {
              if (e.target.files?.length) void ws.addRecoveryLogs(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      <section className="card recovery-summary">
        <div className="grid-4">
          <div className="stat-tile">
            <small>Player position</small>
            <strong className="mono">
              ({scan.position[0].toFixed(1)}, {scan.position[1].toFixed(1)})
            </strong>
          </div>
          <div className="stat-tile">
            <small>Health &amp; gold</small>
            <strong>
              {scan.hp ? `${Math.round(scan.hp[0])} / ${Math.round(scan.hp[1])} HP` : 'Unknown'} ·{' '}
              {scan.gold}g
            </strong>
          </div>
          <div className="stat-tile">
            <small>Inventory &amp; mod context</small>
            <strong>
              {scan.wands} wands · {scan.spells} spells{scan.ew ? ' · EW' : ''}
            </strong>
          </div>
          <div className="stat-tile">
            <small>Verified v24 terrain</small>
            <strong>
              {scan.terrain.chunks} chunks · {scan.terrain.spots.length}/{scan.temples} landings
            </strong>
          </div>
        </div>
      </section>

      {ws.recoveryLogs.length > 0 && (
        <section className="card">
          <h2>
            <FileText />
            Log analysis
          </h2>
          <div className="recovery-logs">
            {ws.recoveryLogs.map((log) => {
              const findings = getRecoveryLogFindings(log, scan.terrain.seed);
              return (
                <div key={log.name} className="recovery-log-item">
                  <div className="row-between">
                    <strong>
                      <code>{log.name}</code>
                      {log.seed !== null && <small> · Seed {log.seed}</small>}
                    </strong>
                    <button
                      className="icon"
                      aria-label={`Remove ${log.name}`}
                      onClick={() => ws.removeRecoveryLog(log.name)}
                    >
                      <X />
                    </button>
                  </div>
                  <ul>
                    {findings.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="merge-editor" inert={ws.busy}>
        <section className="rules">
          <div className="row-between">
            <h2>Recovery plan</h2>
            <button
              className="link"
              onClick={() => ws.setRecoveryPlan(createRecommendedRecoveryPlan(scan))}
            >
              Reset recommended
            </button>
          </div>

          <label className="recovery-check">
            <input
              type="checkbox"
              checked={plan.clear}
              disabled={!scan.staleRange}
              onChange={(e) => ws.setRecoveryPlan({ ...plan, clear: e.target.checked })}
            />
            <div>
              <strong>Remove inactive EW death record</strong>
              <small>
                {scan.staleRange
                  ? `Confirmed inactive ew_local_player_dead snapshot (${scan.snapshot.toLocaleString()} bytes) for a living normal player.`
                  : 'No confirmed inactive EW revival snapshot found.'}
              </small>
            </div>
          </label>

          <label className="recovery-check">
            <input
              type="checkbox"
              checked={plan.dedup}
              disabled={scan.duplicateRanges.length === 0}
              onChange={(e) => ws.setRecoveryPlan({ ...plan, dedup: e.target.checked })}
            />
            <div>
              <strong>Remove duplicate EW throw callbacks</strong>
              <small>
                {scan.duplicateRanges.length > 0
                  ? `${scan.duplicateRanges.length} byte-identical adjacent callback${scan.duplicateRanges.length === 1 ? '' : 's'} on: ${scan.duplicates.join(', ')}.`
                  : 'No duplicate adjacent EW throw callbacks detected.'}
              </small>
            </div>
          </label>

          <label className="recovery-check">
            <input
              type="checkbox"
              checked={plan.relocate}
              disabled={!scan.movable || scan.terrain.spots.length === 0}
              onChange={(e) => ws.setRecoveryPlan({ ...plan, relocate: e.target.checked })}
            />
            <div>
              <strong>Move player to a verified Holy Mountain</strong>
              <small>
                {!scan.movable
                  ? 'Locked: player is dead, polymorphed, or has an active EW revival flag.'
                  : scan.terrain.spots.length > 0
                    ? `${scan.terrain.spots.length} verified open-air landing${scan.terrain.spots.length === 1 ? '' : 's'} over a two-pixel temple brick shelf.`
                    : 'No verified Holy Mountain landing found in indexed v24 terrain chunks.'}
              </small>
            </div>
          </label>

          {scan.terrain.spots.length > 0 && (
            <div className="recovery-relocate-box">
              <label className="rule">
                <span>
                  <MapPin style={{ width: 14, height: 14, verticalAlign: '-2px', marginRight: 4 }} />
                  Landing site
                </span>
                <select
                  disabled={!plan.relocate}
                  value={plan.spot}
                  onChange={(e) => ws.setRecoveryPlan({ ...plan, spot: Number(e.target.value) })}
                >
                  {scan.terrain.spots.map((spot, idx) => (
                    <option key={`${spot.x}_${spot.y}`} value={idx}>
                      {idx === 0 ? 'Nearest — ' : `Site ${idx + 1} — `}({spot.x}, {spot.y}) ·{' '}
                      {distTo(spot).toLocaleString()} px away
                    </option>
                  ))}
                </select>
              </label>

              {selectedSpot && <TerrainCanvas spot={selectedSpot} />}
            </div>
          )}

          {scan.notes.map((note) => (
            <p key={note} className="caution">
              {note}
            </p>
          ))}

          {scan.terrain.issues.length > 0 && (
            <div className="card" style={{ marginTop: 12 }}>
              <h3>Terrain scan notes ({scan.terrain.issues.length})</h3>
              <ul className="recovery-issues">
                {scan.terrain.issues.map((iss, i) => (
                  <li key={i} className="mono">
                    {iss}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="card result" id="recovery-result">
          <h2>
            <ShieldCheck />
            Recovery export
          </h2>
          <dl className="facts">
            <div>
              <dt>Selected edits</dt>
              <dd>{editCount}</dd>
            </div>
            <div>
              <dt>World seed</dt>
              <dd className="mono">{scan.terrain.seed ?? 'Unknown'}</dd>
            </div>
            <div>
              <dt>Target position</dt>
              <dd className="mono">
                ({targetCoords[0].toFixed(2)}, {targetCoords[1].toFixed(2)})
              </dd>
            </div>
            <div>
              <dt>Source files preserved</dt>
              <dd>{source.files.size.toLocaleString()}</dd>
            </div>
          </dl>

          <div className="export row">
            <button
              className="primary"
              disabled={ws.busy || editCount === 0}
              onClick={() => void ws.exportRecoveryZip()}
            >
              <Download />
              Export recovery ZIP
            </button>
            {'showDirectoryPicker' in window && (
              <button
                className="icon folder-export"
                title="Export recovery folder"
                aria-label="Export recovery folder"
                disabled={ws.busy || editCount === 0}
                onClick={() => void ws.exportRecoveryFolder()}
              >
                <FolderOutput />
              </button>
            )}
          </div>

          <button
            className="quiet"
            disabled={ws.busy || editCount === 0}
            onClick={() => void ws.openRecoveredInEditor()}
          >
            <FilePenLine />
            Open recovered save in editor
          </button>

          <div className="recovery-steps">
            <h3>Before testing</h3>
            <ol>
              <li>Close Noita (and EW proxy if used) and move your live `save00` somewhere safe.</li>
              <li>Extract the exported `save00` folder in its place (do not merge or double-nest).</li>
              <li>Pause Steam Cloud if it overwrites local changes.</li>
              <li>Choose <strong>Continue</strong> — not New Game or Restore from autosave.</li>
            </ol>
          </div>
        </section>
      </div>
    </main>
  );
}
