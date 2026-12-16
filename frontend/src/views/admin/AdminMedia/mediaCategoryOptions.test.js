import { describe, expect, it } from 'vitest'
import {
  getMovableMediaCategories,
  getUploadMediaCategories,
  getMediaCategoryQuery,
  getMediaCategoryPath,
  getMediaCategoryDepth,
  getMediaCategoryParentOptions,
  getMediaActionRestrictions
} from './mediaCategoryOptions'

const categories = [
  { id: 'system', name: '默认素材', system: true },
  { id: 'mine', name: '项目资料', system: false, owner: 'user-a' },
  { id: 'other', name: '项目资料', system: false, owner: 'user-b' },
  { id: 'vault', name: '密码箱', system: false, owner: 'user-a', accessMode: 'vault' },
  { id: 'legacy', name: '历史分类', virtual: true, system: false, owner: 'user-a' }
]

describe('初代页面的统一资源规则适配', () => {
  it('普通上传只提供本人普通分类，排除系统、他人、密码箱和虚拟分类', () => {
    expect(getUploadMediaCategories(categories, 'user-a')).toEqual([categories[1]])
  })
  it('密码箱上传只提供本人密码箱', () => {
    expect(getUploadMediaCategories(categories, 'user-a', true)).toEqual([categories[3]])
    expect(getUploadMediaCategories(categories, 'user-b', true)).toEqual([])
  })
  it('本人文件可整理到本人分类，系统分类不作为手动目标', () => {
    expect(getMovableMediaCategories(categories, [{ uploader: { id: 'user-a' } }], 'user-a')).toEqual([categories[1], categories[3]])
  })
  it('查看其他人的文件不代表有权手动改变分类归属', () => {
    expect(getMovableMediaCategories(categories, [{ uploader: { id: 'user-a' } }, { uploader: { id: 'user-b' } }], 'user-a')).toEqual([])
  })
  it('旧文件夹仍按ID、名称和归属查找，历史虚拟分类不作为真实分类ID发送', () => {
    const own = { id: '123456789012345678901234', name: '项目', owner: '111111111111111111111111' }
    const other = { id: 'legacy:222222222222222222222222:项目', name: '项目', owner: '222222222222222222222222', virtual: true }
    expect(getMediaCategoryQuery(own.id, [own, other])).toEqual({ categoryId: own.id, category: '项目', categoryOwner: own.owner })
    expect(getMediaCategoryQuery(other.id, [own, other])).toEqual({ category: '项目', categoryOwner: other.owner, legacyOnly: true })
  })
  it('分类路径用于区分嵌套同名目录，重复名称时不把旧名称资源混入两个目录', () => {
    const folders = [
      { id: '111111111111111111111111', name: '项目甲', owner: 'user-a' },
      { id: '222222222222222222222222', name: '项目乙', owner: 'user-a' },
      { id: '333333333333333333333333', name: '截图', parentId: '111111111111111111111111', owner: 'user-a' },
      { id: '444444444444444444444444', name: '截图', parentId: '222222222222222222222222', owner: 'user-a' }
    ]
    expect(getMediaCategoryPath(folders[2], folders)).toBe('项目甲 / 截图')
    expect(getMediaCategoryDepth(folders[2], folders)).toBe(2)
    expect(getMediaCategoryQuery(folders[2].id, folders)).toEqual({ categoryId: folders[2].id })
  })
  it('父级候选排除当前分类和全部下级目录，并保留其他账号隔离', () => {
    const folders = [
      { id: 'root-a', name: '甲', owner: 'user-a' },
      { id: 'child-a', name: '乙', owner: 'user-a', parentId: 'root-a' },
      { id: 'grandchild-a', name: '丙', owner: 'user-a', parentId: 'child-a' },
      { id: 'root-b', name: '丁', owner: 'user-a' },
      { id: 'other-owner', name: '戊', owner: 'user-b' }
    ]
    expect(getMediaCategoryParentOptions(folders, 'user-a', 'child-a').map((item) => item.id)).toEqual(['root-a', 'root-b'])
    expect(getMediaCategoryParentOptions(folders, 'user-a').map((item) => item.id)).toEqual(['root-a', 'child-a', 'root-b'])
  })
  it('业务与历史系统文件禁止移动，仍有使用位置的文件受到删除保护', () => {
    for (const record of [{ systemManaged: true }, { category: '文章原始文档' }, { scene: 'article-content' }, { scene: 'resume-photo' }]) {
      expect(getMediaActionRestrictions(record).moveReason).toContain('所属业务')
    }
    expect(getMediaActionRestrictions({ usage: { referenceCount: 1 } }).deleteReason).toContain('使用位置')
    expect(getMediaActionRestrictions({ scene: 'admin-library' })).toEqual({ moveReason: '', deleteReason: '' })
  })
})
