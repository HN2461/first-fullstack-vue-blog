import mongoose from 'mongoose'
import { ARTICLE_STATUS } from '#constants/domain'

const articleSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    summary: {
      type: String,
      default: '',
      maxlength: 300
    },
    contentMarkdown: {
      type: String,
      default: ''
    },
    contentMode: {
      type: String,
      enum: ['markdown', 'document'],
      default: 'markdown',
      index: true
    },
    document: {
      originalMediaId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Media',
        default: null
      },
      originalName: {
        type: String,
        default: '',
        trim: true
      },
      originalUrl: {
        type: String,
        default: '',
        trim: true
      },
      mimeType: {
        type: String,
        default: '',
        trim: true
      },
      previewMediaId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Media',
        default: null
      },
      previewUrl: {
        type: String,
        default: '',
        trim: true
      },
      previewMimeType: {
        type: String,
        default: '',
        trim: true
      },
      extractedText: {
        type: String,
        default: ''
      },
      conversionStatus: {
        type: String,
        enum: ['pending', 'processing', 'ready', 'failed'],
        default: 'pending'
      },
      conversionMessage: {
        type: String,
        default: '',
        maxlength: 500
      },
      convertedAt: {
        type: Date,
        default: null
      }
    },
    cover: {
      type: String,
      default: ''
    },
    resources: [{
      mediaId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Media',
        default: null
      },
      name: {
        type: String,
        default: '',
        trim: true,
        maxlength: 120
      },
      url: {
        type: String,
        default: '',
        trim: true
      },
      kind: {
        type: String,
        enum: ['image', 'attachment'],
        default: 'attachment'
      },
      description: {
        type: String,
        default: '',
        trim: true,
        maxlength: 240
      },
      fileSize: {
        type: Number,
        default: 0
      },
      mimeType: {
        type: String,
        default: '',
        trim: true
      }
    }],
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      default: null
    },
    tags: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tag'
    }],
    status: {
      type: String,
      enum: Object.values(ARTICLE_STATUS),
      default: ARTICLE_STATUS.DRAFT
    },
    // 工作副本只在有文章管理权限的编辑接口显式读取，列表、分享和导出默认只拿到发布内容。
    workingDraft: { type: mongoose.Schema.Types.Mixed, select: false },
    editSequence: { type: Number },
    publishedRevision: { type: Number },
    revisionPublishedAt: { type: Date },
    audience: { type: String, enum: ['members', 'public'], default: 'members' },
    applicableVersion: { type: String, default: '', maxlength: 100 },
    verifiedOn: { type: String, default: '' },
    nextReviewOn: { type: String, default: '' },
    isRecommended: {
      type: Boolean,
      default: false
    },
    viewCount: {
      type: Number,
      default: 0
    },
    likeCount: {
      type: Number,
      default: 0
    },
    favoriteCount: {
      type: Number,
      default: 0
    },
    commentCount: {
      type: Number,
      default: 0
    },
    wordCount: {
      type: Number,
      default: 0
    },
    readingMinutes: {
      type: Number,
      default: 1
    },
    sortOrder: {
      type: Number,
      default: 0
    },
    source: {
      type: String,
      enum: ['manual', 'legacy-notes'],
      default: 'manual'
    },
    sourcePath: {
      type: String,
      default: '',
      index: true
    },
    sourceHash: {
      type: String,
      default: ''
    },
    importedAt: {
      type: Date,
      default: null
    },
    publishedAt: {
      type: Date,
      default: null
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    deletedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
)

articleSchema.index(
  {
    title: 'text',
    summary: 'text',
    contentMarkdown: 'text',
    'document.extractedText': 'text'
  },
  {
    weights: {
      title: 10,
      summary: 5,
      contentMarkdown: 1,
      'document.extractedText': 1
    },
    name: 'article_text_index'
  }
)
// 生产环境关闭自动建索引，已有站点由专项预演脚本安装。
articleSchema.index({ status: 1, deletedAt: 1, publishedAt: -1, createdAt: -1, _id: -1 }, { name: 'reader_recent' })
articleSchema.index({ category: 1, sortOrder: 1, publishedAt: -1, createdAt: -1 })

articleSchema.methods.toSafeJSON = function toSafeJSON(options = {}) {
  const includeContent = options.includeContent !== false
  const includeResources = options.includeResources !== false
  const category = this.category && typeof this.category === 'object' && this.category.name
    ? this.category.toSafeJSON?.() || this.category
    : this.category?.toString?.() || null
  const author = this.createdBy && typeof this.createdBy === 'object' && this.createdBy.username
    ? {
        id: this.createdBy._id?.toString?.() || this.createdBy.id,
        username: this.createdBy.username,
        avatar: this.createdBy.avatar || '',
        gender: this.createdBy.gender || 'unknown',
        role: this.createdBy.role || 'user'
      }
    : null
  const tags = Array.isArray(this.tags)
    ? this.tags.map((tag) => (tag && typeof tag === 'object' && tag.name ? tag.toSafeJSON?.() || tag : tag.toString()))
    : []
  const resources = Array.isArray(this.resources)
    ? this.resources.map((item) => ({
      mediaId: item.mediaId?.toString?.() || item.mediaId || null,
      name: item.name || '',
      url: item.url || '',
      kind: item.kind || 'attachment',
      description: item.description || '',
      fileSize: item.fileSize || 0,
      mimeType: item.mimeType || ''
    }))
    : []
  const document = this.contentMode === 'document'
    ? {
        originalMediaId: this.document?.originalMediaId?.toString?.() || this.document?.originalMediaId || null,
        originalName: this.document?.originalName || '',
        originalUrl: this.document?.originalUrl || '',
        mimeType: this.document?.mimeType || '',
        previewMediaId: this.document?.previewMediaId?.toString?.() || this.document?.previewMediaId || null,
        previewUrl: this.document?.previewUrl || '',
        previewMimeType: this.document?.previewMimeType || '',
        conversionStatus: this.document?.conversionStatus || 'pending',
        convertedAt: this.document?.convertedAt || null
      }
    : null

  return {
    id: this._id.toString(),
    title: this.title,
    slug: this.slug,
    summary: this.summary,
    cover: this.cover,
    contentMode: this.contentMode || 'markdown',
    ...(includeContent ? { document } : {}),
    ...(includeContent ? { contentMarkdown: this.contentMarkdown } : {}),
    ...(includeResources ? { resources } : {}),
    author,
    category,
    tags,
    status: this.status,
    audience: this.audience || 'members',
    applicableVersion: this.applicableVersion || '',
    verifiedOn: this.verifiedOn || '',
    nextReviewOn: this.nextReviewOn || '',
    publishedRevision: this.publishedRevision ?? (this.publishedAt || this.status === ARTICLE_STATUS.PUBLISHED ? 1 : 0),
    isRecommended: this.isRecommended,
    viewCount: this.viewCount,
    likeCount: this.likeCount,
    favoriteCount: this.favoriteCount,
    commentCount: this.commentCount,
    wordCount: this.wordCount,
    readingMinutes: this.readingMinutes,
    sortOrder: this.sortOrder || 0,
    source: this.source,
    sourcePath: this.sourcePath,
    sourceHash: this.sourceHash,
    importedAt: this.importedAt,
    publishedAt: this.publishedAt,
    createdBy: this.createdBy?.toString?.(),
    updatedBy: this.updatedBy?.toString?.(),
    deletedAt: this.deletedAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt
  }
}

export const Article = mongoose.model('Article', articleSchema)
