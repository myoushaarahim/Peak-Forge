const crypto = require('crypto');
const https = require('https');

const CLOUDINARY_FOLDER = 'peak-forge';

const getCredentials = () => {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new Error('Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.');
  }
  return {
    cloudName: CLOUDINARY_CLOUD_NAME,
    apiKey: CLOUDINARY_API_KEY,
    apiSecret: CLOUDINARY_API_SECRET,
  };
};

const signParameters = (parameters, apiSecret) => {
  const parameterString = Object.keys(parameters)
    .sort()
    .map((key) => `${key}=${parameters[key]}`)
    .join('&');
  return crypto.createHash('sha1').update(`${parameterString}${apiSecret}`).digest('hex');
};

const postMultipart = (url, fields, file) => new Promise((resolve, reject) => {
  const boundary = `----PeakForge${crypto.randomBytes(16).toString('hex')}`;
  const chunks = [];
  Object.entries(fields).forEach(([name, value]) => {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  });
  if (file) {
    const safeName = (file.originalname || 'image').replace(/["\r\n]/g, '_');
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${safeName}"\r\nContent-Type: ${file.mimetype}\r\n\r\n`));
    chunks.push(file.buffer);
    chunks.push(Buffer.from('\r\n'));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  const body = Buffer.concat(chunks);
  const request = https.request(url, {
    method: 'POST',
    headers: {
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      'Content-Length': body.length,
    },
  }, (response) => {
    let responseBody = '';
    response.setEncoding('utf8');
    response.on('data', (chunk) => { responseBody += chunk; });
    response.on('end', () => {
      let result;
      try {
        result = JSON.parse(responseBody);
      } catch {
        reject(new Error('Cloudinary returned an invalid response.'));
        return;
      }
      if (response.statusCode < 200 || response.statusCode >= 300) {
        reject(new Error(result.error?.message || 'Cloudinary upload failed.'));
        return;
      }
      resolve(result);
    });
  });
  request.on('error', reject);
  request.end(body);
});

const uploadImage = async (file) => {
  if (!file) return null;
  const credentials = getCredentials();
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const parameters = { folder: CLOUDINARY_FOLDER, timestamp };
  const signature = signParameters(parameters, credentials.apiSecret);
  const result = await postMultipart(
    `https://api.cloudinary.com/v1_1/${credentials.cloudName}/image/upload`,
    { ...parameters, api_key: credentials.apiKey, signature },
    file
  );
  return { url: result.secure_url, publicId: result.public_id };
};

const deleteImage = async (imageUrl) => {
  if (!imageUrl || !imageUrl.includes('res.cloudinary.com')) return;
  const match = imageUrl.match(/\/upload\/(?:v\d+\/)?(.+?)\.[^/.]+(?:\?.*)?$/);
  if (!match || !match[1].startsWith(`${CLOUDINARY_FOLDER}/`)) return;

  const credentials = getCredentials();
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const parameters = { public_id: match[1], timestamp };
  const signature = signParameters(parameters, credentials.apiSecret);
  await postMultipart(
    `https://api.cloudinary.com/v1_1/${credentials.cloudName}/image/destroy`,
    { ...parameters, api_key: credentials.apiKey, signature }
  );
};

module.exports = { uploadImage, deleteImage };
