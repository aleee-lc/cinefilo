export type Genre = { slug: string; name: string }
export type Audience = 'family' | 'teen' | 'adult'
export type Period = 'pre2000' | '2000s' | '2010s' | '2020plus'
export type Season = 'christmas' | 'halloween'
export type RecommendationLimit = 3 | 5 | 10

export type Movie = {
  id: string
  title: string
  year: number | null
  director: string
  overview: string
  durationMinutes: number | null
  genres: string[]
  moods: string[]
  tags: string[]
  artKey: string
  lgbt?: boolean
  certification?: 'G' | 'PG' | 'PG-13' | 'R' | 'NC-17'
  certificationCountry?: 'US'
  posterPath?: string
  source?: 'tmdb'
  imdbId?: string
}

export type TmdbStatus = 'disabled' | 'available' | 'unavailable'
export type Recommendation = { movie: Movie; score: number; reasons: string[] }

type ErrorBody = { error?: { code?: string; message?: string } }

async function request<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    signal,
    headers: { Accept: 'application/json' },
  })
  const body = (await response.json().catch(() => ({}))) as T & ErrorBody
  if (!response.ok) {
    throw new Error(body.error?.message || `La solicitud falló (${response.status}).`)
  }
  return body
}

export async function getGenres(signal?: AbortSignal): Promise<Genre[]> {
  const result = await request<{ genres: Genre[] }>('/api/genres', signal)
  return result.genres
}

export async function getMovies(options: {
  genre?: string
  search?: string
  sort?: 'title' | 'year' | 'duration'
  page?: number
  lgbt?: boolean
  audience?: Audience
  period?: Period
  season?: Season
  signal?: AbortSignal
} = {}) {
  const params = new URLSearchParams()
  if (options.genre) params.set('genre', options.genre)
  if (options.search?.trim()) params.set('search', options.search.trim())
  params.set('sort', options.sort || 'title')
  if (options.page && options.page > 1) params.set('page', String(options.page))
  if (options.lgbt) params.set('lgbt', 'true')
  if (options.audience) params.set('audience', options.audience)
  if (options.period) params.set('period', options.period)
  if (options.season) params.set('season', options.season)
  return request<{ movies: Movie[]; hasMore: boolean; tmdb: TmdbStatus }>(`/api/movies?${params}`, options.signal)
}

export async function getMovie(id: string, signal?: AbortSignal): Promise<Movie> {
  return request<Movie>(`/api/movies/${encodeURIComponent(id)}`, signal)
}

export async function getRecommendations(options: {
  genre?: string
  mood?: string
  maxDuration?: number
  lgbt?: boolean
  audience?: Audience
  period?: Period
  season?: Season
  limit?: RecommendationLimit
  signal?: AbortSignal
} = {}) {
  const params = new URLSearchParams()
  if (options.genre) params.set('genre', options.genre)
  if (options.mood) params.set('mood', options.mood)
  if (options.maxDuration) params.set('maxDuration', String(options.maxDuration))
  if (options.lgbt) params.set('lgbt', 'true')
  if (options.audience) params.set('audience', options.audience)
  if (options.period) params.set('period', options.period)
  if (options.season) params.set('season', options.season)
  if (options.limit) params.set('limit', String(options.limit))
  return request<{ recommendations: Recommendation[]; tmdb: TmdbStatus }>(`/api/recommendations?${params}`, options.signal)
}
