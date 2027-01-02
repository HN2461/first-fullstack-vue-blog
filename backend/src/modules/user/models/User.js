import mongoose from 'mongoose'
import { USER_GENDERS, USER_ROLES, USER_STATUS } from '#constants/domain'
import { ENTRANCE_EFFECT_KEYS, ENTRANCE_TRIGGER_PAGES } from '#modules/user/constants/entranceEffects.js'

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 32
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    passwordHash: {
      type: String,
      required: true
    },
    avatarMediaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Media', default: null },
    avatar: {
      type: String,
      default: ''
    },
    gender: {
      type: String,
      enum: Object.values(USER_GENDERS),
      default: USER_GENDERS.UNKNOWN
    },
    bio: {
      type: String,
      default: '',
      maxlength: 240
    },
    remarkName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 60
    },
    website: {
      type: String,
      default: '',
      trim: true,
      maxlength: 120
    },
    location: {
      type: String,
      default: '',
      trim: true,
      maxlength: 60
    },
    birthday: {
      type: String,
      default: '',
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/
    },
    birthdayCalendar: {
      type: String,
      enum: ['solar', 'lunar', 'both'],
      default: 'solar'
    },
    closeBirthEffect: {
      type: Boolean,
      default: false
    },
    closeSiteEntranceEffect: {
      type: Boolean,
      default: false
    },
    closeMajorFestivalEffect: {
      type: Boolean,
      default: false
    },
    consoleTabsEnabled: {
      type: Boolean,
      default: true
    },
    // 保存菜单身份而非路径，管理员调整名称或层级后仍能跟随原菜单。
    // 独立于后台快捷操作，未配置时由当前授权推导初始布局。
    workbenchPreferences: {
      type: new mongoose.Schema({
        order: [String], hidden: [String], quick: { type: [String], default: undefined }
      }, { _id: false }),
      default: undefined
    },
    consoleHomeMenuId: { type: mongoose.Schema.Types.ObjectId, ref: 'Menu', default: null },
    articleAuthorCardEnabled: {
      type: Boolean,
      default: false
    },
    themePreference: {
      type: String,
      enum: ['default', 'light', 'dark'],
      default: 'default'
    },
    lastBirthEffectDate: {
      type: String,
      default: ''
    },
    weather: {
      city: { type: String, default: '' },
      favorites: [String],
      mode: { type: String, enum: ['off', 'icon', 'temperature'], default: 'icon' },
      motion: { type: Boolean, default: true },
      tint: { type: Boolean, default: true },
      // 保留独立开关，允许只看固定照片和雨雪效果。旧账号沿用原有的减弱动效偏好。
      sceneryChange: Boolean,
      // 只接收资料接口校验的个人选择和数值，不保存原图地址。
      scenery: mongoose.Schema.Types.Mixed,
      trips: { type: Boolean, default: true }
    },
    personalDates: [{
      destination: { type: String, default: '' },
      name: { type: String, required: true, trim: true, maxlength: 40 },
      type: { type: String, enum: ['family-birthday', 'wedding-anniversary', 'trip', 'custom'], default: 'custom' },
      date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
      calendar: { type: String, enum: ['solar', 'lunar'], default: 'solar' },
      repeatYearly: { type: Boolean, default: true },
      enabled: { type: Boolean, default: true }
    }],
    entranceEffect: {
      enabled: {
        type: Boolean,
        default: false
      },
      effectKey: {
        type: String,
        enum: ENTRANCE_EFFECT_KEYS,
        default: 'fade-soft',
        trim: true,
        maxlength: 80
      },
      duration: {
        type: Number,
        default: 4,
        min: 2,
        max: 8
      },
      triggerPages: {
        type: [{
          type: String,
          enum: ENTRANCE_TRIGGER_PAGES
        }],
        default: ['consoleHome']
      }
    },
    notificationSettings: {
      email: {
        type: Boolean,
        default: true
      },
      site: {
        type: Boolean,
        default: true
      },
      comment: {
        type: Boolean,
        default: true
      },
      like: {
        type: Boolean,
        default: false
      }
    },
    quickActions: {
      type: [String],
      default: []
    },
    // 旧数据的空数组也表示从未配置，只有主动保存后才按空列表展示。
    quickActionsConfigured: { type: Boolean, default: false },
    role: {
      type: String,
      enum: Object.values(USER_ROLES),
      default: USER_ROLES.USER
    },
    roles: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Role'
    }],
    status: {
      type: String,
      enum: Object.values(USER_STATUS),
      default: USER_STATUS.ACTIVE
    },
    tokenVersion: {
      type: Number,
      default: 0
    },
    failedLoginCount: {
      type: Number,
      default: 0
    },
    lockedUntil: {
      type: Date,
      default: null
    },
    lastLoginAt: {
      type: Date,
      default: null
    },
    passwordChangedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
)

