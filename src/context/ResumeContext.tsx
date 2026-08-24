import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { ReactNode } from 'react';
import type { ResumeFile } from '../types/job';
import { apiService } from '../services/api';
import { useAuth } from './AuthContext';
import { cvStore, fileToBase64, base64ToBlobUrl } from '../utils/cvStore';

export const MAX_CV_BYTES = 8 * 1024 * 1024;

interface ResumeContextType {
  resumes: ResumeFile[];
  isLoading: boolean;
  isUploading: boolean;
  isLibraryOpen: boolean;
  setIsLibraryOpen: (open: boolean) => void;
  /** The CV currently shown in the in-app viewer, if any */
  viewingResumeId: string | null;
  closeViewer: () => void;
  uploadResume: (file: File, label?: string, notes?: string) => Promise<ResumeFile>;
  renameResume: (id: string, label: string, notes?: string) => Promise<void>;
  deleteResume: (id: string) => Promise<void>;
  /** Resolves a CV to a temporary object URL. Caller must revoke it. */
  getResumeUrl: (id: string) => Promise<string | null>;
  /** Opens the CV in the in-app viewer (does not download it). */
  openResume: (id: string) => void;
  downloadResume: (id: string) => Promise<void>;
  getResume: (id?: string) => ResumeFile | undefined;
}

const ResumeContext = createContext<ResumeContextType | undefined>(undefined);

export const ResumeProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const storageKey = user ? `careerpulse_cvs_${user.id}` : 'careerpulse_cvs_guest';

  const [resumes, setResumes] = useState<ResumeFile[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [viewingResumeId, setViewingResumeId] = useState<string | null>(null);

  // Load the metadata cache, then reconcile with the server if it is reachable
  useEffect(() => {
    let cancelled = false;

    const local = (() => {
      try {
        const stored = localStorage.getItem(storageKey);
        const parsed = stored ? JSON.parse(stored) : null;
        return Array.isArray(parsed) ? (parsed as ResumeFile[]) : [];
      } catch {
        return [];
      }
    })();

    setResumes(local);

    (async () => {
      setIsLoading(true);
      try {
        const remote = await apiService.getResumes();
        if (cancelled) return;
        // Local-only CVs (uploaded while offline) are kept alongside server ones
        const remoteIds = new Set(remote.map(r => r.id));
        const localOnly = local.filter(r => !remoteIds.has(r.id));
        setResumes([...remote, ...localOnly]);
      } catch {
        // Offline: the localStorage copy already loaded above stands in
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [storageKey]);

  // Persist metadata only - the file payloads live in IndexedDB
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(resumes));
    } catch (err) {
      console.error('Could not cache CV library:', err);
    }
  }, [resumes, storageKey]);

  const uploadResume = useCallback(
    async (file: File, label?: string, notes?: string): Promise<ResumeFile> => {
      if (file.size > MAX_CV_BYTES) {
        throw new Error('That file is over the 8MB limit. Try exporting a smaller PDF.');
      }

      setIsUploading(true);
      try {
        const base64 = await fileToBase64(file);
        const id = `cv-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

        const meta: ResumeFile = {
          id,
          userId: user?.id,
          label: (label || file.name.replace(/\.[^.]+$/, '')).trim() || file.name,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          notes: notes || '',
          uploadedAt: new Date().toISOString().split('T')[0]
        };

        // Cache locally first so the CV is viewable even if the upload fails
        await cvStore.put(id, base64);
        setResumes(prev => [meta, ...prev]);

        try {
          await apiService.uploadResume({ ...meta, data: base64 });
        } catch (err) {
          console.error('CV saved locally but not synced to the server:', err);
        }

        return meta;
      } finally {
        setIsUploading(false);
      }
    },
    [user?.id]
  );

  const renameResume = useCallback(async (id: string, label: string, notes?: string) => {
    setResumes(prev =>
      prev.map(r => (r.id === id ? { ...r, label, notes: notes ?? r.notes } : r))
    );
    try {
      await apiService.updateResume(id, { label, notes });
    } catch (err) {
      console.error('Could not sync CV rename:', err);
    }
  }, []);

  const deleteResume = useCallback(async (id: string) => {
    setResumes(prev => prev.filter(r => r.id !== id));
    await cvStore.remove(id);
    try {
      await apiService.deleteResume(id);
    } catch (err) {
      console.error('Could not sync CV deletion:', err);
    }
  }, []);

  const getResumeUrl = useCallback(
    async (id: string): Promise<string | null> => {
      const meta = resumes.find(r => r.id === id);
      let base64 = await cvStore.get(id);

      // Cache miss (e.g. a different browser) - pull the payload from the server
      if (!base64) {
        try {
          const remote = await apiService.getResumeFile(id);
          base64 = remote.data;
          if (base64) await cvStore.put(id, base64);
        } catch (err) {
          console.error('Could not retrieve CV file:', err);
          return null;
        }
      }

      if (!base64) return null;
      return base64ToBlobUrl(base64, meta?.mimeType || 'application/pdf');
    },
    [resumes]
  );

  // Preview in-app rather than handing the file to the browser's downloader
  const openResume = useCallback((id: string) => {
    setViewingResumeId(id);
  }, []);

  const closeViewer = useCallback(() => setViewingResumeId(null), []);

  const downloadResume = useCallback(
    async (id: string) => {
      const url = await getResumeUrl(id);
      if (!url) return;
      const meta = resumes.find(r => r.id === id);
      const link = document.createElement('a');
      link.href = url;
      link.download = meta?.fileName || 'cv.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    },
    [getResumeUrl, resumes]
  );

  const getResume = useCallback(
    (id?: string) => (id ? resumes.find(r => r.id === id) : undefined),
    [resumes]
  );

  return (
    <ResumeContext.Provider
      value={{
        resumes,
        isLoading,
        isUploading,
        isLibraryOpen,
        setIsLibraryOpen,
        viewingResumeId,
        closeViewer,
        uploadResume,
        renameResume,
        deleteResume,
        getResumeUrl,
        openResume,
        downloadResume,
        getResume
      }}
    >
      {children}
    </ResumeContext.Provider>
  );
};

export const useResumes = (): ResumeContextType => {
  const ctx = useContext(ResumeContext);
  if (!ctx) {
    throw new Error('useResumes must be used within a ResumeProvider');
  }
  return ctx;
};
