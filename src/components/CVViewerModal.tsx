import React, { useEffect, useState, useCallback } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import {
  X,
  Download,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Loader2,
  FileText,
  AlertCircle
} from 'lucide-react';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import { useResumes } from '../context/ResumeContext';
import { formatFileSize } from '../utils/cvStore';

// Bundle the pdf.js worker with Vite rather than pulling it from a CDN,
// so the viewer keeps working offline.
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

const MIN_SCALE = 0.5;
const MAX_SCALE = 2.5;

/** Reads a CV inline — the same document the employer received. */
export const CVViewerModal: React.FC = () => {
  const { viewingResumeId, closeViewer, getResume, getResumeUrl, downloadResume } = useResumes();

  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [scale, setScale] = useState(1.1);
  const [error, setError] = useState('');
  const [isResolving, setIsResolving] = useState(false);

  const cv = getResume(viewingResumeId || undefined);
  const isPdf = cv?.mimeType === 'application/pdf' || /\.pdf$/i.test(cv?.fileName || '');

  // Resolve the stored file into a blob URL whenever the viewer opens
  useEffect(() => {
    if (!viewingResumeId) {
      setFileUrl(null);
      return;
    }

    let revoked = false;
    let url: string | null = null;

    setError('');
    setPageNumber(1);
    setNumPages(0);
    setIsResolving(true);

    (async () => {
      url = await getResumeUrl(viewingResumeId);
      if (revoked) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      if (!url) {
        setError('This CV file could not be found. It may have been uploaded on another device while offline.');
      }
      setFileUrl(url);
      setIsResolving(false);
    })();

    return () => {
      revoked = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [viewingResumeId, getResumeUrl]);

  const goToPage = useCallback(
    (next: number) => {
      setPageNumber(p => Math.min(Math.max(next, 1), numPages || p));
    },
    [numPages]
  );

  // Keyboard navigation: arrows page through, Escape closes
  useEffect(() => {
    if (!viewingResumeId) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeViewer();
      if (e.key === 'ArrowRight') goToPage(pageNumber + 1);
      if (e.key === 'ArrowLeft') goToPage(pageNumber - 1);
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewingResumeId, closeViewer, goToPage, pageNumber]);

  if (!viewingResumeId || !cv) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6 bg-slate-900/70 backdrop-blur-xs animate-fade-in"
      onClick={closeViewer}
    >
      <div
        className="relative w-full max-w-3xl h-[92vh] bg-white border border-slate-200 rounded-2xl shadow-xl flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-indigo-600 text-white shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-slate-900 leading-tight truncate">{cv.label}</h2>
              <p className="text-xs text-slate-500 truncate">
                {cv.fileName} · {formatFileSize(cv.size)}
                {numPages > 0 && ` · ${numPages} page${numPages === 1 ? '' : 's'}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => downloadResume(cv.id)}
              title="Download"
              className="p-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-800 transition"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              onClick={closeViewer}
              title="Close"
              className="p-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-400 hover:text-slate-700 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Document surface */}
        <div className="flex-1 overflow-auto min-h-0 bg-slate-200/70 flex justify-center p-4">
          {error ? (
            <div className="self-center text-center max-w-sm">
              <AlertCircle className="w-8 h-8 mx-auto text-rose-500" />
              <p className="mt-2 text-sm font-semibold text-slate-700">{error}</p>
            </div>
          ) : isResolving || !fileUrl ? (
            <Loader2 className="self-center w-7 h-7 text-indigo-600 animate-spin" />
          ) : isPdf ? (
            <Document
              file={fileUrl}
              onLoadSuccess={({ numPages: total }) => setNumPages(total)}
              onLoadError={(err) => setError(`This PDF could not be rendered: ${err.message}`)}
              loading={<Loader2 className="w-7 h-7 text-indigo-600 animate-spin mt-16" />}
              className="flex justify-center"
            >
              <Page
                pageNumber={pageNumber}
                scale={scale}
                renderAnnotationLayer
                renderTextLayer
                className="shadow-lg rounded-md overflow-hidden bg-white"
              />
            </Document>
          ) : (
            // Word docs and the like cannot render in the browser
            <div className="self-center text-center max-w-sm">
              <FileText className="w-8 h-8 mx-auto text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-slate-700">
                Preview is only available for PDFs.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {cv.fileName} is a {cv.mimeType || 'non-PDF'} file. Download it to open in Word.
              </p>
              <button
                onClick={() => downloadResume(cv.id)}
                className="mt-3 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Download
              </button>
            </div>
          )}
        </div>

        {/* Page + zoom controls */}
        {isPdf && !error && numPages > 0 && (
          <div className="p-2.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs shrink-0">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => goToPage(pageNumber - 1)}
                disabled={pageNumber <= 1}
                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed"
                title="Previous page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-semibold text-slate-700 tabular-nums px-1">
                {pageNumber} / {numPages}
              </span>
              <button
                onClick={() => goToPage(pageNumber + 1)}
                disabled={pageNumber >= numPages}
                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed"
                title="Next page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setScale(s => Math.max(MIN_SCALE, Math.round((s - 0.2) * 10) / 10))}
                disabled={scale <= MIN_SCALE}
                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 disabled:opacity-40"
                title="Zoom out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="font-semibold text-slate-600 tabular-nums w-10 text-center">
                {Math.round(scale * 100)}%
              </span>
              <button
                onClick={() => setScale(s => Math.min(MAX_SCALE, Math.round((s + 0.2) * 10) / 10))}
                disabled={scale >= MAX_SCALE}
                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 disabled:opacity-40"
                title="Zoom in"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
