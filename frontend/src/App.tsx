import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowRight, Check, ChevronDown, Clapperboard, Clock3, Film, Menu, Search, Sparkles, X } from 'lucide-react'
import { getGenres, getMovie, getMovies, getRecommendations } from './api'
import type { Genre, Movie, Recommendation, TmdbStatus } from './api'
import { posterPaths } from './poster-paths'

type SortOrder = 'title' | 'year' | 'duration'
type Mood = { slug: string; label: string; icon: string }

const moods: Mood[] = [
  { slug: 'uplifting', label: 'Algo optimista', icon: '☀' },
  { slug: 'cozy', label: 'Plan tranqui', icon: '☕' },
  { slug: 'funny', label: 'Reír un rato', icon: '☺' },
  { slug: 'emotional', label: 'Sentirlo todo', icon: '♡' },
  { slug: 'tense', label: 'Con suspenso', icon: '◉' },
  { slug: 'mind-bending', label: 'Que sorprenda', icon: '✳' },
  { slug: 'adventurous', label: 'De aventura', icon: '↗' },
]

const genreLabelOverrides: Record<string, string> = {
  'sci-fi': 'Ciencia ficción', horror: 'Terror', thriller: 'Suspenso', mystery: 'Misterio', music: 'Música',
}

function getGenreName(slug: string, genres: Genre[]) {
  return genres.find((genre) => genre.slug === slug)?.name || genreLabelOverrides[slug] || slug.replace(/-/g, ' ')
}

function getArtworkTint(movie: Movie) {
  const firstGenre = movie.genres[0] || 'drama'
  return `poster--${firstGenre.replace(/[^a-z0-9]/g, '-')}`
}

function Poster({ movie, large = false }: { movie: Movie; large?: boolean }) {
  const artworkGenre = movie.genres[0] || 'drama'
  const posterPath = movie.posterPath ?? posterPaths[movie.artKey]
  const [imageKind, setImageKind] = useState<'poster' | 'genre' | 'none'>(posterPath ? 'poster' : 'genre')
  const isPoster = imageKind === 'poster'
  const artworkUrl = isPoster
    ? `https://image.tmdb.org/t/p/${large ? 'w500' : 'w342'}${posterPath}`
    : `/art/genre-${encodeURIComponent(artworkGenre)}.webp`

  return (
    <div className={`poster ${getArtworkTint(movie)}${isPoster ? ' poster--official' : ''}${large ? ' poster--large' : ''}`}>
      {imageKind !== 'none' && (
        <img className="poster__image" src={artworkUrl} alt="" decoding="async" referrerPolicy="no-referrer"
          onError={() => setImageKind(isPoster ? 'genre' : 'none')} />
      )}
      {!isPoster && <>
        <div className="poster__shade" />
        <div className="poster__grain" />
        <div className="poster__copy"><strong>{movie.title}</strong></div>
        <span className="poster__edge" />
      </>}
    </div>
  )
}

function MovieCard({ movie, genres, onOpen, rank, score, reason }: { movie: Movie; genres: Genre[]; onOpen: (movie: Movie) => void; rank?: number; score?: number; reason?: string }) {
  const scoreLabel = score === undefined ? undefined : `Puntaje ${Math.round(score)}`
  return (
    <button className="movie-card" onClick={() => onOpen(movie)} aria-label={`Ver detalles de ${movie.title}`}>
      <div className="movie-card__art-wrap">
        {rank !== undefined && <span className="movie-card__rank">{String(rank + 1).padStart(2, '0')}</span>}
        <Poster movie={movie} />
        <span className="movie-card__open"><ArrowRight size={17} /></span>
      </div>
      <span className="movie-card__title">{movie.title}</span>
      <span className="movie-card__meta">{[
        movie.year, movie.durationMinutes === null ? null : `${movie.durationMinutes} min`,
        movie.source === 'tmdb' ? 'TMDB' : null,
      ].filter(Boolean).join(' · ')}</span>
      {scoreLabel ? <span className="movie-card__match">{scoreLabel}</span> : <span className="movie-card__genres">{movie.genres.slice(0, 2).map((genre) => getGenreName(genre, genres)).join(' · ')}</span>}
      {reason && <span className="movie-card__reason">{reason}</span>}
    </button>
  )
}

