import { createResource } from '#modules/media/services/resourceFile.service.js'
import { saveResourceBindings } from '#modules/media/services/resourceBinding.service.js'
import { resolveResourcePath, removeResourceFile } from '#modules/media/services/resourceStorage.service.js'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import mongoose from 'mongoose'
import { Employment } from '#modules/workJournal/models/Employment.js'
import { WorkMaterial } from '#modules/workJournal/models/WorkMaterial.js'
import { WorkLog } from '#modules/workJournal/models/WorkLog.js'
import { WorkReport } from '#modules/workJournal/models/WorkReport.js'
import { resolvePrivateWorkJournalPath, resolvePrivateWorkJournalRoot as getPrivateWorkJournalRoot } from '#modules/workJournal/utils/workEvidenceStorage.js'
import { Media } from '#modules/media/models/Media.js'
import { assertMediaCategoryExists, ensureDefaultMediaCategory } from '#modules/media/services/mediaCategory.service.js'
import { permanentlyDeleteWorkJournalMedia } from '#modules/media/services/media.service.js'
import { decodeUploadFilename } from '#utils/uploadFilename.js'
import { resolveUploadRoot } from '#utils/uploadPath.js'
import { decryptWorkMaterialField, encryptWorkMaterialField } from '#utils/workMaterialFieldEncryption.js'
import { calculateAttendance, formatAttendanceMinutes, isAttendanceRuleConfigured, normalizeAttendanceRule, validateAttendanceRule } from '#modules/workJournal/utils/attendance.js'
import { getBusinessDate } from '#utils/businessDate.js'

const MAX_REVISIONS = 20
const MIME_EXTENSIONS = Object.freeze({
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/gif': ['.gif'],
  'image/webp': ['.webp']
})

function createError(statusCode, code, message) {
  const error = new Error(message)
  error.statusCode = statusCode
  error.code = code
  return error
}

function toId(value) {
  return value?._id?.toString?.() || value?.toString?.() || ''
}

function assertObjectId(id, code, message) {
  if (!mongoose.Types.ObjectId.isValid(id)) throw createError(404, code, message)
}

