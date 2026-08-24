import React, { useRef, useState } from 'react';
import { X, FileText, Upload, Eye, Download, Trash2, Pencil, Check, Loader2, Briefcase } from 'lucide-react';
import { useResumes, MAX_CV_BYTES } from '../context/ResumeContext';
import { useJobs } from '../context/JobContext';
import { formatFileSize } from '../utils/cvStore';

/** The CV library: every CV you have sent, and which applications used each one. */
export const CVLibraryModal: React.FC = () => {
  const {
    resumes,
    isLibraryOpen,
    setIsLibraryOpen,
    uploadResume,
    renameResume,
    deleteResume,
    openResume,
    downloadResume,
    isUploading
  } = useResumes();

  const { jobs, setSelectedJob } = useJobs();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [error, setError] = useState('');

  if (!isLibraryOpen) return null;

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError('');

    for (const file of Array.from(fileList)) {
      if (file.size > MAX_CV_BYTES) {
        setError(`"${file.name}" is ${formatFileSize(file.size)} — the limit is 8MB.`);
        continue;
      }
      try {
        await uploadResume(file);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Upload failed');
      }
    }
  };

  const startEdit = (id: string, label: string, notes?: string) => {
    setEditingId(id);
    setDraftLabel(label);
    setDraftNotes(notes || '');
  };

  const saveEdit = async () => {
    if (!editingId || !draftLabel.trim()) return;
    await renameResume(editingId, draftLabel.trim(), draftNotes.trim());
    setEditingId(null);
  };

  const handleDelete = async (id: string, label: string, usedBy: number) => {
    const warning = usedBy > 0
      ? `Delete "${label}"? It is attached to ${usedBy} application${usedBy === 1 ? '' : 's'}, which will be left without a CV.`
      : `Delete "${label}"?`;
    if (!window.confirm(warning)) return;
    await deleteResume(id);
  };

  const jobsUsing = (resumeId: string) => jobs.filter(j => j.resumeId === resumeId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/50 backdrop-blur-xs animate-fade-in"
      onClick={() => setIsLibraryOpen(false)}
    >
      <div
        className="relative w-full max-w-2xl max-h-[92vh] bg-white border border-slate-200 rounded-2xl shadow-xl flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-600 text-white">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900 leading-tight">CV Library</h2>
              <p className="text-xs text-slate-500">
                {resumes.length} CV{resumes.length === 1 ? '' : 's'} saved — know exactly what you sent
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsLibraryOpen(false)}
            className="p-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-400 hover:text-slate-700 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Upload dropzone */}
        <div className="p-4 shrink-0">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className="cursor-pointer border-2 border-dashed border-slate-300 hover:border-indigo-500 hover:bg-indigo-50/40 rounded-xl px-4 py-6 text-center transition"
          >
            {isUploading ? (
              <Loader2 className="w-6 h-6 mx-auto text-indigo-600 animate-spin" />
            ) : (
              <Upload className="w-6 h-6 mx-auto text-slate-400" />
            )}
            <p className="mt-2 text-sm font-bold text-slate-700">
              {isUploading ? 'Uploading…' : 'Drop a CV here, or click to browse'}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">PDF, DOC, DOCX or TXT · up to 8MB each</p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.doc,.docx,.txt,application/pdf"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
          {error && <p className="mt-2 text-xs text-rose-600 font-semibold">{error}</p>}
        </div>

        {/* Library list */}
        <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-2 min-h-0">
          {resumes.length === 0 && (
            <p className="text-center text-sm text-slate-500 py-6">
              No CVs yet. Upload the one you sent with your last application to get started.
            </p>
          )}

          {resumes.map(cv => {
            const used = jobsUsing(cv.id);
            const isEditing = editingId === cv.id;

            return (
              <div key={cv.id} className="border border-slate-200 rounded-xl p-3 hover:border-indigo-300 transition">
                {isEditing ? (
                  <div className="space-y-2">
                    <input
                      value={draftLabel}
                      onChange={(e) => setDraftLabel(e.target.value)}
                      placeholder="CV name, e.g. Frontend CV v3"
                      className="w-full px-3 py-2 text-sm rounded-lg bg-white border border-slate-300 focus:outline-none focus:border-indigo-500"
                      autoFocus
                    />
                    <input
                      value={draftNotes}
                      onChange={(e) => setDraftNotes(e.target.value)}
                      placeholder="Notes, e.g. tailored for React roles, no cover letter"
                      className="w-full px-3 py-2 text-sm rounded-lg bg-white border border-slate-300 focus:outline-none focus:border-indigo-500"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={saveEdit}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> Save
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-semibold"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start gap-2.5">
                      <FileText className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-sm text-slate-900 truncate">{cv.label}</p>
                        <p className="text-xs text-slate-500 truncate" title={cv.fileName}>
                          {cv.fileName} · {formatFileSize(cv.size)} · added {cv.uploadedAt}
                        </p>
                        {cv.notes && <p className="text-xs text-slate-600 mt-1 italic">{cv.notes}</p>}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => openResume(cv.id)}
                          title="View"
                          className="p-1.5 rounded-lg hover:bg-indigo-50 text-indigo-600"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => downloadResume(cv.id)}
                          title="Download"
                          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => startEdit(cv.id, cv.label, cv.notes)}
                          title="Rename"
                          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(cv.id, cv.label, used.length)}
                          title="Delete"
                          className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Which applications went out with this CV */}
                    <div className="mt-2 pl-7">
                      {used.length === 0 ? (
                        <p className="text-xs text-slate-400">Not used on any application yet</p>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs text-slate-500 font-semibold flex items-center gap-1">
                            <Briefcase className="w-3 h-3" /> Sent to {used.length}:
                          </span>
                          {used.slice(0, 6).map(job => (
                            <button
                              key={job.id}
                              onClick={() => {
                                setSelectedJob(job);
                                setIsLibraryOpen(false);
                              }}
                              className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-700 text-xs font-medium max-w-[160px] truncate"
                              title={`${job.role} at ${job.company}`}
                            >
                              {job.company}
                            </button>
                          ))}
                          {used.length > 6 && (
                            <span className="text-xs text-slate-400">+{used.length - 6} more</span>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
