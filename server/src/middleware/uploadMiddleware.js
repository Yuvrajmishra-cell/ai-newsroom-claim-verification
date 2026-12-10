import multer from 'multer';
import path from 'node:path';
import { UPLOAD_LIMITS } from '../config/constants.js';
import { AppError } from '../utils/appError.js';

const storage = multer.memoryStorage();

const txtFileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const isTxtExt = ext === '.txt';
  const isTextMime = file.mimetype === 'text/plain';

  if (!isTxtExt || !isTextMime) {
    return cb(
      new AppError({
        statusCode: 400,
        code: 'INVALID_FILE_TYPE',
        message: 'Only plain-text (.txt, text/plain) files are permitted.',
      })
    );
  }

  return cb(null, true);
};

const upload = multer({
  storage,
  limits: {
    fileSize: UPLOAD_LIMITS.MAX_TXT_BYTES,
    files: 1,
  },
  fileFilter: txtFileFilter,
});

/**
 * Conditionally handles multipart/form-data (.txt upload) while letting
 * standard application/json requests pass directly to route handlers.
 */
export const handleOptionalTxtUpload = (req, res, next) => {
  const contentType = req.headers['content-type'] || '';
  if (!contentType.includes('multipart/form-data')) {
    return next();
  }

  return upload.single('file')(req, res, (err) => {
    if (err) {
      return next(err);
    }

    if (!req.file) {
      return next(
        new AppError({
          statusCode: 400,
          code: 'MISSING_TXT_FILE',
          message: 'Multipart submission requires a .txt file in the "file" field.',
        })
      );
    }

    const decoded = req.file.buffer.toString('utf8').replace(/^\uFEFF/, '');
    if (decoded.includes('\uFFFD') || decoded.includes('\u0000')) {
      return next(
        new AppError({
          statusCode: 400,
          code: 'INVALID_FILE_ENCODING',
          message: 'Uploaded .txt file must be valid UTF-8 plain text.',
        })
      );
    }

    req.uploadedTxt = {
      original_filename: path.basename(req.file.originalname),
      text: decoded,
    };

    return next();
  });
};
