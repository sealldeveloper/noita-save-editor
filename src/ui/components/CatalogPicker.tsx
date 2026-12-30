import { useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { CATALOG, type LocalSpritePack } from '../../core';
import { spells, typeName } from '../catalogItems';
import { AssetIcon } from './AssetIcon';

interface PickerProps {
  label: string;
  value: string;
  onChange: (id: string) => void;
  kind: 'material' | 'spell';
  localSprites?: LocalSpritePack | null;
}

export function CatalogPicker({ label, value, onChange, kind, localSprites = null }: PickerProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const options = kind === 'spell' ? spells : CATALOG.materials;
  const selection = options.find((item) => item.id === value);
  const q = query.trim().toLowerCase();
  const matches = open
    ? options.filter(
        (item) => item.name.toLowerCase().includes(q) || item.id.toLowerCase().includes(q),
      )
    : [];
  if (q)
    matches.sort((a, b) => Number(b.id.toLowerCase() === q) - Number(a.id.toLowerCase() === q));
  function pick(id: string) {
    onChange(id);
    dialog.current?.close();
  }
  return (
    <>
      <button
        className="picker"
        aria-haspopup="dialog"
        aria-label={`${label}, ${selection?.name ?? value}`}
        onClick={() => {
          setQuery('');
          setOpen(true);
          dialog.current?.showModal();
          search.current?.focus();
        }}
      >
        {selection && 'sprite' in selection && (
          <AssetIcon
            kind="spell"
            spritePath={selection.sprite}
            fallbackId={value}
            alt={selection.name}
            size={19}
            localSprites={localSprites}
          />
        )}
        <span>{selection?.name ?? value}</span>
        <ChevronDown />
      </button>
      <dialog
        ref={dialog}
        aria-label={label}
        className="picker-dialog"
        onClose={() => setOpen(false)}
      >
        <div className="row-between">
          <h2>{label}</h2>
          <button className="icon" aria-label="Close" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        <label className="search">
          <Search />
          <input
            ref={search}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${kind}s by name or ID`}
            aria-label={`Search ${kind}s`}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && matches[0]) {
                e.preventDefault();
                pick(matches[0].id);
              }
            }}
          />
        </label>
        {open && (
          <div className="choices" key={q}>
            {!matches.length && <p>No matching {kind}s.</p>}
            {matches.map((item) => (
              <button key={item.id} aria-pressed={value === item.id} onClick={() => pick(item.id)}>
                {'sprite' in item && (
                  <AssetIcon
                    kind="spell"
                    spritePath={item.sprite}
                    fallbackId={item.id}
                    alt={item.name}
                    localSprites={localSprites}
                  />
                )}
                <span>
                  {item.name}
                  <code>{item.id}</code>
                </span>
                {'mana' in item && (
                  <small>
                    {typeName(item.type)} · {item.mana} mana
                  </small>
                )}
              </button>
            ))}
          </div>
        )}
      </dialog>
    </>
  );
}
