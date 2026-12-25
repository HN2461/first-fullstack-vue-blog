import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import mongoose from 'mongoose'
import { env } from '#config/env'
import { getMonitorPolicy } from './monitorPolicy.service.js'
import { getRecentRequestMetrics } from '#middlewares/requestMetrics.js'
import { getMediaStorageUsage } from '#modules/media/services/mediaStorage.service.js'

const execFileAsync = promisify(execFile)
const packageJson = JSON.parse(fs.readFileSync(path.join(env.rootDir, 'package.json'), 'utf8'))
const serviceStartedAt = Date.now()
const cpuSnapshot = createCpuSnapshot()

function createCpuSnapshot() {
  const cpus = os.cpus()

  return {
    idle: cpus.reduce((sum, cpu) => sum + cpu.times.idle, 0),
    total: cpus.reduce((sum, cpu) => {
      return sum + Object.values(cpu.times).reduce((innerSum, time) => innerSum + time, 0)
    }, 0)
  }
}

function readCpuUsagePercent() {
  const previous = { ...cpuSnapshot }
  const next = createCpuSnapshot()
  cpuSnapshot.idle = next.idle
  cpuSnapshot.total = next.total

  const idleDelta = next.idle - previous.idle
  const totalDelta = next.total - previous.total
  if (totalDelta <= 0) {
    return 0
  }

  return (1 - idleDelta / totalDelta) * 100
}

function toPercent(used, total) {
  if (!Number.isFinite(used) || !Number.isFinite(total) || total <= 0) {
    return 0
  }

  return (used / total) * 100
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return 0
  }

  return bytes
}

async function getUploadsHealth() {
  const uploadsPath = path.resolve(env.rootDir, env.uploadDir)
  const pathLabel = env.uploadDir || 'uploads'
  let exists = false
  let writable = false
  let size = 0

  try {
    const stats = await fs.promises.stat(uploadsPath)
    exists = stats.isDirectory()

    if (!exists) {
      return {
        status: 'down',
        exists,
        writable,
        size,
        pathLabel,
        message: '上传路径存在但不是目录'
      }
    }

    try {
      await fs.promises.access(uploadsPath, fs.constants.W_OK)
      writable = true
    } catch {
      writable = false
    }

    const usage = await getMediaStorageUsage()
    const uploadArea = usage.areas.find((area) => area.label === '公开上传目录')
    size = uploadArea?.bytes || 0
    if (uploadArea?.status === 'unavailable') {
      return {
        status: 'degraded',
        exists,
        writable,
        size,
        pathLabel,
        message: '上传目录无法完整读取'
      }
    }

    return {
      status: writable ? 'up' : 'degraded',
      exists,
      writable,
      size: formatBytes(size),
      pathLabel,
      message: writable ? '上传目录可用' : '上传目录不可写'
    }
  } catch (error) {
    if (error.code === 'ENOENT') {
      return {
        status: 'down',
        exists,
        writable,
        size,
        pathLabel,
        message: '上传目录不存在'
      }
    }

    return {
      status: 'down',
      exists,
      writable,
      size,
      pathLabel,
      message: '上传目录检查失败'
    }
  }
}

async function getDiskUsage() {
  if (process.platform === 'win32') {
    const script = [
      '$drive = Get-PSDrive -Name ((Get-Location).Path.Substring(0,1))',
      'if (-not $drive) { throw \'Drive not found\' }',
      '@{ total = [double]($drive.Used + $drive.Free); used = [double]$drive.Used; free = [double]$drive.Free } | ConvertTo-Json -Compress'
    ].join('; ')

    const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-Command', script], {
      timeout: 3000
    })
    const parsed = JSON.parse(stdout.trim())
    return {
      total: parsed.total,
      used: parsed.used,
      free: parsed.free
    }
  }

  const { stdout } = await execFileAsync('df', ['-kP', env.rootDir], { timeout: 3000 })
  const lines = stdout.trim().split(/\r?\n/)
  const target = lines.at(-1)?.trim().split(/\s+/)

  if (!target || target.length < 6) {
    throw new Error('DISK_USAGE_PARSE_FAILED')
  }

  const total = Number(target[1]) * 1024
  const used = Number(target[2]) * 1024
  const free = Number(target[3]) * 1024

  return { total, used, free }
}

async function getDatabaseHealth() {
  const startedAt = Date.now()
  const readyState = mongoose.connection.readyState
  const stateMap = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting'
  }

  if (readyState !== 1) {
    return {
      status: readyState === 2 ? 'degraded' : 'down',
      readyState,
      readyStateLabel: stateMap[readyState] || 'unknown',
      responseMs: Date.now() - startedAt
    }
  }

  try {
    await mongoose.connection.db.admin().ping()
    return {
      status: 'up',
      readyState,
      readyStateLabel: stateMap[readyState] || 'unknown',
      responseMs: Date.now() - startedAt
    }
  } catch (error) {
    return {
      status: 'down',
      readyState,
      readyStateLabel: stateMap[readyState] || 'unknown',
      responseMs: Date.now() - startedAt,
      message: error.message
    }
  }
}

