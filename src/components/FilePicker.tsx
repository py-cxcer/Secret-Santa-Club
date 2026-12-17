import { ImagePlus } from 'lucide-react';
import { useEffect, useState } from 'react';

/** A compact picture chooser: a small button, with a round preview once something is picked. */
export default function FilePicker({ label, hint, current, action, onChange }: {
  label: string;
  /** the button's words; by default "Choose a picture", or "Change" once there is one */
  action?: string;
  hint?: string;
  /** an existing picture, shown until a new one is chosen */
  current?: string | null;
  onChange: (file: File | undefined) => void;
}) {
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<string>();
  useEffect(() => {
    if (!file) return setPreview(undefined);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const shown = preview ?? current ?? undefined;

  return (
    <div>
      <span className="mb-1 block text-sm font-medium">{label} {hint && <span className="font-normal text-ink/60">({hint})</span>}</span>
      <div className="flex items-center gap-3">
        {shown ? <img src={shown} alt="" className="size-11 shrink-0 rounded-full border-2 border-gold object-cover" />
          : <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-dashed border-gold text-gold"><ImagePlus size={18} /></span>}
        <label className="btn btn-quiet choice cursor-pointer !px-3.5 !py-1.5 text-sm">
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={label}
            onChange={(e) => { const f = e.target.files?.[0]; setFile(f); onChange(f); }} />
          {action ?? (shown ? 'Change' : 'Choose a picture')}
        </label>
        {file && <span className="min-w-0 truncate text-sm text-ink/70">{file.name}</span>}
      </div>
    </div>
  );
}
