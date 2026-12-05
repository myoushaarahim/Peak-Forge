const express = require('express');
const router = express.Router();
const Event = require('../models/Event');
const { protect } = require('../middleware/authMiddleware');
const { upload } = require('../middleware/uploadMiddleware');

router.get('/', async (req, res, next) => {
  try {
    const filter = req.query.all === 'true' ? {} : { isActive: true };
    res.status(200).json(await Event.find(filter).sort({ createdAt: -1 }));
  } catch (err) { next(err); }
});
router.get('/:id', async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found.' });
    res.status(200).json(event);
  } catch (err) { next(err); }
});
router.post('/', protect, upload.single('image'), async (req, res, next) => {
  try {
    const { title, eventType, date, time, venue, city, speaker, price, seatsTotal, seatsLeft, description, topics, isActive } = req.body;
    if (!title || !date) return res.status(400).json({ message: 'Title and Date are required.' });
    const topicsArray = Array.isArray(topics) ? topics : typeof topics === 'string' ? topics.split('\n').map((t) => t.trim()).filter(Boolean) : [];
    const event = new Event({
      title, eventType: eventType || 'Workshop', date, time: time || '10:00 AM – 4:00 PM',
      venue: venue || 'PeakForge Academy Campus, Panjpir Swabi', city: city || 'Swabi', speaker: speaker || 'Academy Senior Faculty',
      price: price !== undefined ? Number(price) : 0, seatsTotal: seatsTotal ? Number(seatsTotal) : 30,
      seatsLeft: seatsLeft !== undefined ? Number(seatsLeft) : (seatsTotal ? Number(seatsTotal) : 30),
      description: description || '', topics: topicsArray, imageUrl: req.file ? req.file.path : null,
      isActive: isActive === undefined ? true : isActive === true || isActive === 'true',
    });
    res.status(201).json(await event.save());
  } catch (err) { next(err); }
});
router.put('/:id', protect, upload.single('image'), async (req, res, next) => {
  try {
    const { title, eventType, date, time, venue, city, speaker, price, seatsTotal, seatsLeft, description, topics, isActive } = req.body;
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found.' });
    if (title) event.title = title;
    if (eventType) event.eventType = eventType;
    if (date) event.date = date;
    if (time) event.time = time;
    if (venue) event.venue = venue;
    if (city) event.city = city;
    if (speaker) event.speaker = speaker;
    if (price !== undefined) event.price = Number(price);
    if (seatsTotal !== undefined) event.seatsTotal = Number(seatsTotal);
    if (seatsLeft !== undefined) event.seatsLeft = Number(seatsLeft);
    if (description !== undefined) event.description = description;
    if (topics !== undefined) event.topics = Array.isArray(topics) ? topics : typeof topics === 'string' ? topics.split('\n').map((t) => t.trim()).filter(Boolean) : [];
    if (isActive !== undefined) event.isActive = isActive === true || isActive === 'true';
    if (req.file) event.imageUrl = req.file.path;
    res.status(200).json(await event.save());
  } catch (err) { next(err); }
});
router.delete('/:id', protect, async (req, res, next) => {
  try {
    const event = await Event.findByIdAndDelete(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found.' });
    res.status(200).json({ message: 'Event deleted successfully.' });
  } catch (err) { next(err); }
});
module.exports = router;