function MovieDialog({ movie, genres, loading, error, onClose }: {
  movie: Movie; genres: Genre[]; loading: boolean; error: string; onClose: () => void
}) {
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button, [href], [tabindex]:not([tabindex="-1"])'))
        if (!focusable.length) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose])

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="movie-dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" ref={dialogRef} tabIndex={-1}>
        <button className="dialog-close icon-button" onClick={onClose} aria-label="Cerrar detalles"><X size={19} /></button>
        <div className="movie-dialog__art"><Poster movie={movie} large /></div>
        <div className="movie-dialog__body">
          <p className="eyebrow">{['Película', movie.year, movie.source === 'tmdb' ? 'TMDB' : null].filter(Boolean).join(' · ')}</p>
          <h2 id="dialog-title">{movie.title}</h2>
          <div className="movie-dialog__facts">{movie.durationMinutes !== null && <span><Clock3 size={15} /> {movie.durationMinutes} min</span>}<span>{movie.genres.map((genre) => getGenreName(genre, genres)).join(' · ')}</span></div>
          {movie.overview && <p className="movie-dialog__overview">{movie.overview}</p>}
          {movie.director && <p className="movie-dialog__director"><span>Dirección</span>{movie.director}</p>}
          {movie.tags.length > 0 && <div className="tag-list" aria-label="Temas">{movie.tags.slice(0, 5).map((tag) => <span key={tag}>{tag}</span>)}</div>}
          {loading && <p className="dialog-loading" role="status">Cargando ficha completa…</p>}
          {error && <p className="dialog-loading" role="status">{error}</p>}
          <button className="button button--quiet" onClick={onClose}>Volver a descubrir <ArrowRight size={16} /></button>
        </div>
      </div>
    </div>
  )
}

