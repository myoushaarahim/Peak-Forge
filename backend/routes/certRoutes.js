const express = require('express');
const router = express.Router();
const Certification = require('../models/Certification');
const { protect } = require('../middleware/authMiddleware');
const { upload } = require('../middleware/uploadMiddleware');
const { deleteImage } = require('../config/cloudinary');

const buildImageUrl = (file) => file.path;
const deleteUploadedFile = (imageUrl) => {
  deleteImage(imageUrl).catch((err) => console.error('Failed to delete Cloudinary image:', err.message));
};

// @route   GET /api/certs
// @desc    Get all certifications, optional ?category= filter
// @access  Public
router.get('/', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.category) filter.category = req.query.category;
    const certs = await Certification.find(filter).sort({ createdAt: -1 });
    res.status(200).json(certs);
  } catch (err) { next(err); }
});

// @route   POST /api/certs
// @desc    Create a new certification (with optional image upload)
// @access  Protected
router.post('/', protect, (req, res, next) => {
  upload.single('image')(req, res, (err) => {
    if (err) return res.status(400).json({ message: err.message });
    next();
  });
}, async (req, res, next) => {
  try {
    const { title, issuingBody, year, category, description } = req.body;
    if (!title || !issuingBody) return res.status(400).json({ message: 'Title and issuing body are required.' });
    const cert = new Certification({
      title, issuingBody, year: year ? Number(year) : undefined, category,
      imageUrl: req.file ? buildImageUrl(req.file) : null, description,
    });
    const saved = await cert.save();
    res.status(201).json(saved);
  } catch (err) { next(err); }
});

// @route   PUT /api/certs/:id
// @desc    Update a certification (with optional image upload)
// @access  Protected
router.put('/:id', protect, (req, res, next) => {
  upload.single('image')(req, res, (err) => {
    if (err) return res.status(400).json({ message: err.message });
    next();
  });
}, async (req, res, next) => {
  try {
    const cert = await Certification.findById(req.params.id);
    if (!cert) return res.status(404).json({ message: 'Certification not found.' });
    const { title, issuingBody, year, category, description } = req.body;
    if (req.file) {
      deleteUploadedFile(cert.imageUrl);
      cert.imageUrl = buildImageUrl(req.file);
    }
    if (title !== undefined) cert.title = title;
    if (issuingBody !== undefined) cert.issuingBody = issuingBody;
    if (year !== undefined) cert.year = Number(year);
    if (category !== undefined) cert.category = category;
    if (description !== undefined) cert.description = description;
    const updated = await cert.save();
    res.status(200).json(updated);
  } catch (err) { next(err); }
});

// @route   DELETE /api/certs/:id
// @desc    Delete a certification and its image
// @access  Protected
router.delete('/:id', protect, async (req, res, next) => {
  try {
    const cert = await Certification.findById(req.params.id);
    if (!cert) return res.status(404).json({ message: 'Certification not found.' });
    deleteUploadedFile(cert.imageUrl);
    await cert.deleteOne();
    res.status(200).json({ message: 'Certification deleted successfully.' });
  } catch (err) { next(err); }
});

module.exports = router;