function assertDate(value) {
  const date = new Date(`${value}T00:00:00.000Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw createError(400, 'INVALID_WORK_DATE', '日期不正确')
  }
  return value
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function resolvePrivateWorkJournalRoot() {
  return getPrivateWorkJournalRoot()
}

function resolvePrivateWorkJournalUploadPath(storagePath) {
  const root = path.resolve(resolveUploadRoot(), 'work-journal')
  const target = path.resolve(storagePath)
  const relative = path.relative(root, target)
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw createError(404, 'WORK_EVIDENCE_NOT_FOUND', '凭证不存在')
  }
  return target
}

export async function findOwnedEmployment(id, userId) {
  assertObjectId(id, 'EMPLOYMENT_NOT_FOUND', '工作经历不存在')
  const employment = await Employment.findOne({ _id: id, createdBy: userId })
  if (!employment) throw createError(404, 'EMPLOYMENT_NOT_FOUND', '工作经历不存在')
  return employment
}

export async function findOwnedWorkLog(id, userId, options = {}) {
  assertObjectId(id, 'WORK_LOG_NOT_FOUND', '工作日记不存在')
  const query = { _id: id, createdBy: userId }
  if (!options.includeDeleted) query.deletedAt = null
  const log = await WorkLog.findOne(query)
  if (!log) throw createError(404, 'WORK_LOG_NOT_FOUND', '工作日记不存在')
  return log
}

export async function listEmployments(userId) {
  const items = await Employment.find({ createdBy: userId }).sort({ startedOn: -1, createdAt: -1 })
  const materialCounts = await WorkMaterial.aggregate([
    { $match: { createdBy: userId, employment: { $in: items.map((item) => item._id) } } },
    {
      $group: {
        _id: '$employment',
        count: { $sum: 1 },
        contactCount: { $sum: { $cond: [{ $eq: ['$type', 'contact'] }, 1, 0] } }
      }
    }
  ])
  const countMap = new Map(materialCounts.map((item) => [item._id.toString(), item.count]))
  const contactCountMap = new Map(materialCounts.map((item) => [item._id.toString(), item.contactCount]))
  return items.map((item) => ({
    ...item.toSafeJSON(),
    materialCount: countMap.get(item._id.toString()) || 0,
    contactCount: contactCountMap.get(item._id.toString()) || 0
  }))
}

export async function createEmployment(userId, input) {
  assertDate(input.startedOn)
  if (input.endedOn) {
    assertDate(input.endedOn)
    if (input.endedOn < input.startedOn) throw createError(400, 'EMPLOYMENT_DATE_ORDER_INVALID', '离职日期不能早于入职日期')
  }
  validateAttendanceRule(input.attendanceRule)
  const employment = await Employment.create({ ...input, createdBy: userId })
  return employment.toSafeJSON()
}

export async function updateEmployment(id, userId, input) {
  const employment = await findOwnedEmployment(id, userId)
  const startedOn = input.startedOn ?? employment.startedOn
  const endedOn = input.endedOn ?? employment.endedOn
  assertDate(startedOn)
  if (endedOn) {
    assertDate(endedOn)
    if (endedOn < startedOn) throw createError(400, 'EMPLOYMENT_DATE_ORDER_INVALID', '离职日期不能早于入职日期')
  }
  const updateData = { ...input }
  if (input.attendanceRule) {
    updateData.attendanceRule = {
      ...(employment.attendanceRule?.toObject?.() || employment.attendanceRule || {}),
      ...input.attendanceRule
    }
    validateAttendanceRule(updateData.attendanceRule)
  }
  Object.assign(employment, updateData)
  await employment.save()
  return employment.toSafeJSON()
}

export async function deleteEmployment(id, userId) {
  const employment = await findOwnedEmployment(id, userId)
  const logs = await WorkLog.find({ employment: employment._id, createdBy: userId }).select('evidence.storedName evidence.mediaId')
  const reportCount = await WorkReport.countDocuments({ employment: employment._id, createdBy: userId })
  const materialCount = await WorkMaterial.countDocuments({ employment: employment._id, createdBy: userId })

  await WorkLog.deleteMany({ employment: employment._id, createdBy: userId })
  await WorkReport.deleteMany({ employment: employment._id, createdBy: userId })
  await WorkMaterial.deleteMany({ employment: employment._id, createdBy: userId })
  await employment.deleteOne()

  for (const log of logs) {
    for (const evidence of log.evidence || []) {
      if (evidence.mediaId) {
        await permanentlyDeleteWorkJournalMedia(evidence.mediaId, { _id: userId })
      } else if (evidence.storedName) {
        const filePath = resolveEvidencePath(evidence.storedName)
        await fs.promises.unlink(filePath).catch(() => {})
      }
    }
  }

  return { id: employment._id.toString(), deletedLogs: logs.length, deletedReports: reportCount, deletedMaterials: materialCount }
}

function materialContext(material, userId) {
  return { ownerId: userId, materialId: material._id, fieldKey: 'password' }
}

function materialSearchQuery(userId, employmentId, filters = {}) {
  const query = { createdBy: userId, employment: employmentId }
  if (['website', 'credential', 'contact', 'note'].includes(filters.type)) query.type = filters.type
  const keyword = String(filters.keyword || '').trim()
  if (keyword) {
    const regex = new RegExp(escapeRegExp(keyword), 'i')
    query.$or = ['title', 'url', 'username', 'contactRole', 'contactName', 'contactPhone', 'contactEmail', 'content', 'note']
      .map((field) => ({ [field]: regex }))
  }
  return query
}

export async function listWorkMaterials(userId, employmentId, filters = {}) {
  const employment = await findOwnedEmployment(employmentId, userId)
  const page = Math.max(1, parseInt(filters.page, 10) || 1)
  const pageSize = Math.min(100, Math.max(1, parseInt(filters.pageSize, 10) || 50))
  const query = materialSearchQuery(userId, employment._id, filters)
  const [items, total] = await Promise.all([
    WorkMaterial.find(query).sort({ isPinned: -1, updatedAt: -1 }).skip((page - 1) * pageSize).limit(pageSize),
    WorkMaterial.countDocuments(query)
  ])
  return { employment: employment.toSafeJSON(), items: items.map((item) => item.toSafeJSON()), total, page, pageSize }
}

export async function searchWorkMaterials(userId, filters = {}) {
  const keyword = String(filters.keyword || '').trim()
  const page = Math.max(1, parseInt(filters.page, 10) || 1)
  const pageSize = Math.min(100, Math.max(1, parseInt(filters.pageSize, 10) || 20))
  if (!keyword) return { items: [], total: 0, page, pageSize }

  const ownerId = new mongoose.Types.ObjectId(toId(userId))
  const regex = new RegExp(escapeRegExp(keyword), 'i')
  const materialFields = ['title', 'url', 'username', 'contactRole', 'contactName', 'contactPhone', 'contactEmail', 'content', 'note']
  const employmentFields = ['employmentRecord.company', 'employmentRecord.department', 'employmentRecord.position', 'employmentRecord.companyAddress', 'employmentRecord.workContent', 'employmentRecord.note']

  const [result] = await WorkMaterial.aggregate([
    { $match: { createdBy: ownerId } },
    {
      $lookup: {
        from: Employment.collection.name,
        localField: 'employment',
        foreignField: '_id',
        as: 'employmentRecord'
      }
    },
    { $unwind: '$employmentRecord' },
    { $match: { 'employmentRecord.createdBy': ownerId } },
    {
      $match: {
        $or: [...materialFields, ...employmentFields].map((field) => ({ [field]: regex }))
      }
    },
    { $sort: { isPinned: -1, updatedAt: -1, _id: 1 } },
    {
      $facet: {
        items: [
          { $skip: (page - 1) * pageSize },
          { $limit: pageSize },
          {
            $project: {
              _id: 1,
              employment: {
                id: '$employmentRecord._id',
                company: '$employmentRecord.company',
                department: '$employmentRecord.department',
                position: '$employmentRecord.position',
                startedOn: '$employmentRecord.startedOn',
                endedOn: '$employmentRecord.endedOn'
              },
              title: 1,
              type: 1,
              url: 1,
              username: 1,
              passwordConfigured: 1,
              contactRole: 1,
              contactName: 1,
              contactPhone: 1,
              contactEmail: 1,
              content: 1,
              note: 1,
              isPinned: 1,
              updatedAt: 1
            }
          }
        ],
        total: [{ $count: 'value' }],
        employmentMatches: [
          {
            $group: {
              _id: '$employmentRecord._id',
              company: { $first: '$employmentRecord.company' },
              department: { $first: '$employmentRecord.department' },
              position: { $first: '$employmentRecord.position' },
              startedOn: { $first: '$employmentRecord.startedOn' },
              endedOn: { $first: '$employmentRecord.endedOn' },
              matchedCount: { $sum: 1 },
              material: {
                $first: {
                  id: '$_id',
                  title: '$title',
                  type: '$type',
                  contactName: '$contactName'
                }
              }
            }
          },
          { $sort: { startedOn: -1, company: 1 } },
          {
            $project: {
              _id: 0,
              employment: {
                id: '$_id',
                company: '$company',
                department: '$department',
                position: '$position',
                startedOn: '$startedOn',
                endedOn: '$endedOn'
              },
              matchedCount: 1,
              material: 1
            }
          }
        ]
      }
    }
  ])

  return {
    items: (result?.items || []).map((item) => ({
      id: item._id.toString(),
      employment: { ...item.employment, id: item.employment.id.toString() },
      title: item.title,
      type: item.type,
      url: item.url || '',
      username: item.username || '',
      passwordConfigured: Boolean(item.passwordConfigured),
      contactRole: item.contactRole || '',
      contactName: item.contactName || '',
      contactPhone: item.contactPhone || '',
      contactEmail: item.contactEmail || '',
      content: item.content || '',
      note: item.note || '',
      isPinned: Boolean(item.isPinned),
      updatedAt: item.updatedAt
    })),
    total: Number(result?.total?.[0]?.value || 0),
    employmentMatches: (result?.employmentMatches || []).map((match) => ({
      employment: { ...match.employment, id: match.employment.id.toString() },
      matchedCount: match.matchedCount,
      material: { ...match.material, id: match.material.id.toString() }
    })),
    page,
    pageSize
  }
}

export async function migrateLegacyDepartureContact(userId, employmentId) {
  const employment = await findOwnedEmployment(employmentId, userId)
  const contact = {
    name: employment.departureContactName || '',
    phone: employment.departureContactPhone || '',
    email: employment.departureContactEmail || ''
  }
  if (!contact.name && !contact.phone && !contact.email) return { migrated: false, material: null }

  let material = await WorkMaterial.findOne({
    employment: employment._id,
    createdBy: userId,
    type: 'contact',
    isLegacyDepartureContact: true
  })
  if (!material) {
    try {
      material = await WorkMaterial.create({
        employment: employment._id,
        createdBy: userId,
        title: '历史离职联系人',
        type: 'contact',
        contactName: contact.name,
        contactPhone: contact.phone,
        contactEmail: contact.email,
        isLegacyDepartureContact: true
      })
    } catch (error) {
      if (error?.code !== 11000) throw error
      material = await WorkMaterial.findOne({
        employment: employment._id,
        createdBy: userId,
        type: 'contact',
        isLegacyDepartureContact: true
      })
      if (!material) throw error
    }
  }

  employment.departureContactName = ''
  employment.departureContactPhone = ''
  employment.departureContactEmail = ''
  await employment.save()
  return { migrated: true, material: material.toSafeJSON() }
}

export async function createWorkMaterial(userId, employmentId, input) {
  const employment = await findOwnedEmployment(employmentId, userId)
  const password = input.password || ''
  const data = { ...input, employment: employment._id, createdBy: userId, passwordConfigured: Boolean(password) }
  delete data.password
  const material = await WorkMaterial.create(data)
  if (password) {
    try {
      material.passwordCiphertext = encryptWorkMaterialField(password, materialContext(material, userId))
      await material.save()
    } catch (error) {
      await material.deleteOne()
      throw error
    }
  }
  return material.toSafeJSON()
}

export async function findOwnedWorkMaterial(id, userId, options = {}) {
  assertObjectId(id, 'WORK_MATERIAL_NOT_FOUND', '补充资料不存在')
  const query = WorkMaterial.findOne({ _id: id, createdBy: userId })
  if (options.includeSensitive) query.select('+passwordCiphertext')
  const material = await query
  if (!material) throw createError(404, 'WORK_MATERIAL_NOT_FOUND', '补充资料不存在')
  return material
}

export async function getWorkMaterial(id, userId) {
  return (await findOwnedWorkMaterial(id, userId)).toSafeJSON()
}

export async function revealWorkMaterialPassword(id, userId) {
  const material = await findOwnedWorkMaterial(id, userId, { includeSensitive: true })
  return { id: material._id.toString(), password: material.passwordCiphertext ? decryptWorkMaterialField(material.passwordCiphertext, materialContext(material, userId)) : '' }
}

export async function updateWorkMaterial(id, userId, input) {
  const material = await findOwnedWorkMaterial(id, userId, { includeSensitive: true })
  const hasPassword = Object.prototype.hasOwnProperty.call(input, 'password')
  const password = hasPassword ? input.password || '' : null
  const data = { ...input }
  delete data.password
  Object.assign(material, data)
  if (hasPassword) {
    material.passwordConfigured = Boolean(password)
    material.passwordCiphertext = password ? encryptWorkMaterialField(password, materialContext(material, userId)) : ''
  }
  await material.save()
  return material.toSafeJSON()
}

export async function deleteWorkMaterial(id, userId) {
  const material = await findOwnedWorkMaterial(id, userId)
  await material.deleteOne()
  return { id: material._id.toString() }
}

function buildWorkLogQuery(userId, filters = {}) {
  const query = {
    createdBy: userId,
    deletedAt: filters.trash === true || filters.trash === 'true' ? { $ne: null } : null
  }
  if (filters.employmentId) query.employment = filters.employmentId
  if (filters.status && ['draft', 'final'].includes(filters.status)) query.status = filters.status
  if (filters.from) query.workDate = { ...query.workDate, $gte: assertDate(filters.from) }
  if (filters.to) query.workDate = { ...query.workDate, $lte: assertDate(filters.to) }
  if (filters.from && filters.to && filters.from > filters.to) {
    throw createError(400, 'WORK_DATE_RANGE_INVALID', '结束日期不能早于开始日期')
  }

  const keyword = String(filters.keyword || '').trim()
  if (keyword) {
    const regex = new RegExp(escapeRegExp(keyword), 'i')
    query.$or = ['title', 'summary', 'accomplishments', 'blockers', 'nextPlan', 'contentMarkdown']
      .map((field) => ({ [field]: regex }))
  }
  return query
}

export async function listWorkLogs(userId, filters = {}) {
  if (filters.employmentId) await findOwnedEmployment(filters.employmentId, userId)
  const query = buildWorkLogQuery(userId, filters)
  const page = Math.max(1, parseInt(filters.page, 10) || 1)
  const pageSize = Math.min(100, Math.max(1, parseInt(filters.pageSize, 10) || 30))
  const [items, total] = await Promise.all([
    WorkLog.find(query).sort({ workDate: -1, updatedAt: -1 }).skip((page - 1) * pageSize).limit(pageSize),
    WorkLog.countDocuments(query)
  ])
  const employmentIds = [...new Set(items.map((item) => toId(item.employment)).filter(Boolean))]
  const employmentItems = await Employment.find({ _id: { $in: employmentIds }, createdBy: userId })
  const employmentMap = new Map(employmentItems.map((item) => [item._id.toString(), item]))
  return {
    items: items.map((item) => withAttendance(item, employmentMap.get(toId(item.employment)))),
    total,
    page,
    pageSize
  }
}

export async function getWorkLog(id, userId) {
  const log = await findOwnedWorkLog(id, userId, { includeDeleted: true })
  const employment = await findOwnedEmployment(log.employment, userId)
  return withAttendance(log, employment)
}

export async function createWorkLog(userId, input) {
  const employment = await findOwnedEmployment(input.employmentId, userId)
  assertDate(input.workDate)
  const status = input.status || 'draft'
  if (status === 'final' && !input.summary?.trim() && !input.accomplishments?.trim() && !input.contentMarkdown?.trim()) {
    throw createError(400, 'WORK_LOG_FINAL_CONTENT_REQUIRED', '请先补充工作内容，再定稿')
  }
  try {
    const log = await WorkLog.create({
      ...input,
      employment: input.employmentId,
      status,
      finalizedAt: status === 'final' ? new Date() : null,
      createdBy: userId
    })
    return withAttendance(log, employment)
  } catch (error) {
    if (error?.code === 11000) throw createError(409, 'WORK_LOG_DATE_EXISTS', '该工作经历在这一天已有日记')
    throw error
  }
}

function withAttendance(log, employment) {
  const data = log.toSafeJSON()
  const rule = normalizeAttendanceRule(employment?.attendanceRule, employment || {})
  data.attendance = calculateAttendance(log.workHours ?? 8, log.workDate, rule, employment || {})
  return data
}

function captureRevision(log) {
  if (log.status !== 'final') return
  log.revisions.push({
    version: log.version,
    title: log.title,
    summary: log.summary,
    accomplishments: log.accomplishments,
    workHours: log.workHours ?? 8,
    blockers: log.blockers,
    nextPlan: log.nextPlan,
    contentMarkdown: log.contentMarkdown,
    status: log.status,
    finalizedAt: log.finalizedAt,
    capturedAt: new Date()
  })
  if (log.revisions.length > MAX_REVISIONS) log.revisions.splice(0, log.revisions.length - MAX_REVISIONS)
}

export async function updateWorkLog(id, userId, input) {
  const log = await findOwnedWorkLog(id, userId)
  const changesContent = Object.keys(input).some((field) => field !== 'status')
  const wasFinal = log.status === 'final'
  if (input.status === 'final') {
    const finalContent = {
      title: input.title ?? log.title,
      summary: input.summary ?? log.summary,
      accomplishments: input.accomplishments ?? log.accomplishments,
      workHours: input.workHours ?? log.workHours ?? 8,
      contentMarkdown: input.contentMarkdown ?? log.contentMarkdown
    }
    if (!finalContent.summary?.trim() && !finalContent.accomplishments?.trim() && !finalContent.contentMarkdown?.trim()) {
      throw createError(400, 'WORK_LOG_FINAL_CONTENT_REQUIRED', '请先补充工作内容，再定稿')
    }
  }
  if (wasFinal && (changesContent || input.status === 'draft')) {
    captureRevision(log)
  }
  if (changesContent && (wasFinal || log.revisions.length > 0)) {
    log.version += 1
  }
  for (const [key, value] of Object.entries(input)) {
    if (key === 'status') continue
    log[key] = value
  }
  if (input.status === 'final' && log.status !== 'final') {
    log.finalizedAt = new Date()
  } else if (input.status === 'draft') {
    log.finalizedAt = null
  } else if (input.status === 'final' && log.status === 'final' && changesContent) {
    log.finalizedAt = new Date()
  }
  if (input.status) log.status = input.status
  await log.save()
  const employment = await findOwnedEmployment(log.employment, userId)
  return withAttendance(log, employment)
}

function detectImageMime(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg'
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (buffer.length >= 6 && ['GIF87a', 'GIF89a'].includes(buffer.toString('ascii', 0, 6))) return 'image/gif'
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  return ''
}

function resolveEvidencePath(storedName) {
  return resolvePrivateWorkJournalPath(storedName)
}

export async function addWorkEvidence(logId, userId, file) {
  const log = await findOwnedWorkLog(logId, userId)
  if (!file?.buffer?.length) throw createError(400, 'WORK_EVIDENCE_REQUIRED', '请选择要上传的图片')
  if (log.evidence.length >= 20) throw createError(400, 'WORK_EVIDENCE_COUNT_LIMIT', '一篇工作日记最多添加 20 张图片')

  const mimeType = detectImageMime(file.buffer)
  const originalName = decodeUploadFilename(file.originalname).slice(0, 180)
  const extension = path.extname(originalName).toLowerCase()
  if (!mimeType || !MIME_EXTENSIONS[mimeType]?.includes(extension) || (file.mimetype && file.mimetype !== mimeType)) {
    throw createError(400, 'WORK_EVIDENCE_TYPE_INVALID', '凭证仅支持真实格式匹配的 JPG、PNG、GIF 或 WEBP 图片')
  }

  const media = await createResource(file, userId, { scene: 'work-journal-evidence', targetId: logId, workJournalLog: log._id })
  const evidence = { originalName: media.originalName, storedName: '', mediaId: media._id, mimeType: media.mimeType, size: media.size, sha256: media.sha256, uploadedAt: new Date() }
  log.evidence.push(evidence)
  const savedEvidence = log.evidence[log.evidence.length - 1]
  media.workJournalEvidence = savedEvidence._id
  try {
    await saveResourceBindings({ targetType: 'work-log', targetId: log._id, field: `evidence:${savedEvidence._id}`, ownerId: userId, mediaIds: [media._id] }, async () => {
      await media.save()
      await log.save()
    })
  } catch (error) {
    log.evidence.pull(savedEvidence._id)
    throw error
  }
  return {
    id: savedEvidence._id.toString(),
    mediaId: media._id.toString(),
    originalName: savedEvidence.originalName,
    mimeType: savedEvidence.mimeType,
    size: savedEvidence.size,
    sha256: savedEvidence.sha256,
    uploadedAt: savedEvidence.uploadedAt
  }
}

export async function getWorkEvidence(logId, evidenceId, userId, options = {}) {
  const log = await findOwnedWorkLog(logId, userId, { includeDeleted: options.includeDeleted })
  const evidence = log.evidence.id(evidenceId)
  if (!evidence) throw createError(404, 'WORK_EVIDENCE_NOT_FOUND', '凭证不存在')
  if (evidence.mediaId) {
    const media = await Media.findOne({ _id: evidence.mediaId, uploader: userId })
    if (!media) throw createError(404, 'WORK_EVIDENCE_NOT_FOUND', '凭证不存在')
    const filePath = await resolveResourcePath(media)
    if (!media.storageKey) resolvePrivateWorkJournalUploadPath(filePath)
    const contents = await fs.promises.readFile(filePath).catch(() => null)
    if (!contents) throw createError(404, 'WORK_EVIDENCE_FILE_MISSING', '凭证文件不存在')
    if (crypto.createHash('sha256').update(contents).digest('hex') !== evidence.sha256) {
      throw createError(409, 'WORK_EVIDENCE_INTEGRITY_FAILED', `凭证「${evidence.originalName}」完整性校验失败`)
    }
    return { filePath, contents, evidence: evidence.toObject() }
  }

  const filePath = resolveEvidencePath(evidence.storedName)
  const contents = await fs.promises.readFile(filePath).catch(() => null)
  if (!contents) throw createError(404, 'WORK_EVIDENCE_FILE_MISSING', '凭证文件不存在')
  if (crypto.createHash('sha256').update(contents).digest('hex') !== evidence.sha256) {
    throw createError(409, 'WORK_EVIDENCE_INTEGRITY_FAILED', `凭证「${evidence.originalName}」完整性校验失败`)
  }
  return { filePath, contents, evidence: evidence.toObject() }
}

export async function getWorkJournalMediaContent(mediaId, actor, options = {}) {
  assertObjectId(mediaId, 'MEDIA_NOT_FOUND', '媒体文件不存在')
  const media = await Media.findById(mediaId)
  if (!media || media.deletedAt || media.accessScope !== 'private' || media.category !== '工作日志') {
    throw createError(404, 'MEDIA_NOT_FOUND', '媒体文件不存在')
  }
  const actorId = toId(actor)
  if (!options.canManageAll && media.uploader.toString() !== actorId) {
    throw createError(404, 'MEDIA_NOT_FOUND', '媒体文件不存在')
  }
  const filePath = await resolveResourcePath(media)
  if (!media.storageKey) resolvePrivateWorkJournalUploadPath(filePath)
  const contents = await fs.promises.readFile(filePath).catch(() => null)
  if (!contents) throw createError(404, 'MEDIA_FILE_MISSING', '媒体文件不存在')
  if (media.sha256 && crypto.createHash('sha256').update(contents).digest('hex') !== media.sha256) {
    throw createError(409, 'WORK_EVIDENCE_INTEGRITY_FAILED', `凭证「${media.originalName}」完整性校验失败`)
  }
  return { contents, media }
}

export async function deleteWorkEvidence(logId, evidenceId, userId, options = {}) {
  const log = await findOwnedWorkLog(logId, userId, { includeDeleted: options.includeDeleted })
  const evidence = log.evidence.id(evidenceId)
  if (!evidence) throw createError(404, 'WORK_EVIDENCE_NOT_FOUND', '凭证不存在')
  log.evidence.pull(evidenceId)
  await log.save()
  if (evidence.mediaId) {
    await permanentlyDeleteWorkJournalMedia(evidence.mediaId, { _id: userId })
  } else if (evidence.storedName) {
    const filePath = resolveEvidencePath(evidence.storedName)
    await fs.promises.unlink(filePath).catch(() => {})
  }
  return { deleted: true }
}

export async function deleteWorkLog(id, userId) {
  const log = await findOwnedWorkLog(id, userId)
  log.deletedAt = new Date()
  await log.save()
  await Media.updateMany(
    { _id: { $in: log.evidence.map((item) => item.mediaId).filter(Boolean) }, uploader: userId, deletedAt: null },
    { $set: { deletedAt: log.deletedAt, deletedBy: userId } }
  )
  return { id: log._id.toString(), deleted: true, deletedAt: log.deletedAt }
}

export async function permanentlyDeleteWorkLog(id, userId) {
  const log = await findOwnedWorkLog(id, userId, { includeDeleted: true })
  for (const item of log.evidence || []) {
    if (item.mediaId) {
      await permanentlyDeleteWorkJournalMedia(item.mediaId, { _id: userId })
    } else if (item.storedName) {
      const filePath = resolveEvidencePath(item.storedName)
      await fs.promises.unlink(filePath).catch(() => {})
    }
  }
  await log.deleteOne()
  return { id: log._id.toString(), deleted: true, permanent: true }
}

export async function restoreWorkLog(id, userId) {
  const log = await findOwnedWorkLog(id, userId, { includeDeleted: true })
  if (!log.deletedAt) return log.toSafeJSON()
  log.deletedAt = null
  await log.save()
  await Media.updateMany(
    { _id: { $in: log.evidence.map((item) => item.mediaId).filter(Boolean) }, uploader: userId, deletedAt: { $ne: null } },
    { $set: { deletedAt: null, deletedBy: null } }
  )
  return log.toSafeJSON()
}

function shiftDate(value, days) {
  const date = new Date(`${value}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function getReportRange(period, anchorDate) {
  assertDate(anchorDate)
  if (period === 'month') {
    const monthStart = `${anchorDate.slice(0, 7)}-01`
    const [year, month] = anchorDate.split('-').map(Number)
    return { from: monthStart, to: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10) }
  }
  if (period !== 'week') throw createError(400, 'WORK_REPORT_PERIOD_INVALID', '汇总周期仅支持周或月')
  const weekday = new Date(`${anchorDate}T00:00:00.000Z`).getUTCDay()
  const offsetFromMonday = (weekday + 6) % 7
  const from = shiftDate(anchorDate, -offsetFromMonday)
  return { from, to: shiftDate(from, 6) }
}

export async function getWorkReport(userId, filters = {}) {
  const employment = await findOwnedEmployment(filters.employmentId, userId)
  const { from, to } = getReportRange(filters.period, filters.date)
  const logs = await WorkLog.find({ createdBy: userId, employment: filters.employmentId, deletedAt: null, workDate: { $gte: from, $lte: to } })
    .sort({ workDate: 1 })
  return {
    period: filters.period,
    from,
    to,
    employmentId: filters.employmentId,
    items: logs.map((item) => withAttendance(item, employment))
  }
}

export async function getAttendanceSummary(userId, filters = {}) {
  const employment = await findOwnedEmployment(filters.employmentId, userId)
  const period = filters.period || 'week'
  const { from, to } = getReportRange(period, filters.date || getBusinessDate())
  const logs = await WorkLog.find({
    createdBy: userId,
    employment: employment._id,
    deletedAt: null,
    workDate: { $gte: from, $lte: to }
  }).sort({ workDate: 1, updatedAt: 1 })
  const items = logs.map((item) => withAttendance(item, employment))
  const totals = items.reduce((result, item) => {
    result.totalMinutes += item.attendance.totalMinutes
    result.normalMinutes += item.attendance.normalMinutes
    result.overtimeMinutes += item.attendance.overtimeMinutes
    const target = item.status === 'final' ? result.confirmed : result.draft
    target.totalMinutes += item.attendance.totalMinutes
    target.normalMinutes += item.attendance.normalMinutes
    target.overtimeMinutes += item.attendance.overtimeMinutes
    return result
  }, {
    totalMinutes: 0,
    normalMinutes: 0,
    overtimeMinutes: 0,
    confirmed: { totalMinutes: 0, normalMinutes: 0, overtimeMinutes: 0 },
    draft: { totalMinutes: 0, normalMinutes: 0, overtimeMinutes: 0 }
  })
  const normalizedRule = normalizeAttendanceRule(employment.attendanceRule, employment)
  const targetMinutes = normalizedRule.weeklyOvertimeTargetMinutes
  const summaryTarget = period === 'week'
    ? {
        targetMinutes,
        remainingMinutes: Math.max(targetMinutes - totals.overtimeMinutes, 0),
        excessMinutes: Math.max(totals.overtimeMinutes - targetMinutes, 0)
      }
    : {}
  return {
    employment: employment.toSafeJSON(),
    period,
    from,
    to,
    ruleConfigured: isAttendanceRuleConfigured(normalizedRule, employment),
    ...totals,
    ...summaryTarget,
    items
  }
}

function renderWorkReport(period, range, logs, employment) {
  const attendanceItems = logs.map((log) => withAttendance(log, employment))
  const attendanceTotals = attendanceItems.reduce((result, item) => {
    result.totalMinutes += item.attendance.totalMinutes
    result.normalMinutes += item.attendance.normalMinutes
    result.overtimeMinutes += item.attendance.overtimeMinutes
    return result
  }, { totalMinutes: 0, normalMinutes: 0, overtimeMinutes: 0 })
  const lines = [
    `# ${period === 'week' ? '周报' : '月报'}草稿`,
    '',
    `${range.from} 至 ${range.to}`,
    '',
    '## 工时统计',
    '',
    `- 总工作时长：${formatAttendanceMinutes(attendanceTotals.totalMinutes)}`,
    `- 正常工作时长：${formatAttendanceMinutes(attendanceTotals.normalMinutes)}`,
    `- 加班时长：${formatAttendanceMinutes(attendanceTotals.overtimeMinutes)}`,
    ''
  ]

  const groupedSections = [
    { heading: '本期成果', field: 'accomplishments', emptyText: '暂无成果记录' },
    { heading: '阻塞与风险', field: 'blockers', emptyText: '暂无阻塞或风险记录' },
    { heading: '下期计划', field: 'nextPlan', emptyText: '暂无后续计划' }
  ]

  for (const section of groupedSections) {
    const entries = logs.filter((log) => log[section.field]?.trim())
    lines.push(`## ${section.heading}`, '')
    if (!entries.length) {
      lines.push(section.emptyText, '')
      continue
    }
    for (const log of entries) {
      const draftLabel = log.status === 'final' ? '' : '（草稿）'
      lines.push(`### ${log.workDate} · ${log.title}${draftLabel}`, '', log[section.field].trim(), '')
    }
  }

  lines.push('## 每日记录', '')
  logs.forEach((log) => {
    const statusLabel = log.status === 'final' ? '已定稿' : '草稿'
    lines.push(`### ${log.workDate} · ${log.title}（${statusLabel}）`, '')
    if (log.summary) lines.push(`> ${log.summary}`, '')
    if (log.contentMarkdown) lines.push('### 补充记录', '', log.contentMarkdown, '')
  })

  return lines.join('\n')
}

function composeWorkReportContent(sourceContentMarkdown, manualSupplement = '') {
  return [sourceContentMarkdown.trim(), '## 手动补充', '', manualSupplement.trim()].filter(Boolean).join('\n\n')
}

function extractManualSupplement(report) {
  const content = String(report.contentMarkdown || '')
  // 日报原文也可能包含同名标题，优先从上次自动生成内容之后识别分隔线。
  const source = report.sourceContentMarkdown?.trim()
  const offset = source && content.startsWith(source) ? source.length : 0
  const marker = /(?:^|\n)## 手动补充[ \t]*(?:\r?\n|$)/i.exec(content.slice(offset))
  if (marker) return content.slice(offset + marker.index + marker[0].length).trim()
  // 用户移除了模板分隔标题或正在编辑旧报告时，保留整篇原文供刷新后核对。
  return content.trim()
}

function workReportTitle(period, range) {
  return `${period === 'week' ? '周报' : '月报'} ${range.from} 至 ${range.to}`
}

async function findOwnedWorkReport(id, userId) {
  assertObjectId(id, 'WORK_REPORT_NOT_FOUND', '汇总记录不存在')
  const report = await WorkReport.findOne({ _id: id, createdBy: userId }).populate('employment', 'company position')
  if (!report) throw createError(404, 'WORK_REPORT_NOT_FOUND', '汇总记录不存在')
  return report
}

export async function listWorkReports(userId, filters = {}) {
  const query = { createdBy: userId }
  if (filters.employmentId) {
    await findOwnedEmployment(filters.employmentId, userId)
    query.employment = filters.employmentId
  }
  if (['week', 'month'].includes(filters.period)) query.period = filters.period
  if (['draft', 'final'].includes(filters.status)) query.status = filters.status

  const keyword = String(filters.keyword || '').trim()
  if (keyword) query.title = new RegExp(escapeRegExp(keyword), 'i')
  const page = Math.max(1, parseInt(filters.page, 10) || 1)
  const pageSize = Math.min(100, Math.max(1, parseInt(filters.pageSize, 10) || 30))
  const [items, total] = await Promise.all([
    WorkReport.find(query)
      .populate('employment', 'company position')
      .sort({ fromDate: -1, updatedAt: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize),
    WorkReport.countDocuments(query)
  ])
  return { items: await attachReportSourceStatus(userId, items), total, page, pageSize }
}

async function findReportSourceLogs(userId, employmentId, range, includeDrafts = true) {
  const query = {
    createdBy: userId,
    employment: employmentId,
    deletedAt: null,
    workDate: { $gte: range.from, $lte: range.to }
  }
  if (!includeDrafts) query.status = 'final'
  return WorkLog.find(query).sort({ workDate: 1 })
}

function createSourceLogSnapshots(logs) {
  return logs.map((log) => ({ logId: log._id, version: log.version || 1, updatedAt: log.updatedAt }))
}

function compareReportSources(report, logs) {
  const sourceIds = new Set((report.sourceLogIds || []).map(toId))
  const currentLogs = logs.filter((log) => (
    toId(log.employment) === toId(report.employment) &&
    log.workDate >= report.fromDate &&
    log.workDate <= report.toDate &&
    (report.includesDrafts !== false || log.status === 'final')
  ))
  const currentIds = new Set(currentLogs.map((log) => toId(log._id)))
  const snapshots = new Map((report.sourceLogSnapshots || []).map((item) => [toId(item.logId), item]))
  const added = currentLogs.filter((log) => !sourceIds.has(toId(log._id))).length
  const removed = [...sourceIds].filter((id) => !currentIds.has(id)).length
  const changed = currentLogs.filter((log) => {
    const snapshot = snapshots.get(toId(log._id))
    if (!sourceIds.has(toId(log._id)) || !snapshot) return false
    return (snapshot.version || 1) !== (log.version || 1) || new Date(snapshot.updatedAt).getTime() !== new Date(log.updatedAt).getTime()
  }).length
  const missingSnapshots = !report.sourceContentMarkdown || [...sourceIds].some((id) => !snapshots.has(id))
  const hasChanges = added > 0 || removed > 0 || changed > 0
  return {
    sourceStatus: hasChanges ? 'changed' : missingSnapshots ? 'untracked' : 'current',
    sourceChanges: { added, changed, removed }
  }
}

async function attachReportSourceStatus(userId, reports) {
  if (!reports.length) return []
  const sourceRanges = reports.map((report) => ({
    employment: toId(report.employment),
    workDate: { $gte: report.fromDate, $lte: report.toDate }
  }))
  const logs = await WorkLog.find({
    createdBy: userId,
    deletedAt: null,
    $or: sourceRanges
  }).select('_id employment workDate status version updatedAt')

  return reports.map((report) => ({
    ...report.toSafeJSON(),
    ...compareReportSources(report, logs)
  }))
}

async function reportWithSourceStatus(userId, report, extra = {}) {
  const [data] = await attachReportSourceStatus(userId, [report])
  return { ...data, ...extra }
}

export async function createWorkReport(userId, input) {
  const employment = await findOwnedEmployment(input.employmentId, userId)
  const range = getReportRange(input.period, input.date)
  const existing = await WorkReport.findOne({
    createdBy: userId,
    employment: input.employmentId,
    period: input.period,
    fromDate: range.from,
    toDate: range.to
  }).populate('employment', 'company position')
  if (existing) return reportWithSourceStatus(userId, existing, { reusedExisting: true })

  const includeDrafts = input.includeDrafts !== false
  const logs = await findReportSourceLogs(userId, input.employmentId, range, includeDrafts)
  if (!logs.length && !input.contentMarkdown?.trim()) {
    throw createError(400, 'WORK_REPORT_SOURCE_REQUIRED', '所选周期没有日报记录，请添加日报后再生成汇总')
  }

  try {
    const sourceContentMarkdown = renderWorkReport(input.period, range, logs, employment)
    const report = await WorkReport.create({
      employment: input.employmentId,
      period: input.period,
      fromDate: range.from,
      toDate: range.to,
      title: input.title?.trim() || workReportTitle(input.period, range),
      contentMarkdown: input.contentMarkdown ?? composeWorkReportContent(sourceContentMarkdown),
      sourceContentMarkdown,
      sourceLogIds: logs.map((log) => log._id),
      sourceLogSnapshots: createSourceLogSnapshots(logs),
      includesDrafts: includeDrafts,
      status: 'draft',
      createdBy: userId
    })
    await report.populate('employment', 'company position')
    return reportWithSourceStatus(userId, report)
  } catch (error) {
    if (error?.code === 11000) {
      const racedReport = await WorkReport.findOne({
        createdBy: userId,
        employment: input.employmentId,
        period: input.period,
        fromDate: range.from,
        toDate: range.to
      }).populate('employment', 'company position')
      if (racedReport) return reportWithSourceStatus(userId, racedReport, { reusedExisting: true })
    }
    throw error
  }
}

function checkReportVersion(report, input) {
  if (input.version !== undefined && input.version !== (report.__v || 0)) {
    throw createError(409, 'REPORT_CONFLICT', '报告已在其他窗口更新，请核对后再提交')
  }
}

/**
 * 更新报告来源，同时保留正在编辑的标题与手动章节。
 * @param {string} id 报告编号
 * @param {object} userId 认证用户编号
 * @param {object} input 可选的当前编辑快照和版本
 * @returns {Promise<object>} 新草稿，定稿或旧版本拒绝写入。
 */
export async function refreshWorkReportSources(id, userId, input = {}) {
  const report = await findOwnedWorkReport(id, userId)
  if (report.status === 'final') {
    throw createError(409, 'WORK_REPORT_FINALIZED', '请先将已定稿报告重新打开为草稿，再更新日报来源')
  }
  const employment = await findOwnedEmployment(toId(report.employment), userId)
  const range = { from: report.fromDate, to: report.toDate }
  const logs = await findReportSourceLogs(userId, toId(report.employment), range, report.includesDrafts !== false)
  const sourceContentMarkdown = renderWorkReport(report.period, range, logs, employment)
  checkReportVersion(report, input)
  if (input.title !== undefined) report.title = input.title
  if (input.contentMarkdown !== undefined) report.contentMarkdown = input.contentMarkdown
  const manualSupplement = input.contentMarkdown === undefined && report.manualSupplement != null
    ? report.manualSupplement : extractManualSupplement(report)
  report.manualSupplement = manualSupplement

  report.sourceContentMarkdown = sourceContentMarkdown
  report.contentMarkdown = composeWorkReportContent(sourceContentMarkdown, manualSupplement)
  report.sourceLogIds = logs.map((log) => log._id)
  report.sourceLogSnapshots = createSourceLogSnapshots(logs)
  await report.save()
  return reportWithSourceStatus(userId, report)
}

export async function updateWorkReport(id, userId, input) {
  const report = await findOwnedWorkReport(id, userId)
  checkReportVersion(report, input)
  if (input.status === 'final' && !(input.contentMarkdown ?? report.contentMarkdown).trim()) {
    throw createError(400, 'WORK_REPORT_FINAL_CONTENT_REQUIRED', '请先填写汇总内容，再定稿')
  }
  if (input.title !== undefined) report.title = input.title
  if (input.contentMarkdown !== undefined) {
    report.contentMarkdown = input.contentMarkdown
    report.manualSupplement = extractManualSupplement(report)
  }
  if (input.status !== undefined) {
    report.status = input.status
    report.finalizedAt = input.status === 'final' ? new Date() : null
  }
  await report.save()
  return reportWithSourceStatus(userId, report)
}

export async function deleteWorkReport(id, userId) {
  const report = await findOwnedWorkReport(id, userId)
  await report.deleteOne()
  return { id: report._id.toString(), deleted: true }
}

export async function getWorkJournalExport(userId, filters = {}) {
  const employment = await findOwnedEmployment(filters.employmentId, userId)
  const query = buildWorkLogQuery(userId, filters)
  const count = await WorkLog.countDocuments(query)
  if (count > 1000) throw createError(400, 'WORK_EXPORT_LIMIT', '單次最多匯出 1000 篇日記，請縮小日期範圍')
  const logs = await WorkLog.find(query).sort({ workDate: 1, createdAt: 1 })
  const exportLogs = await Promise.all(logs.map(async (log) => ({
    log: log.toSafeJSON(),
    evidence: await Promise.all(log.evidence.map(async (item) => {
      const { filePath, contents } = await getWorkEvidence(log._id, item._id, userId)
        .catch(() => ({ filePath: '', contents: null }))
      if (!contents) {
        throw createError(409, 'WORK_EVIDENCE_INTEGRITY_FAILED', `凭证「${item.originalName}」缺失或完整性校验失败`)
      }
      return {
        filePath,
        archiveName: `${item._id}-${path.basename(item.originalName)}`,
        sha256: item.sha256,
        originalName: item.originalName
      }
    }))
  })))
  return {
    employment,
    logs: exportLogs
  }
}
