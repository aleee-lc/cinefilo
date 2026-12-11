export type Genre = { slug: string; name: string }

export type Movie = {
  id: string
  title: string
  year: number
  director: string
  overview: string
  durationMinutes: number
  genres: string[]
  moods: string[]
  tags: string[]
  artKey: string
}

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
  signal?: AbortSignal
} = {}): Promise<Movie[]> {
  const params = new URLSearchParams()
  if (options.genre) params.set('genre', options.genre)
  if (options.search?.trim()) params.set('search', options.search.trim())
  params.set('sort', options.sort || 'title')
  const result = await request<{ movies: Movie[] }>(`/api/movies?${params}`, options.signal)
  return result.movies
}

export async function getMovie(id: string, signal?: AbortSignal): Promise<Movie> {
  return request<Movie>(`/api/movies/${encodeURIComponent(id)}`, signal)
}

export async function getRecommendations(options: {
  genre?: string
  mood?: string
  maxDuration?: number
  signal?: AbortSignal
} = {}): Promise<Recommendation[]> {
  const params = new URLSearchParams()
  if (options.genre) params.set('genre', options.genre)
  if (options.mood) params.set('mood', options.mood)
  if (options.maxDuration) params.set('maxDuration', String(options.maxDuration))
  const result = await request<{ recommendations: Recommendation[] }>(`/api/recommendations?${params}`, options.signal)
  return result.recommendations
}
