import { MeiliSearch } from 'meilisearch'
import { config } from '../config.js'

const INDEX_NAME = 'articles'

const client = new MeiliSearch({
  host: config.meilisearch.host,
  apiKey: config.meilisearch.apiKey || undefined,
})

export type ArticleSearchDoc = {
  id: number
  title: string
  slug: string
  excerpt: string
  itemA: string
  itemB: string
  categoryName: string
  categorySlug: string
}

let searchEnabled = false

export function isSearchEnabled(): boolean {
  return searchEnabled
}

export async function ensureSearchIndex(): Promise<void> {
  try {
    try {
      await client.getIndex(INDEX_NAME)
    } catch {
      await client.createIndex(INDEX_NAME, { primaryKey: 'id' })
    }
    const index = client.index(INDEX_NAME)
    await index.updateSearchableAttributes(['title', 'excerpt', 'itemA', 'itemB', 'categoryName'])
    await index.updateFilterableAttributes(['categorySlug'])
    searchEnabled = true
  } catch {
    searchEnabled = false
    throw new Error('Meilisearch index setup failed')
  }
}

function index() {
  return client.index(INDEX_NAME)
}

export async function syncArticleToSearch(doc: ArticleSearchDoc): Promise<void> {
  try {
    await index().addDocuments([doc], { primaryKey: 'id' })
  } catch {
    /* non-fatal */
  }
}

export async function deleteArticleFromSearch(id: number): Promise<void> {
  try {
    await index().deleteDocument(id)
  } catch {
    /* non-fatal */
  }
}

export async function searchArticleIds(params: {
  q: string
  categorySlug?: string
  limit: number
  offset: number
}): Promise<{ ids: number[]; estimatedTotalHits: number } | null> {
  if (!searchEnabled) return null
  try {
    const filter =
      params.categorySlug && params.categorySlug.length > 0
        ? `categorySlug = "${params.categorySlug.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
        : undefined

    const res = await index().search(params.q, {
      limit: params.limit,
      offset: params.offset,
      filter,
    })

    const ids = (res.hits as { id: number }[])
      .map((h) => h.id)
      .filter((id) => typeof id === 'number')

    return {
      ids,
      estimatedTotalHits: res.estimatedTotalHits ?? ids.length,
    }
  } catch {
    return null
  }
}
