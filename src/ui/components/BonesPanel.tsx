import { WandSparkles, Plus } from 'lucide-react';
import { createNewWand, type LocalSpritePack, type NoitaSave } from '../../core';
import { WandEditorCard } from './WandEditorCard';

interface BonesPanelProps {
  save: NoitaSave;
  localSprites: LocalSpritePack | null;
  onMutate: (updater: (prev: NoitaSave) => NoitaSave) => void;
}

export function BonesPanel({ save, localSprites, onMutate }: BonesPanelProps) {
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
      {!save.persistent.bones.length ? (
        <div className="empty">
          <WandSparkles />
          <h2>No ghost wands</h2>
          <p>Archived wands can appear on ghosts in future runs.</p>
          <button onClick={addGhostWand}>
            <Plus />
            Add ghost wand
          </button>
        </div>
      ) : (
        <>
          <div className="row-between bones-tools">
            <h3>{save.persistent.bones.length} archived</h3>
            <div className="row">
              <button onClick={addGhostWand}>
                <Plus />
                Add ghost wand
              </button>
              <button
                className="danger"
                onClick={() => {
                  if (window.confirm('Remove all archived ghost wands?'))
                    onMutate((prev) => ({
                      ...prev,
                      persistent: { ...prev.persistent, bones: [] },
                    }));
                }}
              >
                Clear all
              </button>
            </div>
          </div>
          {save.persistent.bones.map((wand, idx) => (
            <WandEditorCard
              key={`${wand.id}-${idx}`}
              wand={wand}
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
          ))}
        </>
      )}
    </div>
  );
}