function buildAlerts({ system, database, requests, uploads }, thresholds) {
  const alerts = []

  if (system.cpu.usagePercent >= thresholds.cpu) {
    alerts.push({
      level: 'warning',
      title: 'CPU 使用率偏高',
      description: `当前 CPU 使用率达到告警阈值 ${thresholds.cpu}%。`,
      suggestion: '检查是否存在异常请求峰值、批量任务或服务器上其他高占用进程。'
    })
  }
  if (system.memory.usagePercent >= thresholds.memory) {
    alerts.push({
      level: 'warning',
      title: '系统内存占用偏高',
      description: `系统内存占用达到告警阈值 ${thresholds.memory}%。`,
      suggestion: '检查 Node 进程 RSS、MongoDB、日志进程或其他服务是否持续占用内存。'
    })
  }
  if (system.disk.usagePercent >= thresholds.disk) {
    alerts.push({
      level: 'warning',
      title: '磁盘空间偏紧张',
      description: `磁盘使用率达到告警阈值 ${thresholds.disk}%，建议尽快清理。`,
      suggestion: '优先检查 uploads、logs、备份文件和历史发布包是否占用过大。'
    })
  }
  if (database.status !== 'up') {
    alerts.push({
      level: 'error',
      title: '数据库连接异常',
      description: 'MongoDB 当前未处于健康连接状态。',
      suggestion: '检查 MongoDB 服务状态、连接串、账号权限以及服务器网络连通性。'
    })
  }
  if (database.responseMs >= thresholds.databaseMs) {
    alerts.push({
      level: 'warning',
      title: '数据库响应较慢',
      description: `MongoDB 响应时间达到告警阈值 ${thresholds.databaseMs}ms。`,
      suggestion: '检查数据库负载、服务器网络延迟，以及近期是否有慢查询或批量任务。'
    })
  }
  if (requests.status5xx >= thresholds.errors) {
    alerts.push({
      level: 'error',
      title: '近期存在服务错误',
      description: `最近 ${requests.windowMinutes} 分钟内出现 ${requests.status5xx} 次 5xx 请求。`,
      suggestion: '查看最近 5xx 请求详情，结合请求 ID 检查后端日志、数据库连接和最近发布变更。'
    })
  }
  if (requests.slowRequests >= thresholds.slowRequests) {
    alerts.push({
      level: 'warning',
      title: '近期存在慢请求',
      description: `最近 ${requests.windowMinutes} 分钟内出现 ${requests.slowRequests} 次慢请求。`,
      suggestion: '查看慢请求明细，优先检查数据库查询条件、索引、文件操作和服务器负载。'
    })
  }
  if (uploads?.status && uploads.status !== 'up') {
    alerts.push({
      level: uploads.status === 'down' ? 'error' : 'warning',
      title: '上传目录异常',
      description: uploads.message || '上传目录当前不可用。',
      suggestion: '检查 uploads 目录是否存在、服务器进程是否有写入权限，以及磁盘空间是否充足。'
    })
  }

  return alerts
}

export async function getMonitorOverview() {
  const totalMemory = os.totalmem()
  const freeMemory = os.freemem()
  const usedMemory = totalMemory - freeMemory
  const nodeMemory = process.memoryUsage()
  const [policy, disk, database, uploads] = await Promise.all([
    getMonitorPolicy(),
    getDiskUsage().catch(() => ({ total: 0, used: 0, free: 0 })),
    getDatabaseHealth(),
    getUploadsHealth()
  ])
  const requests = getRecentRequestMetrics(policy.thresholds.slowRequestMs)
  const uptimeSeconds = process.uptime()
  const systemUptimeSeconds = os.uptime()

  const system = {
    hostname: os.hostname(),
    platform: process.platform,
    arch: process.arch,
    nodeVersion: process.version,
    environment: env.nodeEnv,
    serviceVersion: packageJson.version,
    serviceStartedAt: new Date(serviceStartedAt).toISOString(),
    uptimeSeconds,
    systemUptimeSeconds,
    cpu: {
      cores: os.cpus().length,
      loadAverage: os.loadavg(),
      usagePercent: readCpuUsagePercent()
    },
    memory: {
      total: formatBytes(totalMemory),
      used: formatBytes(usedMemory),
      free: formatBytes(freeMemory),
      usagePercent: toPercent(usedMemory, totalMemory)
    },
    disk: {
      total: formatBytes(disk.total),
      used: formatBytes(disk.used),
      free: formatBytes(disk.free),
      usagePercent: toPercent(disk.used, disk.total)
    },
    nodeProcess: {
      rss: formatBytes(nodeMemory.rss),
      heapTotal: formatBytes(nodeMemory.heapTotal),
      heapUsed: formatBytes(nodeMemory.heapUsed),
      external: formatBytes(nodeMemory.external)
    }
  }

  const service = {
    api: {
      status: 'up',
      responseMs: requests.lastRequestAt ? Math.max(1, Math.round(requests.avgResponseMs)) : 0
    },
    database
  }

  return {
    generatedAt: new Date().toISOString(),
    system,
    service,
    requests,
    storage: {
      uploads
    },
    policy,
    alerts: buildAlerts({ system, database, requests, uploads }, policy.thresholds)
  }
}
