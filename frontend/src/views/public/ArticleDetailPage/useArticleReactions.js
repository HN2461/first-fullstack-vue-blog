import { ref } from 'vue'
import { message } from 'ant-design-vue'
import { likeArticle, unlikeArticle, favoriteArticle, unfavoriteArticle } from '@/services/interaction'

/**
 * 两端共用阅读互动状态，同篇文章的请求串行处理，切换文章后忽略旧结果。
 * @param {object} auth 用户状态
 * @param {Function} articleId 当前文章编号
 * @returns {object} 点赞、收藏方法和状态，操作失败保留原计数。
 */
export function useArticleReactions(auth, articleId) {
  const likeCount = ref(0)
  const favoriteCount = ref(0)
  const likedByCurrentUser = ref(false)
  const favoritedByCurrentUser = ref(false)
  const pending = new Set()

  async function toggle(favorite) {
    if (!auth.isLoggedIn) return message.info(favorite ? '请先登录后再收藏' : '请先登录后再点赞')
    const id = articleId()
    if (!id || pending.has(id)) return
    pending.add(id)
    try {
      const action = favorite ? (favoritedByCurrentUser.value ? unfavoriteArticle : favoriteArticle)
        : (likedByCurrentUser.value ? unlikeArticle : likeArticle)
      const result = await action(id)
      if (id !== articleId()) return
      likeCount.value = Number(result.likeCount ?? likeCount.value)
      favoriteCount.value = Number(result.favoriteCount ?? favoriteCount.value)
      likedByCurrentUser.value = !!result.likedByCurrentUser
      favoritedByCurrentUser.value = !!result.favoritedByCurrentUser
    } catch (error) {
      message.error(error.message || '操作失败，请重试')
    } finally {
      pending.delete(id)
    }
  }
  return {
    likeCount, favoriteCount, likedByCurrentUser, favoritedByCurrentUser,
    toggleLike: () => toggle(false), toggleFavorite: () => toggle(true)
  }
}
