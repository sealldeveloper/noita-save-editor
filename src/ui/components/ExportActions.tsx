import { Download, FolderOutput } from 'lucide-react';
import type { NoitaWorkspaceController } from '../../state/useNoitaWorkspace';
import type { NoitaSave } from '../../core';

export function ExportActions({
  ws,
  save,
  merged = false,
}: {
  ws: NoitaWorkspaceController;
  save: NoitaSave;
  merged?: boolean;
}) {
  return (
    <div className="export row">
      <button
        className="primary"
        disabled={ws.busy}
        onClick={() => ws.downloadZip(save, merged ? 'save00-merged.zip' : 'save00-edited.zip')}
      >
        <Download />
        Export ZIP
      </button>
      {'showDirectoryPicker' in window && (
        <button
          className="icon folder-export"
          title="Export to folder"
          aria-label="Export to folder"
          disabled={ws.busy}
          onClick={() => {
            if (
              window.confirm(
                'Choose a destination for the save00 folder. Existing files there can be overwritten. Close Noita and make a backup first.',
              )
            )
              void ws.exportToFolder(save);
          }}
        >
          <FolderOutput />
        </button>
      )}
    </div>
  );
}
