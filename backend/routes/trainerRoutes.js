const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const Trainer = require('../models/Trainer');
const { protect } = require('../middleware/authMiddleware');
const { upload } = require('../middleware/uploadMiddleware');
const { deleteImage } = require('../config/cloudinary');

const deleteUploadedFile = (imageUrl) => {
  if (!imageUrl) return;
  if (imageUrl.startsWith('/uploads/')) {
    const filePath = path.join(__dirname, '..', 'uploads', path.basename(imageUrl));
    if (fs.existsSync(filePath)) fs.unlink(filePath, (err) => { if (err) console.error('Failed to delete local image:', err.message); });
    return;
  }
  deleteImage(imageUrl).catch((err) => console.error('Failed to delete Cloudinary image:', err.message));
};

router.get('/all', protect, async (req, res, next) => {
  try { res.status(200).json(await Trainer.find().sort({ order: 1, createdAt: -1 })); } catch (err) { next(err); }
});
router.get('/', async (req, res, next) => {
  try { res.status(200).json(await Trainer.find({ isActive: true }).sort({ order: 1, createdAt: -1 })); } catch (err) { next(err); }
});

const processCertifications = (rawJson, certFiles = [], existingCerts = []) => {
  if (!rawJson) return undefined;
  const parsed = JSON.parse(rawJson);
  if (!Array.isArray(parsed)) return undefined;
  const nextCerts = parsed.map((c) => {
    let imageUrl = c.imageUrl || null;
    if (c.newFileIndex !== undefined && c.newFileIndex !== null && certFiles[c.newFileIndex]) {
      if (imageUrl) deleteUploadedFile(imageUrl);
      imageUrl = certFiles[c.newFileIndex].path;
    }
    return { name: c.name || '', issuingBody: c.issuingBody || '', year: c.year ? Number(c.year) : undefined, imageUrl };
  });
  const retainedUrls = new Set(nextCerts.map((c) => c.imageUrl).filter(Boolean));
  (existingCerts || []).forEach((oldCert) => {
    if (oldCert.imageUrl && !retainedUrls.has(oldCert.imageUrl)) deleteUploadedFile(oldCert.imageUrl);
  });
  return nextCerts;
};

const trainerUpload = (req, res, next) => {
  upload.fields([{ name: 'image', maxCount: 1 }, { name: 'certImages', maxCount: 20 }])(req, res, (err) => {
    if (err) return res.status(400).json({ message: err.message });
    next();
  });
};

router.post('/', protect, trainerUpload, async (req, res, next) => {
  try {
    const { name, specialty, experience, bio, phone, whatsapp, instagramUrl, order, isActive, title, tagline } = req.body;
    const certFiles = req.files?.certImages || [];
    const certificationsParsed = processCertifications(req.body.certifications, certFiles);
    const educationParsed = req.body.education ? JSON.parse(req.body.education) : undefined;
    const achievementsParsed = req.body.achievements ? JSON.parse(req.body.achievements) : undefined;
    if (!name || !specialty) return res.status(400).json({ message: 'Name and specialty are required.' });
    const profileFile = req.files?.image?.[0];
    const trainerData = {
      name, specialty, experience: experience || '5+ Years Experience', bio,
      imageUrl: profileFile ? profileFile.path : null, phone, whatsapp: whatsapp || phone, instagramUrl,
      order: order !== undefined ? Number(order) : 0,
      isActive: isActive !== undefined ? isActive === 'true' || isActive === true : true,
    };
    if (title !== undefined) trainerData.title = title;
    if (tagline !== undefined) trainerData.tagline = tagline;
    if (certificationsParsed !== undefined) trainerData.certifications = certificationsParsed;
    if (educationParsed !== undefined) trainerData.education = educationParsed;
    if (achievementsParsed !== undefined) trainerData.achievements = achievementsParsed;
    const saved = await new Trainer(trainerData).save();
    res.status(201).json(saved);
  } catch (err) { next(err); }
});

router.put('/:id', protect, trainerUpload, async (req, res, next) => {
  try {
    const trainer = await Trainer.findById(req.params.id);
    if (!trainer) return res.status(404).json({ message: 'Trainer profile not found.' });
    const { name, specialty, experience, bio, phone, whatsapp, instagramUrl, order, isActive, title, tagline } = req.body;
    const certFiles = req.files?.certImages || [];
    const certificationsParsed = processCertifications(req.body.certifications, certFiles, trainer.certifications);
    const educationParsed = req.body.education ? JSON.parse(req.body.education) : undefined;
    const achievementsParsed = req.body.achievements ? JSON.parse(req.body.achievements) : undefined;
    const profileFile = req.files?.image?.[0];
    if (profileFile) { deleteUploadedFile(trainer.imageUrl); trainer.imageUrl = profileFile.path; }
    if (name !== undefined) trainer.name = name;
    if (specialty !== undefined) trainer.specialty = specialty;
    if (experience !== undefined) trainer.experience = experience;
    if (bio !== undefined) trainer.bio = bio;
    if (phone !== undefined) trainer.phone = phone;
    if (whatsapp !== undefined) trainer.whatsapp = whatsapp;
    if (instagramUrl !== undefined) trainer.instagramUrl = instagramUrl;
    if (order !== undefined) trainer.order = Number(order);
    if (isActive !== undefined) trainer.isActive = isActive === 'true' || isActive === true;
    if (title !== undefined) trainer.title = title;
    if (tagline !== undefined) trainer.tagline = tagline;
    if (certificationsParsed !== undefined) trainer.certifications = certificationsParsed;
    if (educationParsed !== undefined) trainer.education = educationParsed;
    if (achievementsParsed !== undefined) trainer.achievements = achievementsParsed;
    const updated = await trainer.save();
    res.status(200).json(updated);
  } catch (err) { next(err); }
});

router.delete('/:id', protect, async (req, res, next) => {
  try {
    const trainer = await Trainer.findById(req.params.id);
    if (!trainer) return res.status(404).json({ message: 'Trainer profile not found.' });
    deleteUploadedFile(trainer.imageUrl);
    (trainer.certifications || []).forEach((cert) => { if (cert.imageUrl) deleteUploadedFile(cert.imageUrl); });
    await trainer.deleteOne();
    res.status(200).json({ message: 'Trainer profile deleted successfully.' });
  } catch (err) { next(err); }
});

module.exports = router;