function App() {
  const [genres, setGenres] = useState<Genre[]>([])
  const [movies, setMovies] = useState<Movie[]>([])
  const [recommendations, setRecommendations] = useState<Recommendation[]>([])
  const [selectedGenre, setSelectedGenre] = useState('')
  const [selectedMood, setSelectedMood] = useState('')
  const [maxDuration, setMaxDuration] = useState(0)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<SortOrder>('title')
  const [pagination, setPagination] = useState({ key: '', page: 1 })
  const [hasMore, setHasMore] = useState(false)
  const [catalogTmdb, setCatalogTmdb] = useState<TmdbStatus>('disabled')
  const [recommendationTmdb, setRecommendationTmdb] = useState<TmdbStatus>('disabled')
  const [loadingMovies, setLoadingMovies] = useState(true)
  const [loadingRecommendations, setLoadingRecommendations] = useState(true)
  const [genreError, setGenreError] = useState('')
  const [catalogError, setCatalogError] = useState('')
  const [recommendationError, setRecommendationError] = useState('')
  const [retryKey, setRetryKey] = useState(0)
  const [activeMovie, setActiveMovie] = useState<Movie | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const detailRequestRef = useRef<AbortController | null>(null)
  const searchKey = JSON.stringify([search, selectedGenre, sort])
  const catalogPage = pagination.key === searchKey ? pagination.page : 1

  useEffect(() => () => detailRequestRef.current?.abort(), [])

  useEffect(() => {
    const controller = new AbortController()
    getGenres(controller.signal)
      .then((result) => { setGenres(result); setGenreError('') })
      .catch((error: Error) => { if (!controller.signal.aborted) { setGenres([]); setGenreError(error.message || 'No se pudieron cargar los géneros.') } })
    return () => controller.abort()
  }, [retryKey])

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput), 180)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    const controller = new AbortController()
    setLoadingMovies(true)
    setMovies([])
    setHasMore(false)
    getMovies({ genre: selectedGenre, search, sort, page: catalogPage, signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return
        setMovies(result.movies)
        setHasMore(result.hasMore)
        setCatalogTmdb(result.tmdb)
        setCatalogError('')
      })
      .catch((error: Error) => {
        if (controller.signal.aborted) return
        setMovies([])
        setCatalogError(error.message || 'No se pudo conectar con el catálogo.')
      })
      .finally(() => { if (!controller.signal.aborted) setLoadingMovies(false) })
    return () => controller.abort()
  }, [selectedGenre, search, sort, catalogPage, retryKey])

  useEffect(() => {
    const controller = new AbortController()
    if (!selectedGenre) {
      setRecommendations([])
      setRecommendationError('')
      setLoadingRecommendations(false)
      return () => controller.abort()
    }
    setLoadingRecommendations(true)
    setRecommendations([])
    getRecommendations({ genre: selectedGenre, mood: selectedMood, maxDuration: maxDuration || undefined, signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return
        setRecommendations(result.recommendations)
        setRecommendationTmdb(result.tmdb)
        setRecommendationError('')
      })
      .catch((error: Error) => { if (!controller.signal.aborted) { setRecommendations([]); setRecommendationError(error.message || 'No se pudieron cargar las recomendaciones.') } })
      .finally(() => { if (!controller.signal.aborted) setLoadingRecommendations(false) })
    return () => controller.abort()
  }, [selectedGenre, selectedMood, maxDuration, retryKey])

  const visibleMovies = movies
  const openMovie = useCallback((movie: Movie) => {
    detailRequestRef.current?.abort()
    const controller = new AbortController()
    detailRequestRef.current = controller
    setActiveMovie(movie)
    setLoadingDetail(true)
    setDetailError('')
    getMovie(movie.id, controller.signal)
      .then((detail) => { if (detailRequestRef.current === controller && !controller.signal.aborted) setActiveMovie(detail) })
      .catch((error: Error) => { if (!controller.signal.aborted) setDetailError(error.message) })
      .finally(() => { if (detailRequestRef.current === controller && !controller.signal.aborted) setLoadingDetail(false) })
  }, [])
  const closeMovie = useCallback(() => {
    detailRequestRef.current?.abort()
    detailRequestRef.current = null
    setLoadingDetail(false)
    setActiveMovie(null)
  }, [])

  const jumpToRecommendations = () => {
    document.getElementById('para-ti')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const retryRequests = () => setRetryKey((current) => current + 1)
  const changePage = (page: number) => {
    setPagination({ key: searchKey, page })
    document.getElementById('catalogo')?.scrollIntoView({ block: 'start' })
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <header className="site-header">
        <a className="brand" href="#inicio" aria-label="Cinéfilo, inicio">
          <span className="brand__mark"><Clapperboard size={18} strokeWidth={1.7} /></span>
          <span>Cinéfilo<span className="brand__period">.</span></span>
        </a>
        <nav className={`main-nav${mobileMenuOpen ? ' main-nav--open' : ''}`} aria-label="Navegación principal">
          <a href="#descubre" onClick={() => setMobileMenuOpen(false)}>Descubre</a>
          <a href="#para-ti" onClick={() => setMobileMenuOpen(false)}>Para ti</a>
          <a href="#catalogo" onClick={() => setMobileMenuOpen(false)}>Catálogo</a>
        </nav>
        <div className="header-actions">
          <button className="header-search" aria-label="Buscar películas" onClick={() => { searchRef.current?.focus(); document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' }) }}><Search size={18} /></button>
          <a className="header-cta" href="#para-ti">Encontrar película <ArrowRight size={15} /></a>
          <button className="mobile-menu icon-button" aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen((open) => !open)}>{mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}</button>
        </div>
      </header>

      <main id="contenido">
        <section className="hero" id="inicio" aria-labelledby="hero-title">
          <div className="hero__image" />
          <div className="hero__vignette" />
          <div className="hero__content page-width" id="descubre">
            <div className="hero__copy">
              <h1 id="hero-title">Hay una película<br />para <em>cada momento.</em></h1>
              <p className="hero__description">Encuentra qué ver según tu género favorito, tu ánimo y el tiempo que tienes.</p>
              <div className="hero__buttons">
                <button className="button button--gold" onClick={jumpToRecommendations}><Sparkles size={16} /> Encontrar mi película <ArrowRight size={16} /></button>
                <a className="button button--glass" href="#catalogo">Explorar catálogo <ArrowDown size={15} /></a>
              </div>
            </div>
          </div>
        </section>

        <section className="mood-section page-width" id="para-ti" aria-labelledby="mood-title">
          <div className="section-heading">
            <div><h2 id="mood-title">Solo dinos cómo <em>se siente.</em></h2></div>
          </div>
          <div className="mood-grid" role="group" aria-label="Elige el mood para tu película">
            {moods.map((mood) => <button key={mood.slug} className={`mood-chip${selectedMood === mood.slug ? ' mood-chip--selected' : ''}`} aria-pressed={selectedMood === mood.slug} onClick={() => setSelectedMood((current) => current === mood.slug ? '' : mood.slug)}><span className="mood-chip__icon" aria-hidden="true">{mood.icon}</span><span>{mood.label}</span>{selectedMood === mood.slug && <Check size={14} className="mood-chip__check" />}</button>)}
          </div>
          <div className="discovery-controls">
            <div className="genre-filter">
              <span className="eyebrow">ELIGE UN GÉNERO PARA LA RECOMENDACIÓN</span>
              <div className="genre-pills" role="group" aria-label="Filtrar por género">
                <span className={`genre-pill genre-pill--placeholder${!selectedGenre ? ' genre-pill--selected' : ''}`} aria-current={!selectedGenre ? 'true' : undefined}>Sin elegir</span>
                {genres.map((genre) => <button key={genre.slug} className={`genre-pill${selectedGenre === genre.slug ? ' genre-pill--selected' : ''}`} aria-pressed={selectedGenre === genre.slug} onClick={() => setSelectedGenre((current) => current === genre.slug ? '' : genre.slug)}>{genre.name}</button>)}
              </div>
            </div>
            <div className="duration-filter">
              <label htmlFor="duration-select" className="eyebrow">¿CUÁNTO TIEMPO TIENES?</label>
              <div className="select-wrap"><Clock3 size={15} /><select id="duration-select" value={maxDuration} onChange={(event) => setMaxDuration(Number(event.target.value))}><option value={0}>Sin límite</option><option value={90}>Hasta 90 min</option><option value={120}>Hasta 2 horas</option><option value={150}>Hasta 2½ horas</option></select><ChevronDown size={14} /></div>
            </div>
          </div>

          <div className="recommendations-block">
            {selectedGenre && !loadingRecommendations && !recommendationError && recommendationTmdb === 'unavailable' &&
              <p className="catalog-status" role="status">Parte del catálogo de TMDB no está disponible ahora.</p>}
            <div className="recommendations-heading"><h3>{selectedGenre ? `Recomendaciones de ${getGenreName(selectedGenre, genres)}${selectedMood ? ` · ${moods.find((mood) => mood.slug === selectedMood)?.label.toLowerCase()}` : ''}` : 'Tus recomendaciones'}</h3></div>
            {recommendationError ? <div className="api-error" role="alert"><span>No pudimos cargar esta selección: {recommendationError}</span><button onClick={retryRequests}>Reintentar <ArrowRight size={13} /></button></div> : !selectedGenre ? <div className="empty-inline">Elige un género para armar una recomendación a tu medida.</div> : loadingRecommendations && recommendations.length === 0 ? <div className="loading-row" role="status">Afinando la selección…</div> : recommendations.length > 0 ? <div className="movie-row movie-row--recommendations">{recommendations.slice(0, 5).map(({ movie, score, reasons }, index) => <MovieCard key={movie.id} movie={movie} genres={genres} onOpen={openMovie} rank={index} score={score} reason={reasons.slice(0, 2).join(' · ')} />)}</div> : <div className="empty-inline">No encontramos una recomendación con estos filtros. Prueba otro mood o género.</div>}
          </div>
        </section>

        <section className="catalog-section" id="catalogo" aria-labelledby="catalog-title">
          <div className="catalog-inner page-width">
            <div className="catalog-topline"><span><Film size={15} /> {visibleMovies.length} PELÍCULAS</span></div>
            <div className="catalog-heading"><div><h2 id="catalog-title">El catálogo <em>completo.</em></h2></div><div className="catalog-tools">
              <label className="search-box"><Search size={17} /><span className="sr-only">Buscar películas</span><input ref={searchRef} type="search" maxLength={120} placeholder="Buscar una película…" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} /><kbd>/</kbd></label>
              <label className="sort-select"><span className="sr-only">Ordenar películas</span><select value={sort} onChange={(event) => setSort(event.target.value as SortOrder)}><option value="title">Orden: A–Z</option><option value="year">Más recientes</option><option value="duration">Menor duración</option></select><ChevronDown size={14} /></label>
            </div></div>
            {genreError && <div className="api-error api-error--compact" role="alert"><span>No pudimos cargar los géneros: {genreError}</span><button onClick={retryRequests}>Reintentar <ArrowRight size={13} /></button></div>}
            <div className="catalog-filter-row">
              <div className="catalog-genres" role="group" aria-label="Filtrar catálogo por género"><button className={!selectedGenre ? 'active' : ''} aria-pressed={!selectedGenre} onClick={() => setSelectedGenre('')}>Todo</button>{genres.map((genre) => <button key={genre.slug} className={selectedGenre === genre.slug ? 'active' : ''} aria-pressed={selectedGenre === genre.slug} onClick={() => setSelectedGenre((current) => current === genre.slug ? '' : genre.slug)}>{genre.name}</button>)}</div>
              {selectedGenre && <button className="clear-filter" onClick={() => setSelectedGenre('')}>Quitar filtro <X size={13} /></button>}
            </div>
            {search.trim() && !loadingMovies && !catalogError && catalogTmdb !== 'available' &&
              <p className="catalog-status" role="status">{catalogTmdb === 'disabled'
                ? 'Búsqueda local. Falta configurar el acceso a TMDB.'
                : 'TMDB no está disponible. Mostramos los resultados locales.'}</p>}
            {catalogError ? <div className="api-error api-error--catalog" role="alert"><span className="api-error__icon"><Film size={17} /></span><div><strong>No pudimos conectar con el catálogo.</strong><p>{catalogError}</p><button onClick={retryRequests}>Reintentar solicitud <ArrowRight size={13} /></button></div></div> : loadingMovies && movies.length === 0 ? <div className="catalog-loading" role="status"><span className="spinner" /> Cargando el catálogo…</div> : visibleMovies.length > 0 ? <div className="movie-grid">{visibleMovies.map((movie) => <MovieCard key={movie.id} movie={movie} genres={genres} onOpen={openMovie} />)}</div> : <div className="empty-catalog"><span className="empty-catalog__icon"><Search size={21} /></span><h3>No encontramos esa película.</h3><p>Prueba con otro título o quita algún filtro.</p><button className="button button--quiet" onClick={() => { setSearchInput(''); setSelectedGenre('') }}>Limpiar búsqueda <ArrowRight size={15} /></button></div>}
            {(catalogPage > 1 || hasMore) && <nav className="catalog-pagination" aria-label="Páginas del catálogo">
              <button className="button button--glass" disabled={catalogPage === 1 || loadingMovies} onClick={() => changePage(catalogPage - 1)}>Anterior</button>
              <span aria-live="polite">Página {catalogPage}</span>
              <button className="button button--glass" disabled={!hasMore || loadingMovies} onClick={() => changePage(catalogPage + 1)}>Siguiente</button>
            </nav>}
          </div>
        </section>
      </main>

      <footer className="site-footer page-width">
        <a className="brand brand--footer" href="#inicio"><span className="brand__mark"><Clapperboard size={17} /></span><span>Cinéfilo<span className="brand__period">.</span></span></a>
        <a className="footer-credit" href="https://www.themoviedb.org/">
          <span>Datos y carátulas de</span><img src="/art/tmdb-logo.svg" alt="The Movie Database (TMDB)" width="100" />
        </a>
        <small className="catalog-status">This product uses the TMDB API but is not endorsed or certified by TMDB.</small>
      </footer>
      {activeMovie && <MovieDialog movie={activeMovie} genres={genres} loading={loadingDetail} error={detailError} onClose={closeMovie} />}
    </div>
  )
}

export default App
