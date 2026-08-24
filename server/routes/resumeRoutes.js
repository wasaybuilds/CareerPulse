import express from 'express';
import { Resume } from '../models/Resume.js';
import { Job } from '../models/Job.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.use(authMiddleware);

const MAX_SIZE = 8 * 1024 * 1024; // 8MB per CV

// GET /api/resumes - List the user's CV library (metadata only, no file payload)
router.get('/', async (req, res) => {
  try {
    const resumes = await Resume.find({ userId: req.userId }).sort({ createdAt: -1 });
    res.json(resumes);
  } catch (error) {
    console.error('Error fetching resumes:', error);
    res.status(500).json({ error: 'Failed to fetch CV library' });
  }
});

// GET /api/resumes/:id/file - Fetch a single CV including its base64 payload
router.get('/:id/file', async (req, res) => {
  try {
    const resume = await Resume.findOne({ id: req.params.id, userId: req.userId }).select('+data');
    if (!resume) {
      return res.status(404).json({ error: 'CV not found' });
    }
    res.json(resume);
  } catch (error) {
    console.error('Error fetching CV file:', error);
    res.status(500).json({ error: 'Failed to fetch CV file' });
  }
});

// POST /api/resumes - Upload a new CV
router.post('/', async (req, res) => {
  try {
    const { label, fileName, mimeType, size, data, notes } = req.body;

    if (!fileName || !data) {
      return res.status(400).json({ error: 'fileName and data are required' });
    }
    if (size && size > MAX_SIZE) {
      return res.status(413).json({ error: 'CV exceeds the 8MB limit' });
    }

    const resume = new Resume({
      id: req.body.id,
      userId: req.userId,
      label: (label || fileName).trim(),
      fileName,
      mimeType: mimeType || 'application/pdf',
      size: size || 0,
      data,
      notes: notes || ''
    });

    await resume.save();

    // Never echo the payload back - the client already holds it
    const saved = resume.toJSON();
    delete saved.data;
    res.status(201).json(saved);
  } catch (error) {
    console.error('Error uploading CV:', error);
    res.status(500).json({ error: 'Failed to upload CV' });
  }
});

// PUT /api/resumes/:id - Rename a CV or edit its notes
router.put('/:id', async (req, res) => {
  try {
    const updates = {};
    if (typeof req.body.label === 'string') updates.label = req.body.label.trim();
    if (typeof req.body.notes === 'string') updates.notes = req.body.notes;

    const updated = await Resume.findOneAndUpdate(
      { id: req.params.id, userId: req.userId },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({ error: 'CV not found' });
    }

    // Keep the denormalised label on jobs in sync so cards stay accurate
    if (updates.label) {
      await Job.updateMany(
        { userId: req.userId, resumeId: req.params.id },
        { $set: { resumeVersion: updates.label } }
      );
    }

    res.json(updated);
  } catch (error) {
    console.error('Error updating CV:', error);
    res.status(500).json({ error: 'Failed to update CV' });
  }
});

// DELETE /api/resumes/:id - Remove a CV and detach it from any applications
router.delete('/:id', async (req, res) => {
  try {
    const deleted = await Resume.findOneAndDelete({ id: req.params.id, userId: req.userId });
    if (!deleted) {
      return res.status(404).json({ error: 'CV not found' });
    }

    await Job.updateMany(
      { userId: req.userId, resumeId: req.params.id },
      { $unset: { resumeId: '' } }
    );

    res.json({ message: 'CV deleted', id: req.params.id });
  } catch (error) {
    console.error('Error deleting CV:', error);
    res.status(500).json({ error: 'Failed to delete CV' });
  }
});

export default router;