userSchema.methods.toSafeJSON = function toSafeJSON(options = {}) {
  const roles = options.roles || this.roles || []
  const safeRoles = Array.isArray(roles)
    ? roles.map((role) => {
        if (role && typeof role === 'object' && role.toSafeJSON) {
          return role.toSafeJSON()
        }
        if (role && typeof role === 'object' && role._id) {
          return {
            id: role._id.toString(),
            name: role.name,
            code: role.code,
            isSuperAdmin: !!role.isSuperAdmin
          }
        }
        return role?.toString?.() || role
      })
    : []
  const isSuperAdmin = safeRoles.some((role) => role?.isSuperAdmin || role?.code === 'super-admin') || this.role === USER_ROLES.SUPER_ADMIN

  return {
    id: this._id.toString(),
    username: this.username,
    email: this.email,
    avatar: this.avatar,
    gender: Object.values(USER_GENDERS).includes(this.gender) ? this.gender : USER_GENDERS.UNKNOWN,
    bio: this.bio,
    remarkName: this.remarkName || '',
    website: this.website,
    location: this.location,
    birthday: this.birthday || '',
    birthdayCalendar: this.birthdayCalendar || 'solar',
    closeBirthEffect: !!this.closeBirthEffect,
    closeSiteEntranceEffect: !!this.closeSiteEntranceEffect,
    closeMajorFestivalEffect: !!this.closeMajorFestivalEffect,
    // 兼容字段上线前的存量用户：只有明确保存 false 时才关闭标签页。
    consoleTabsEnabled: this.consoleTabsEnabled !== false,
    ...(options.permissions && { consoleHomeMenuId: this.consoleHomeMenuId?.toString() || '' }),
    // 复用原作者栏字段保存登录用户的文章阅读底栏偏好，存量用户默认隐藏整块底栏。
    articleAuthorCardEnabled: this.articleAuthorCardEnabled === true,
    themePreference: ['light', 'dark'].includes(this.themePreference) ? this.themePreference : 'default',
    lastBirthEffectDate: this.lastBirthEffectDate || '',
    ...(options.permissions && { weather: {
      city: this.weather?.city || '',
      favorites: this.weather?.favorites || [],
      mode: this.weather?.mode || 'icon',
      motion: this.weather?.motion !== false,
      tint: this.weather?.tint !== false,
      sceneryChange: this.weather?.sceneryChange ?? this.weather?.motion !== false,
      ...(this.weather?.scenery && { scenery: this.weather.scenery }),
      trips: this.weather?.trips !== false
    } }),
    personalDates: Array.isArray(this.personalDates) ? this.personalDates.map((item) => ({
      id: item._id?.toString?.() || '', name: item.name, type: item.type, date: item.date,
      ...(item.type === 'trip' && item.destination && { destination: item.destination }),
      calendar: item.calendar || 'solar', repeatYearly: item.repeatYearly !== false, enabled: item.enabled !== false
    })) : [],
    entranceEffect: {
      enabled: !!this.entranceEffect?.enabled,
      effectKey: this.entranceEffect?.effectKey || 'fade-soft',
      duration: this.entranceEffect?.duration || 4,
      triggerPages: Array.isArray(this.entranceEffect?.triggerPages)
        ? this.entranceEffect.triggerPages
        : ['consoleHome']
    },
    notificationSettings: {
      email: this.notificationSettings?.email ?? true,
      site: this.notificationSettings?.site ?? true,
      comment: this.notificationSettings?.comment ?? true,
      like: this.notificationSettings?.like ?? false
    },
    quickActions: Array.isArray(this.quickActions) ? this.quickActions : [],
    quickActionsConfigured: this.quickActionsConfigured === true,
    role: this.role,
    roles: safeRoles,
    isSuperAdmin,
    permissions: options.permissions || {
      menus: [],
      menuPaths: []
    },
    status: this.status,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt
  }
}

export const User = mongoose.model('User', userSchema)
