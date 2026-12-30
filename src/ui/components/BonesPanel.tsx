import { useMemo } from 'react';
import { createNewWand, type LocalSpritePack, type NoitaSave } from '../../core';
import { WandEditorCard } from './WandEditorCard';

interface BonesPanelProps {
  save: NoitaSave;
  spoilerSafe: boolean;
  localSprites: LocalSpritePack | null;
  onMutate: (updater: (prev: NoitaSave) => NoitaSave) => void;
}

export function BonesPanel({ save, spoilerSafe, localSprites, onMutate }: BonesPanelProps) {
  const discoveredFlags = useMemo(() => new Set(save.persistent.flags), [save.persistent.flags]);

  const addGhostWand = () => {
    const id = `item${10000 + Math.floor(Math.random() * 89999)}`;
    const wand = createNewWand(id, `${id}.xml`);
    onMutate((prev) => ({
      ...prev,
      persistent: {
        ...prev.persistent,
        bones: [...prev.persistent.bones, wand],
      },
    }));
  };

  return (
    <div>
      <div className="card">
        <div className="row-between">
          <div>
            <h2 style={{ marginBottom: 4 }}>
              Ghost Wands (`persistent/bones_new/` — {save.persistent.bones.length})
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: '0.86rem' }}>
              Wands archived from previous runs that can appear on ghosts in future runs.
            </p>
          </div>
          <div className="row">
            <button type="button" className="primary" onClick={addGhostWand}>
              + Add Ghost Wand
            </button>
            {save.persistent.bones.length > 0 && (
              <button
                type="button"
                className="danger"
                onClick={() =>
                  onMutate((prev) => ({
                    ...prev,
                    persistent: { ...prev.persistent, bones: [] },
                  }))
                }
              >
                Clear All Bones
              </button>
            )}
          </div>
        </div>
      </div>

      {save.persistent.bones.length === 0 ? (
        <div className="card">
          <p className="muted">No saved ghost wands in `persistent/bones_new/`.</p>
        </div>
      ) : (
        save.persistent.bones.map((wand, idx) => (
          <WandEditorCard
            key={`${wand.id}-${idx}`}
            wand={wand}
            spoilerSafe={spoilerSafe}
            discoveredFlags={discoveredFlags}
            localSprites={localSprites}
            onChange={(next) =>
              onMutate((prev) => ({
                ...prev,
                persistent: {
                  ...prev.persistent,
                  bones: prev.persistent.bones.map((b, i) => (i === idx ? next : b)),
                },
              }))
            }
            onDuplicate={() => {
              const id = `item${10000 + Math.floor(Math.random() * 89999)}`;
              onMutate((prev) => ({
                ...prev,
                persistent: {
                  ...prev.persistent,
                  bones: [
                    ...prev.persistent.bones,
                    {
                      ...wand,
                      id,
                      filename: `${id}.xml`,
                      spells: wand.spells.map((s) => ({ ...s })),
                    },
                  ],
                },
              }));
            }}
            onDelete={() =>
              onMutate((prev) => ({
                ...prev,
                persistent: {
                  ...prev.persistent,
                  bones: prev.persistent.bones.filter((_, i) => i !== idx),
                },
              }))
            }
          />
        ))
      )}
    </div>
  );
}
