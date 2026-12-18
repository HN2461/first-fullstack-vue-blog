import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const rootDir = path.resolve(__dirname, '../..')

dotenv.config({ path: path.join(rootDir, '.env') })

function readNumber(name, fallback) {
  const value = Number(process.env[name])
  return Number.isFinite(value) ? value : fallback
}

export const env = Object.freeze({
  rootDir,
  amapKey: process.env.AMAP_WEB_SERVICE_KEY?.trim() || '',
  nodeEnv: process.env.NODE_ENV || 'development',
  trustProxy: process.env.TRUST_PROXY || (process.env.NODE_ENV === 'production' ? 'loopback' : false),
  port: readNumber('SERVER_PORT', 3001),
  httpRequestTimeoutMs: Math.max(60 * 1000, readNumber('HTTP_REQUEST_TIMEOUT_MS', 30 * 60 * 1000)),
  businessTimeZone: process.env.APP_TIME_ZONE || 'Asia/Shanghai',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://127.0.0.1:5173',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/personal_fullstack_blog',
  jwtSecret: process.env.JWT_SECRET || 'development-only-secret',
  mediaShareEncryptionKey: process.env.MEDIA_SHARE_ENCRYPTION_KEY || process.env.JWT_SECRET || 'development-only-secret',
  memoEncryptionKey: process.env.MEMO_ENCRYPTION_KEY || (process.env.NODE_ENV === 'production' ? '' : process.env.JWT_SECRET || 'development-only-secret'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '2h',
  sessionCookieMaxAgeMs: readNumber('SESSION_COOKIE_MAX_AGE_MS', 2 * 60 * 60 * 1000),
  uploadDir: process.env.UPLOAD_DIR || 'uploads',
  releaseMetaFile: process.env.RELEASE_META_FILE || path.resolve(rootDir, '../runtime/release-meta.json'),
  mediaUploadMaxConcurrent: readNumber('MEDIA_UPLOAD_MAX_CONCURRENT', 2),
  mediaUploadMaxTotalMB: readNumber('MEDIA_UPLOAD_MAX_TOTAL_MB', 1024),
  mediaUploadDiskReserveMB: readNumber('MEDIA_UPLOAD_DISK_RESERVE_MB', 2048),
  officeConverterPath: process.env.OFFICE_CONVERTER_PATH || '',
  legacyNotesDir: process.env.OLD_NOTES_DIR || path.resolve(rootDir, 'legacy-notes'),
  adminUsername: process.env.ADMIN_USERNAME || '',
  adminEmail: process.env.ADMIN_EMAIL || '',
  adminPassword: process.env.ADMIN_PASSWORD || ''
})
