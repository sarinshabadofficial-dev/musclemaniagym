// Image storage. Default: local disk (UPLOAD_DIR). To use S3/Cloudinary, replace `upload` + `url` + `remove`.
const multer = require('multer'), path = require('path'), fs = require('fs'), crypto = require('crypto');
const { dataDir } = require('./paths');
const dir = path.resolve(process.env.UPLOAD_DIR || path.join(dataDir, 'uploads'));
fs.mkdirSync(dir, { recursive: true });
const ext = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' }; // SVG excluded on purpose (XSS)
const upload = multer({
  storage: multer.diskStorage({ destination: dir, filename: (q, f, cb) => cb(null, crypto.randomBytes(12).toString('hex') + ext[f.mimetype]) }),
  limits: { fileSize: 5 * 1024 * 1024, files: 20 },
  fileFilter: (q, f, cb) => cb(null, !!ext[f.mimetype]),
});
const url = f => '/uploads/' + f.filename;
const remove = u => { if (u && u.startsWith('/uploads/')) fs.unlink(path.join(dir, path.basename(u)), () => {}); };
module.exports = { dir, upload, url, remove };
