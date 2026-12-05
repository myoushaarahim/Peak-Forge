const express = require('express');
const router = express.Router();
const Course = require('../models/Course');
const { protect } = require('../middleware/authMiddleware');
const { upload } = require('../middleware/uploadMiddleware');

router.get('/', async (req, res, next) => {
  try {
    const filter = req.query.all === 'true' ? {} : { isActive: true };
    res.status(200).json(await Course.find(filter).sort({ order: 1, createdAt: 1 }));
  } catch (err) { next(err); }
});
router.get('/:id', async (req, res, next) => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course) return res.status(404).json({ message: 'Course not found.' });
    res.status(200).json(course);
  } catch (err) { next(err); }
});

router.post('/', protect, upload.single('image'), async (req, res, next) => {
  try {
    const { title, code, level, duration, price, format, description, prerequisites, curriculum, certificationIssued, isPopular, isActive, order } = req.body;
    if (!title || price === undefined) return res.status(400).json({ message: 'Title and Price are required.' });
    const curriculumArray = Array.isArray(curriculum) ? curriculum : typeof curriculum === 'string' ? curriculum.split('\n').map((c) => c.trim()).filter(Boolean) : [];
    const course = new Course({
      title, code: code ? code.toUpperCase() : undefined, level: level || 'Level 1 - Foundation',
      duration: duration || '6 Weeks (Hybrid)', price: Number(price),
      format: format || 'Hybrid (Online Theory + Onsite Practical)', description: description || '',
      prerequisites: prerequisites || 'Open to all aspiring trainers, coaches, and sports science enthusiasts.',
      curriculum: curriculumArray, certificationIssued: certificationIssued || 'Accredited Strength & Conditioning Coach Certificate',
      imageUrl: req.file ? req.file.path : null, isPopular: isPopular === true || isPopular === 'true',
      isActive: isActive === undefined ? true : isActive === true || isActive === 'true', order: Number(order) || 0,
    });
    res.status(201).json(await course.save());
  } catch (err) { next(err); }
});

router.put('/:id', protect, upload.single('image'), async (req, res, next) => {
  try {
    const { title, code, level, duration, price, format, description, prerequisites, curriculum, certificationIssued, isPopular, isActive, order } = req.body;
    const course = await Course.findById(req.params.id);
    if (!course) return res.status(404).json({ message: 'Course not found.' });
    if (title) course.title = title;
    if (code !== undefined) course.code = code ? code.toUpperCase() : '';
    if (level) course.level = level;
    if (duration) course.duration = duration;
    if (price !== undefined) course.price = Number(price);
    if (format) course.format = format;
    if (description !== undefined) course.description = description;
    if (prerequisites !== undefined) course.prerequisites = prerequisites;
    if (certificationIssued !== undefined) course.certificationIssued = certificationIssued;
    if (curriculum !== undefined) course.curriculum = Array.isArray(curriculum) ? curriculum : typeof curriculum === 'string' ? curriculum.split('\n').map((c) => c.trim()).filter(Boolean) : [];
    if (isPopular !== undefined) course.isPopular = isPopular === true || isPopular === 'true';
    if (isActive !== undefined) course.isActive = isActive === true || isActive === 'true';
    if (order !== undefined) course.order = Number(order) || 0;
    if (req.file) course.imageUrl = req.file.path;
    res.status(200).json(await course.save());
  } catch (err) { next(err); }
});
router.delete('/:id', protect, async (req, res, next) => {
  try {
    const course = await Course.findByIdAndDelete(req.params.id);
    if (!course) return res.status(404).json({ message: 'Course not found.' });
    res.status(200).json({ message: 'Course deleted successfully.' });
  } catch (err) { next(err); }
});
module.exports = router;
