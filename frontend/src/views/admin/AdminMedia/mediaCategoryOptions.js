const SYSTEM_CATEGORY_NAMES = ['用户头像', '简历照片', '讨论附件', '文章资源', '默认素材', '文章封面', '文章正文图片',
  '文章正文临时图片', '文章原始文档', '文章快照原始文档', '工作日志', '意见反馈', '历史未登记资源']
const MAX_CATEGORY_DEPTH = 3

/**
 * 统一分类树和详情区的类型标识，密码箱独立显示，避免按文件夹名称误判。
 * @param {object} category 接口返回的分类。
 * @returns {'vault'|'builtin'|'system'|'custom'} 展示类型，不参与目录路径或权限计算。
 * @throws {Error} 不执行外部操作，缺少分类标识时按普通自定义分类展示。
 */
export function getMediaCategoryKind(category) {
  if (category?.origin === 'builtin') return 'builtin'
  if (category?.accessMode === 'vault' || category?.builtinKey === 'vault') return 'vault'
  return category?.system ? 'system' : 'custom'
}

/**
 * 返回分类的完整目录路径，平面列表和历史虚拟分类仍显示原名称。
 * @param {object} category 当前分类。
 * @param {Array<object>} categories 当前账号可见的分类集合。
 * @returns {string} 从根目录开始的分类路径。
 * @throws {Error} 不执行外部操作，异常父级或循环关系按当前分类名称兜底。
 */
export function getMediaCategoryPath(category, categories = []) {
  if (!category) return ''
  const categoryById = new Map(categories.filter((item) => item.id).map((item) => [String(item.id), item]))
  const path = []
  const visited = new Set()
  let current = category
  while (current && !visited.has(String(current.id || current.name))) {
    visited.add(String(current.id || current.name))
    path.unshift(current.name)
    current = current.parentId ? categoryById.get(String(current.parentId)) : null
  }
  return path.join(' / ')
}

/**
 * 计算分类在个人目录树中的层级深度。
 * @param {object} category 当前分类或父级分类。
 * @param {Array<object>} categories 当前账号可见的分类集合。
 * @returns {number} 根分类深度为 1，找不到父级时停止向上追溯。
 * @throws {Error} 不执行外部操作。
 */
export function getMediaCategoryDepth(category, categories = []) {
  const categoryById = new Map(categories.filter((item) => item.id).map((item) => [String(item.id), item]))
  const visited = new Set()
  let current = category
  let depth = 0
  while (current && !visited.has(String(current.id || current.name))) {
    visited.add(String(current.id || current.name))
    depth += 1
    current = current.parentId ? categoryById.get(String(current.parentId)) : null
  }
  return depth
}

/**
 * 获取用于创建或移动分类的个人父级选项，防止移动到自身或下级目录。
 * @param {Array<object>} categories 当前账号可见的分类集合。
 * @param {string} currentUserId 当前账号。
 * @param {string} editingCategoryId 当前编辑分类编号。
 * @returns {Array<object>} 可作为父目录的真实个人分类。
 * @throws {Error} 不执行外部操作，服务端仍验证归属、循环和最大深度。
 */
export function getMediaCategoryParentOptions(categories = [], currentUserId = '', editingCategoryId = '') {
  const excluded = new Set([String(editingCategoryId)])
  const pending = [String(editingCategoryId)]
  while (pending.length) {
    const parentId = pending.shift()
    for (const item of categories) {
      if (item.parentId && String(item.parentId) === parentId && !excluded.has(String(item.id))) {
        excluded.add(String(item.id))
        pending.push(String(item.id))
      }
    }
  }
  const editingCategory = categories.find((item) => String(item.id) === String(editingCategoryId))
  const editingDepth = editingCategory ? getMediaCategoryDepth(editingCategory, categories) : 0
  let subtreeHeight = 1
  if (editingCategory) {
    for (const item of categories) {
      if (String(item.id) !== String(editingCategoryId) && excluded.has(String(item.id))) {
        subtreeHeight = Math.max(subtreeHeight, getMediaCategoryDepth(item, categories) - editingDepth + 1)
      }
    }
  }
  return categories.filter((item) => item.id && !item.virtual && !item.system &&
    item.accessMode !== 'vault' && item.builtinKey !== 'vault' &&
    String(item.owner || '') === String(currentUserId) && !excluded.has(String(item.id)) &&
    getMediaCategoryDepth(item, categories) + subtreeHeight <= MAX_CATEGORY_DEPTH)
}

