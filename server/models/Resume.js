import mongoose from 'mongoose';

const ResumeSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      default: () => `cv-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`
    },
    userId: {
      type: String,
      default: 'anonymous',
      index: true
    },
    // Friendly label the user sees, e.g. "Frontend CV v3"
    label: { type: String, required: true, trim: true },
    fileName: { type: String, required: true },
    mimeType: { type: String, default: 'application/pdf' },
    size: { type: Number, default: 0 },
    // Base64 payload. Excluded from list queries so the library stays fast.
    data: { type: String, select: false },
    notes: { type: String, default: '' },
    uploadedAt: {
      type: String,
      default: () => new Date().toISOString().split('T')[0]
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        delete ret._id;
        delete ret.__v;
        return ret;
      }
    }
  }
);

ResumeSchema.index({ userId: 1, createdAt: -1 });

export const Resume = mongoose.models.Resume || mongoose.model('Resume', ResumeSchema);
