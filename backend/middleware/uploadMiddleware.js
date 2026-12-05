const multer = require('multer');
const path = require('path');
const { uploadImage } = require('../config/cloudinary');

const fileFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|webp/;
  const extValid = allowedTypes.test(path.extname(file.originalname).toLowerCase());
  const mimeValid = allowedTypes.test(file.mimetype);

  if (extValid && mimeValid) {
    cb(null, true);
  } else {
    cb(new Error('Only image files (jpg, jpeg, png, webp) are allowed.'), false);
  }
};

const parser = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
});

const withCloudinaryUpload = (parse) => (req, res, next) => {
  parse(req, res, async (err) => {
    if (err) return next(err);
    try {
      const files = req.file ? [req.file] : Object.values(req.files || {}).flat();
      await Promise.all(files.map(async (file) => {
        const uploaded = await uploadImage(file);
        file.path = uploaded.url;
        file.filename = uploaded.publicId;
      }));
      next();
    } catch (uploadError) {
      next(uploadError);
    }
  });
};

const upload = {
  single: (fieldName) => withCloudinaryUpload(parser.single(fieldName)),
  fields: (fields) => withCloudinaryUpload(parser.fields(fields)),
};

module.exports = { upload };
