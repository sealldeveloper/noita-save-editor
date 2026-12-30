# Noita Save Editor & 2-PC Save Merger

> this is written entirely by AI, i just dislike noitas save management esp with entangled worlds and how it handles progress can be veyr buggy, this is a fix for that to allow me to repair my save, as well as what might include corrupt game save fixes and save progress merging in the future.

A comprehensive, 100% client-side web application for editing **Noita** (`save00`) saves and merging progress across two computers (e.g., Desktop + Laptop / Steam Deck) without relying on Steam Cloud.

**Live site:** `https://sealldeveloper.github.io/noita-save-editor/`

All parsing, encryption/decryption, compression, editing, merging, and ZIP/folder export run entirely locally in your browser — your save files are never uploaded anywhere.

## Features

### Comprehensive Save Editor
- **Native `.salakieli` AES-128-CTR support**: Decrypts and re-encrypts `stats/_stats.salakieli`, `stats/_streaks.salakieli`, `session_numbers.salakieli`, `magic_numbers.salakieli`, `player.salakieli`, and `world_state.salakieli` directly in the browser using Web Crypto API.
- **Native `mod_settings.bin` FastLZ + binary support**: Decompresses, parses, edits, merges, and re-compresses Noita's binary mod settings file (`bool`, `number`, `string`).
- **Complete official game catalog & sprites**: Built-in catalog with **483** spell entries (**482** unique IDs), **152** perk entries (**150** unique IDs), **412** enemies (including all **185** Progress-screen enemies), **466** materials, **136+** persistent unlock/milestone/secret flags, and **34+** orb slots (Main + Parallel Worlds + custom NG+ IDs), with automatic Noita Wiki icon loading and optional client-side `data.wak` local sprite extraction.
- **Active Run Editor**: Edit HP / Max HP (auto-converted from Noita's `1/25` internal scale), gold / infinite gold, coordinates + teleport presets, damage multipliers, equipped wands (stats, shuffle, always-casts, spells, charges), inventory spells, flasks/pouches, fungal shifts, run flags, Lua globals, session/NG+ numbers, and optional terrain (`world/`) clearing.
- **Stats, Bones & Sessions**: Edit global/highest/prev-best/session lifetime stats, streaks, per-enemy kill/death tables, daily run lock, run history (`stats/sessions/`), and ghost wands (`persistent/bones_new/`).
- **Lossless passthrough**: Untouched binary files, terrain chunks (`world/*`), and unknown files are preserved byte-for-byte on export.

### Two-PC Save Merger
- Load **Save A (PC 1)** and **Save B (PC 2)** from folders or `.zip` archives.
- Independently configure merge strategies per section:
  - **Persistent flags & orbs**: Union (keep everything unlocked on either PC), A only, or B only.
  - **Ghost wands (`bones_new`)**: Union with structural deduplication (plus configurable wand cap), Union All, A only, or B only.
  - **Progress counters, Global stats & Per-enemy stats**: **Sum** (separate sessions) or **Max** (avoid double-counting when both PCs branched from a shared backup), or A/B only.
  - **Personal bests (`highest` / `prev_best`)**: Max per field.
  - **Run history (`stats/sessions/`)**: Union deduplicated by session timestamp.
  - **Active run & terrain (`player` + `world_state` + `world/`)**: Choose PC A's run, PC B's run, or Fresh Run (keeping all merged persistent progress without corrupting world chunks).
  - **Mods (`mod_config.xml` & `mod_settings.bin`)**: Union preferring A or B, or A/B only.
- Export the merged result directly as `save00-merged.zip`, write directly to a folder, or open it in the Editor for fine-tuning.

### Run Recovery / Save Uncorruptor
- **Surgical Continue-save repair** (ported from `noita-recovery`): inspects `player.xml`, `world_state.xml`, and v24 `world/` terrain chunks directly in the browser without modifying your original files.
- **Targeted Entangled Worlds cleanup**: safely removes confirmed inactive serialized `ew_local_player_dead` death snapshots (only for living, normal players with no active revival flags) and deduplicates byte-identical adjacent EW `script_throw_item` callbacks on spells.
- **Verified Holy Mountain relocation**: parses Noita v24 `.stream_info`, `area_*.bin`, `entities_*.bin`, and `.png_petri` chunks to locate verified open-air landings over two-pixel-thick temple brick shelves near `TEMPLE_ACTIVE_*` markers, renders a live 160×72 terrain preview, and shifts player + nearby attachment transforms while preserving fractional coordinates.
- **Crash & EW log diagnostics**: optionally drop `logger.txt` / `ew_log.txt` (last 8 MiB scanned) to check world seed alignment and known crash/sync markers.
- **Byte-exact passthrough**: edits only `player.xml` and/or `world_state.xml` using surgical text-range patches; all terrain, stats, persistent, mod, and binary files stay untouched.

---

## Artwork

The editor bundles unmodified Noita artwork by Nolla Games. The header and favicon use the [Steam game icon](https://shared.fastly.steamstatic.com/community_assets/images/apps/881100/fec1e7340fa24130e3199829c9a6ef92b38c3daf.ico), and the opening screen uses the [treasure chest sprite from the Noita Wiki](https://noita.wiki.gg/wiki/File:Object_Treasure_Chest.png). Controls and missing sprite placeholders use [Lucide icons](https://lucide.dev/).

## Architecture & UI Redesign Handoff Guide

This repository cleanly separates the **save engine** from the **UI layer** so a UI-focused agent or developer can completely redesign the interface without touching any binary/XML/merge logic:

```text
src/
  core/                    <-- Pure, UI-agnostic TypeScript save & merge engine (DO NOT rewrite for UI changes)
    types.ts               <-- All data models (NoitaSave, WandData, MergeOptions, etc.)
    salakieli.ts           <-- Web Crypto AES-128-CTR decrypt/encrypt
    fastlz.ts              <-- FastLZ level 1/2 decompressor & level 1 compressor
    modSettings.ts         <-- mod_settings.bin binary parser & serializer
    xml.ts                 <-- Dependency-free XML parser & serializer
    catalog.ts             <-- Typed game catalog
    assets.ts              <-- Noita Wiki icon resolver + optional local browser data.wak sprite extractor
    parsers/
      persistent.ts        <-- Wands, spells, bones_new XML
      stats.ts             <-- _stats.salakieli, _streaks.salakieli, stats_*.xml, sessions
      activeRun.ts         <-- player.xml, world_state.xml, session_numbers.salakieli, flasks, fungal shifts
      mods.ts              <-- mod_config.xml
    saveArchive.ts         <-- Folder/ZIP import & export + synthetic demo save factory
    merger.ts              <-- Two-PC save merger engine
    recovery/              <-- Save Uncorruptor / Run Recovery engine (v24 terrain, EW cleanup, logs)
    index.ts               <-- Single barrel export for all core APIs
  data/
    catalog.json           <-- Official Noita spells/perks/enemies/materials/flags/orbs catalog
  state/
    useNoitaWorkspace.ts   <-- React state & action hook bridging src/core/ and src/ui/
  ui/                      <-- ALL UI PRESENTATION LIVES HERE (safe to redesign freely!)
    App.tsx                <-- Main shell & layout
    styles.css             <-- Theme & styles
    catalogItems.ts        <-- Unique selectable spell and perk IDs
    components/
      CatalogPicker.tsx
      ExportActions.tsx
      DropZone.tsx
      AssetIcon.tsx
      OverviewPanel.tsx
      ProgressPanel.tsx
      ActiveRunPanel.tsx
      StatsPanel.tsx
      BonesPanel.tsx
      ModsPanel.tsx
      RawFilesPanel.tsx
      MergerPanel.tsx
      RecoveryPanel.tsx
      WandEditorCard.tsx
```

To redesign the UI, you only need to modify files under **`src/ui/`** (and optionally add styling libraries) while consuming **`useNoitaWorkspace()`** from `src/state/useNoitaWorkspace.ts` and exported types/helpers from `src/core`.

## Development

```bash
npm install
npm run dev        # Start Vite dev server
npm run typecheck  # Strict TypeScript check
npm test           # Run Vitest suite
npm run build      # Production build (dist/)
```

## Save Locations

- **Windows**: `%USERPROFILE%\AppData\LocalLow\Nolla_Games_Noita\save00`
- **Linux (Steam Proton)**: `<SteamLibrary>/steamapps/compatdata/881100/pfx/drive_c/users/steamuser/AppData/LocalLow/Nolla_Games_Noita/save00`
