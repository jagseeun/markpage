"use client";

import styled from "@emotion/styled";
import { Minus, Plus, X } from "lucide-react";

import {
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
  clampFontSize,
  type LanguageMode,
  type PagerPosition,
  type ProgressMode,
  type ReaderSettings,
  type ThemeMode,
  type ViewMode
} from "@/lib/client/settings";
import { getCopy } from "@/lib/client/i18n";

type SettingsDrawerProps = {
  open: boolean;
  settings: ReaderSettings;
  onChange: (settings: ReaderSettings) => void;
  onClose: () => void;
};

export function SettingsDrawer({ open, settings, onChange, onClose }: SettingsDrawerProps) {
  const text = getCopy(settings.language);

  return (
    <>
      <Backdrop open={open} onClick={onClose} />
      <Drawer open={open} aria-hidden={!open}>
        <DrawerHeader>
          <strong>{text.settings}</strong>
          <button type="button" onClick={onClose} aria-label={text.closeSettings}>
            <X size={18} />
          </button>
        </DrawerHeader>

        <Fieldset>
          <legend>{text.pageMode}</legend>
          <SegmentedControl
            options={[
              ["paged", text.paged],
              ["scroll", text.scroll]
            ]}
            value={settings.viewMode}
            onChange={(value) => onChange({ ...settings, viewMode: value as ViewMode })}
          />
        </Fieldset>

        <Fieldset>
          <legend>{text.fontSize}</legend>
          <FontSizeControl>
            <button
              type="button"
              onClick={() => onChange({ ...settings, fontSize: clampFontSize(settings.fontSize - 1) })}
              aria-label={text.decreaseFontSize}
            >
              <Minus size={16} />
            </button>
            <input
              type="range"
              min={MIN_FONT_SIZE}
              max={MAX_FONT_SIZE}
              step={1}
              value={settings.fontSize}
              onChange={(event) => onChange({ ...settings, fontSize: clampFontSize(Number(event.target.value)) })}
              aria-label={text.fontSizeInput}
            />
            <input
              type="number"
              min={MIN_FONT_SIZE}
              max={MAX_FONT_SIZE}
              value={settings.fontSize}
              onChange={(event) => onChange({ ...settings, fontSize: clampFontSize(Number(event.target.value)) })}
              aria-label={text.fontSizePixels}
            />
            <button
              type="button"
              onClick={() => onChange({ ...settings, fontSize: clampFontSize(settings.fontSize + 1) })}
              aria-label={text.increaseFontSize}
            >
              <Plus size={16} />
            </button>
          </FontSizeControl>
        </Fieldset>

        <Fieldset>
          <legend>{text.theme}</legend>
          <SegmentedControl
            options={[
              ["light", text.light],
              ["dark", text.dark],
              ["sepia", text.sepia]
            ]}
            value={settings.theme}
            onChange={(value) => onChange({ ...settings, theme: value as ThemeMode })}
          />
        </Fieldset>

        <Fieldset>
          <legend>{text.progress}</legend>
          <SegmentedControl
            options={[
              ["percent", text.percent],
              ["page", text.page],
              ["both", text.both]
            ]}
            value={settings.progressMode}
            onChange={(value) => onChange({ ...settings, progressMode: value as ProgressMode })}
          />
        </Fieldset>

        <Fieldset>
          <legend>{text.pagerPosition}</legend>
          <SegmentedControl
            options={[
              ["center", text.pagerCenter],
              ["corner", text.pagerCorner],
              ["sides", text.pagerSides]
            ]}
            value={settings.pagerPosition}
            onChange={(value) => onChange({ ...settings, pagerPosition: value as PagerPosition })}
          />
        </Fieldset>

        <Fieldset>
          <legend>{text.language}</legend>
          <SegmentedControl
            options={[
              ["ko", text.korean],
              ["en", text.english]
            ]}
            value={settings.language}
            onChange={(value) => onChange({ ...settings, language: value as LanguageMode })}
          />
        </Fieldset>
      </Drawer>
    </>
  );
}

function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange
}: {
  options: Array<[T, string]>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <SegmentGroup>
      {options.map(([optionValue, label]) => (
        <button
          key={String(optionValue)}
          type="button"
          data-active={optionValue === value}
          onClick={() => onChange(optionValue)}
        >
          {label}
        </button>
      ))}
    </SegmentGroup>
  );
}

const Backdrop = styled.div<{ open: boolean }>`
  position: fixed;
  inset: 0;
  z-index: 30;
  display: ${({ open }) => (open ? "block" : "none")};
  background: rgba(15, 23, 42, 0.22);
`;

const Drawer = styled.aside<{ open: boolean }>`
  position: fixed;
  z-index: 40;
  top: 0;
  right: 0;
  width: min(360px, 92vw);
  height: 100vh;
  transform: translateX(${({ open }) => (open ? "0" : "100%")});
  transition: transform 180ms ease;
  border-left: 1px solid var(--line);
  background: var(--panel);
  color: var(--text);
  padding: 1rem;
  box-shadow: -18px 0 42px rgba(15, 23, 42, 0.18);

  @media (max-width: 760px) {
    width: min(320px, 100vw);
    padding: 0.85rem;
  }
`;

const DrawerHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1.5rem;

  button {
    display: inline-grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--app-bg);
    color: var(--text);
    cursor: pointer;
  }
`;

const Fieldset = styled.fieldset`
  display: grid;
  gap: 0.6rem;
  margin: 0 0 1.25rem;
  border: 0;
  padding: 0;

  legend {
    margin-bottom: 0.6rem;
    color: var(--muted);
    font-size: 0.85rem;
    font-weight: 700;
  }
`;

const SegmentGroup = styled.div`
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  border: 1px solid var(--line);
  border-radius: 8px;
  overflow: hidden;

  button {
    min-height: 38px;
    border: 0;
    border-right: 1px solid var(--line);
    background: var(--app-bg);
    color: var(--muted);
    cursor: pointer;
  }

  button:last-of-type {
    border-right: 0;
  }

  button[data-active="true"] {
    background: var(--accent);
    color: white;
    font-weight: 700;
  }
`;

const FontSizeControl = styled.div`
  display: grid;
  grid-template-columns: 42px minmax(96px, 1fr) 64px 42px;
  align-items: center;
  gap: 0.45rem;

  button,
  input[type="number"] {
    height: 38px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--app-bg);
    color: var(--text);
  }

  button {
    display: inline-grid;
    place-items: center;
    cursor: pointer;
    font-weight: 700;
  }

  input[type="range"] {
    min-width: 0;
    accent-color: var(--accent);
  }

  input[type="number"] {
    width: 64px;
    padding: 0 0.45rem;
    text-align: center;
  }

  @media (max-width: 760px) {
    grid-template-columns: 40px minmax(80px, 1fr) 56px 40px;
    gap: 0.35rem;
  }
`;
