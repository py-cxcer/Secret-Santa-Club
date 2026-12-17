import { useState } from 'react';
import { AVATARS, type AvatarChoice } from '../lib/avatars';
import FilePicker from './FilePicker';

/** Pick one of the built-in avatars, or upload a picture of your own. */
export default function AvatarPicker({ current, onChange }: { current?: string | null; onChange: (choice: AvatarChoice) => void }) {
  const [preset, setPreset] = useState<string | undefined>(AVATARS.includes(current ?? '') ? current ?? undefined : undefined);
  const [reset, setReset] = useState(0); // remounts the upload button so a chosen file is cleared

  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">Profile picture <span className="font-normal text-ink/60">(optional)</span></legend>
      <ul className="mb-3 grid grid-cols-4 gap-2 sm:grid-cols-8">
        {AVATARS.map((src, i) => (
          <li key={src}>
            <button type="button" aria-label={`Avatar ${i + 1}`} aria-pressed={preset === src}
              className={`avatar-choice ${preset === src ? 'is-picked' : ''}`}
              onClick={() => { setPreset(src); setReset((n) => n + 1); onChange({ preset: src }); }}>
              <img src={src} alt="" width={96} height={96} loading="lazy" className="absolute inset-[2px] size-[calc(100%-4px)] rounded-full object-cover" />
            </button>
          </li>
        ))}
      </ul>
      <FilePicker key={reset} label="Or upload your own" action="Choose a file" current={preset ?? current}
        onChange={(file) => { if (file) setPreset(undefined); onChange(file ? { file } : { preset }); }} />
    </fieldset>
  );
}
