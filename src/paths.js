// Everything the gym owner creates lives in ONE folder: "data" (database, uploaded pictures, secret key).
const path = require('path'), fs = require('fs');
const dataDir = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
fs.mkdirSync(path.join(dataDir, 'uploads'), { recursive: true });
module.exports = { dataDir };