/**
 * 解释统一资源的手动操作限制，不把分类或上传人当作读取授权。
 * @param {object} record 服务端资源描述。
 * @returns {{moveReason:string,deleteReason:string}} 被保护操作的原因。
 * @throws {Error} 无外部操作，最终约束仍由后端执行。
 */
export function getMediaActionRestrictions(record = {}) {
  if (record.origin === 'builtin') return { moveReason: '内置资源只读', deleteReason: '内置资源永久保护' }
  const managed = record.systemManaged || record.feedback || record.workJournalLog ||
    Boolean(record.scene && record.scene !== 'admin-library') || SYSTEM_CATEGORY_NAMES.includes(record.category)
  return {
    moveReason: managed ? '由所属业务维护，请到对应业务修改' : '',
    deleteReason: record.usage?.referenceCount > 0
      ? `${record.usage.pendingCount ? '含待核对引用，' : ''}${record.usage.sources?.join('、') || '仍有使用位置'}，请查看引用详情`
      : ''
  }
}

/**
 * 过滤手动迁移目标，普通分类归属及密码箱会话由服务器再次验证。
 * @param {Array<object>} categories 已授权分类。
 * @param {Array<object>} records 待移动文件。
 * @param {string} currentUserId 当前账号。
 * @returns {Array<object>} 本人非系统、非虚拟分类；包含其他上传人时为空。
 * @throws {Error} 不执行外部操作。
 */
export function getMovableMediaCategories(categories = [], records = [], currentUserId = '') {
  if (records.some((record) => String(record?.uploader?.id || record?.uploader || '') !== String(currentUserId))) return []
  return categories.filter((item) => !item.system && !item.virtual && String(item.owner || '') === String(currentUserId))
}

/**
 * 过滤资源页面上传目标，系统分类只允许通过对应业务写入。
 * @param {Array<object>} categories 已授权分类。
 * @param {string} currentUserId 当前账号。
 * @param {boolean} vault 是否在本人密码箱中上传。
 * @returns {Array<object>} 本人普通分类或本人密码箱。
 * @throws {Error} 不执行外部操作，空结果由调用方处理。
 */
export function getUploadMediaCategories(categories = [], currentUserId = '', vault = false) {
  return categories.filter((item) => item.id && !item.virtual && !item.system &&
    String(item.owner || '') === String(currentUserId) &&
    (vault ? item.accessMode === 'vault' : item.accessMode !== 'vault'))
}

/**
 * 生成分类查询，兼容旧记录无ID、历史虚拟分类及不同上传人同名分类。
 * @param {string} value 分类编号或旧名称。
 * @param {Array<object>} categories 已授权分类描述。
 * @returns {object} 分类ID、名称及必要归属限定。
 * @throws {Error} 未知名称保持原值，由服务器执行访问范围筛选。
 */
export function getMediaCategoryQuery(value, categories = []) {
  if (!value) return {}
  // 只传稳定编号，同名目录与真实分类分别查询。
  if (/^builtin(?::|$)/.test(value)) return { categoryId: value, builtinMode: 'builtin' }
  const category = categories.find((item) => String(item.id) === value || item.name === value)
  if (/^[a-f\d]{24}$/i.test(value)) {
    const sameName = category
      ? categories.filter((item) => item.name === category.name && String(item.owner || '') === String(category.owner || '') && item.system === category.system)
      : []
    const legacyNameIsUnambiguous = sameName.length <= 1
    return {
      categoryId: value,
      ...(category && legacyNameIsUnambiguous
        ? { category: category.name, ...(category.owner ? { categoryOwner: category.owner } : {}) }
        : {})
    }
  }
  return {
    category: category?.name || value,
    ...(category?.owner ? { categoryOwner: category.owner } : {}),
    ...(category?.virtual ? { legacyOnly: true } : {})
  }
}
