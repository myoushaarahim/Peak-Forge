const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const IssuedCertificate = require('../models/IssuedCertificate');
const { protect } = require('../middleware/authMiddleware');
const { upload } = require('../middleware/uploadMiddleware');
const { deleteImage } = require('../config/cloudinary');

const buildImageUrl = (file) => file.path;
const deleteUploadedFile = (imageUrl) => {
  if (imageUrl && imageUrl.startsWith('/uploads/')) {
    const filePath = path.join(__dirname, '..', 'uploads', path.basename(imageUrl));
    if (fs.existsSync(filePath)) fs.unlink(filePath, (err) => { if (err) console.error('Failed to delete local image:', err.message); });
    return;
  }
  deleteImage(imageUrl).catch((err) => console.error('Failed to delete Cloudinary image:', err.message));
};

// @route   GET /api/issued-certs/lookup
// @desc    Public lookup: find issued certificates by email or phone number
// @access  Public
router.get('/lookup', async (req, res, next) => {
  try {
    const rawContact = (req.query.contact || req.query.email || req.query.phone || '').trim();
    if (!rawContact) return res.status(400).json({ message: 'Please enter an email address or phone number.' });
    let matched = [];
    if (rawContact.includes('@')) {
      matched = await IssuedCertificate.find({ clientEmail: rawContact.toLowerCase() }).sort({ issueDate: -1, createdAt: -1 });
    } else {
      const digits = rawContact.replace(/[^0-9]/g, '');
      if (digits.length < 7) return res.status(400).json({ message: 'Please enter a valid email address or phone number (at least 7 digits).' });
      const tail = digits.slice(-10);
      const candidates = await IssuedCertificate.find({ clientPhone: { $exists: true, $ne: '' } }).sort({ issueDate: -1, createdAt: -1 });
      matched = candidates.filter((c) => {
        const cDigits = (c.clientPhone || '').replace(/[^0-9]/g, '');
        return cDigits && (cDigits === digits || cDigits.endsWith(tail) || digits.endsWith(cDigits.slice(-10)));
      });
    }
    if (!matched.length) return res.status(404).json({ message: 'No issued certificates found for the provided email or phone number.' });
    res.status(200).json(matched.map((cert) => ({
      _id: cert._id, clientName: cert.clientName, certificateTitle: cert.certificateTitle,
      courseCode: cert.courseCode || '', courseDuration: cert.courseDuration || '', category: cert.category,
      description: cert.description, issueDate: cert.issueDate, expiryDate: cert.expiryDate,
      verificationKey: cert.verificationKey, status: cert.status, imageUrl: cert.imageUrl,
    })));
  } catch (err) { next(err); }
});

// @route   GET /api/issued-certs/verify/:key
// @desc    Public verification of a certification by its verificationKey
// @access  Public
router.get('/verify/:key', async (req, res, next) => {
  try {
    const normalizedKey = (req.params.key || '').trim().toUpperCase();
    const cert = await IssuedCertificate.findOne({ verificationKey: normalizedKey });
    if (!cert) return res.status(404).json({ message: 'Certificate not found. The verification key is invalid.' });
    const basePayload = {
      clientName: cert.clientName, certificateTitle: cert.certificateTitle, courseCode: cert.courseCode || '',
      courseDuration: cert.courseDuration || '', category: cert.category, description: cert.description,
      issueDate: cert.issueDate, expiryDate: cert.expiryDate, verificationKey: cert.verificationKey, imageUrl: cert.imageUrl,
    };
    if (cert.status === 'Revoked') return res.status(200).json({ ...basePayload, message: 'This certificate has been revoked.', status: 'Revoked' });
    if (cert.status === 'Expired') return res.status(200).json({ ...basePayload, message: 'This certificate has expired.', status: 'Expired' });
    res.status(200).json({ ...basePayload, message: 'Certificate is valid and active.', status: 'Active' });
  } catch (err) { next(err); }
});

router.get('/', protect, async (req, res, next) => {
  try {
    const certs = await IssuedCertificate.find().sort({ createdAt: -1 });
    res.status(200).json(certs);
  } catch (err) { next(err); }
});

router.post('/', protect, (req, res, next) => {
  upload.single('image')(req, res, (err) => { if (err) return res.status(400).json({ message: err.message }); next(); });
}, async (req, res, next) => {
  try {
    const { clientName, clientEmail, clientPhone, certificateTitle, courseCode, courseDuration, description, issueDate, expiryDate, category, status } = req.body;
    if (!clientName || !certificateTitle) return res.status(400).json({ message: 'Client name and certificate title are required.' });
    const cert = new IssuedCertificate({
      clientName, clientEmail, clientPhone, certificateTitle, courseCode: courseCode || '', courseDuration: courseDuration || '',
      description, issueDate: issueDate || undefined, expiryDate: expiryDate || null, category, status,
      imageUrl: req.file ? buildImageUrl(req.file) : null,
    });
    const saved = await cert.save();
    res.status(201).json(saved);
  } catch (err) { next(err); }
});

router.put('/:id', protect, (req, res, next) => {
  upload.single('image')(req, res, (err) => { if (err) return res.status(400).json({ message: err.message }); next(); });
}, async (req, res, next) => {
  try {
    const cert = await IssuedCertificate.findById(req.params.id);
    if (!cert) return res.status(404).json({ message: 'Issued certificate not found.' });
    const { clientName, clientEmail, clientPhone, certificateTitle, courseCode, courseDuration, description, issueDate, expiryDate, category, status } = req.body;
    if (req.file) { deleteUploadedFile(cert.imageUrl); cert.imageUrl = buildImageUrl(req.file); }
    if (clientName !== undefined) cert.clientName = clientName;
    if (clientEmail !== undefined) cert.clientEmail = clientEmail;
    if (clientPhone !== undefined) cert.clientPhone = clientPhone;
    if (certificateTitle !== undefined) cert.certificateTitle = certificateTitle;
    if (courseCode !== undefined) cert.courseCode = courseCode;
    if (courseDuration !== undefined) cert.courseDuration = courseDuration;
    if (description !== undefined) cert.description = description;
    if (issueDate !== undefined) cert.issueDate = issueDate;
    if (expiryDate !== undefined) cert.expiryDate = expiryDate;
    if (category !== undefined) cert.category = category;
    if (status !== undefined) cert.status = status;
    const updated = await cert.save();
    res.status(200).json(updated);
  } catch (err) { next(err); }
});

router.delete('/:id', protect, async (req, res, next) => {
  try {
    const cert = await IssuedCertificate.findById(req.params.id);
    if (!cert) return res.status(404).json({ message: 'Issued certificate not found.' });
    deleteUploadedFile(cert.imageUrl);
    await cert.deleteOne();
    res.status(200).json({ message: 'Issued certificate deleted successfully.' });
  } catch (err) { next(err); }
});

module.exports = router;
