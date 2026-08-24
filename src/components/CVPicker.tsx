import React, { useRef, useState } from 'react';
import { FileText, Upload, Eye, Download, Loader2, X } from 'lucide-react';
import { useResumes, MAX_CV_BYTES } from '../context/ResumeContext';
import { formatFileSize } from '../utils/cvStore';

interface CVPickerProps {
  /** Currently attached CV id */
  value?: string;
  onChange: (resumeId: string | undefined, label: string | undefined) => void;
  /** Renders the compact variant used inside the detail modal */
  compact?: boolean;
}

/** Picks which uploaded CV was sent for an application, with inline upload. */
export const CVPicker: React.FC<CVPickerProps> = ({ value, onChange, compact = false }) => {
  const { resumes, uploadResume, isUploading, openResume, downloadResume } = useResumes();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');

  const selected = resumes.find(r => r.id === value);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-picking the same file
    if (!file) return;

    setError('');
    if (file.size > MAX_CV_BYTES) {
      setError(`"${file.name}" is ${formatFileSize(file.size)} — the limit is 8MB.`);
      return;
    }

    try {
      const uploaded = await uploadResume(file);
      onChange(uploaded.id, uploaded.label);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    }
  };

  return (
    <div className={compact ? '' : 'space-y-2'}>
      <div className="flex items-center gap-2">
        <select
          value={value || ''}
          onChange={(e) => {
            const id = e.target.value;
            const match = resumes.find(r => r.id === id);
            onChange(id || undefined, match?.label);
          }}
          aria-label="CV used for this application"
          className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-900 focus:outline-none focus:border-indigo-500"
        >
          <option value="">No CV attached</option>
          {resumes.map(r => (
            <option key={r.id} value={r.id}>
              {r.label} ({formatFileSize(r.size)})
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          title="Upload a new CV"
          className="shrink-0 px-3 py-2 rounded-xl bg-indigo-600 text-white font-bold hover:bg-indigo-700 disabled:opacity-60 flex items-center gap-1.5"
        >
          {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          <span className="hidden sm:inline">{isUploading ? 'Uploading' : 'Upload'}</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.doc,.docx,.txt,application/pdf"
          onChange={handleFile}
          className="hidden"
        />
      </div>

      {selected && (
        <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
          <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          <span className="truncate flex-1" title={selected.fileName}>
            {selected.fileName}
          </span>
          <button
            type="button"
            onClick={() => openResume(selected.id)}
            className="shrink-0 flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-700"
          >
            <Eye className="w-3.5 h-3.5" /> View
          </button>
          <button
            type="button"
            onClick={() => downloadResume(selected.id)}
            className="shrink-0 flex items-center gap-1 font-semibold text-slate-500 hover:text-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onChange(undefined, undefined)}
            title="Detach this CV"
            className="shrink-0 text-slate-400 hover:text-rose-600"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {resumes.length === 0 && !selected && (
        <p className="text-xs text-slate-500">
          Upload the CV you actually sent — you can re-read it before the interview.
        </p>
      )}

      {error && <p className="text-xs text-rose-600 font-semibold">{error}</p>}
    </div>
  );
};
