import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Activity, AlertTriangle, BrainCircuit, ChevronLeft, ChevronRight, CloudSun,
  Crosshair, Expand, Globe2, Layers3, LayoutGrid, Maximize2, Newspaper,
  Radio, Satellite, Search, Settings, ShipWheel, SlidersHorizontal, Sun, Zap,
  ZoomIn, ZoomOut, Bell, Database, Thermometer, Wind
} from 'lucide-react'
import Globe, { type EarthquakeMarker, type CameraAction } from './components/Globe'
import './App.css'

type ModuleName = 'GLOBAL MAP' | 'SPACE & SATELLITES' | 'EARTHQUAKES' | 'WEATHER' | 'GLOBAL NEWS' | 'EARTH INFRASTRUCTURE' | 'ANALYTICS' | 'ALERTS' | 'AI ASSISTANT'
type Quake = { id: string; mag: number; place: string; time: number; lat: number; lon: number; depth: number }

const navItems: { label: ModuleName; icon: typeof Globe2 }[] = [
  { label: 'GLOBAL MAP', icon: Globe2 }, { label: 'SPACE & SATELLITES', icon: Satellite },
  { label: 'EARTHQUAKES', icon: Activity }, { label: 'WEATHER', icon: CloudSun },
  { label: 'GLOBAL NEWS', icon: Newspaper }, { label: 'EARTH INFRASTRUCTURE', icon: ShipWheel },
  { label: 'ANALYTICS', icon: LayoutGrid }, { label: 'ALERTS', icon: Bell },
  { label: 'AI ASSISTANT', icon: BrainCircuit },
]

const demoMarkers: EarthquakeMarker[] = [
  { lat: 36.2, lon: 138.5, mag: 5.4, title: 'USGS data unavailable — reference marker' },
  { lat: -18.1, lon: -175.2, mag: 5.8, title: 'USGS data unavailable — reference marker' },
]

function App() {
  const [active, setActive] = useState<ModuleName>('GLOBAL MAP')
  const [collapsed, setCollapsed] = useState(false)
  const [mode, setMode] = useState<'2D' | '3D'>('3D')
  const [utc, setUtc] = useState(new Date())
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState('NORTH ATLANTIC')
  const [coords, setCoords] = useState('42.3601° N  /  71.0589° W')
  const [quakes, setQuakes] = useState<Quake[]>([])
  const [weather, setWeather] = useState<{ temperature: number; wind: number; code: number } | null>(null)
  const [news, setNews] = useState<{ title: string; url: string; domain: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [dateOffset, setDateOffset] = useState(0)
  const [globeTarget, setGlobeTarget] = useState<{ lat: number; lon: number } | null>(null)
  const [cameraAction, setCameraAction] = useState<CameraAction>({ kind: 'center', nonce: 0 })
  const [daylight, setDaylight] = useState(true)

  useEffect(() => {
    const timer = setInterval(() => setUtc(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const quakeResponse = await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_month.geojson')
        if (quakeResponse.ok) {
          const data = await quakeResponse.json()
          const items: Quake[] = data.features.slice(0, 12).map((feature: any) => ({
            id: feature.id,
            mag: feature.properties.mag ?? 0,
            place: feature.properties.place ?? 'Location unavailable',
            time: feature.properties.time,
            lat: feature.geometry.coordinates[1], lon: feature.geometry.coordinates[0],
            depth: feature.geometry.coordinates[2] ?? 0,
          }))
          if (!cancelled) setQuakes(items)
        }
      } catch { /* API state is handled below */ }

      try {
        const response = await fetch('https://api.open-meteo.com/v1/forecast?latitude=42.3601&longitude=-71.0589&current=temperature_2m,wind_speed_10m,weather_code')
        if (response.ok) {
          const data = await response.json()
          if (!cancelled) setWeather({ temperature: data.current.temperature_2m, wind: data.current.wind_speed_10m, code: data.current.weather_code })
        }
      } catch { /* Demo state remains */ }

      try {
        const response = await fetch('https://api.gdeltproject.org/api/v2/doc/doc?query=(earthquake%20OR%20climate)&mode=ArtList&format=json&maxrecords=8')
        if (response.ok) {
          const data = await response.json()
          if (!cancelled) setNews((data.articles ?? []).slice(0, 5).map((article: any) => ({ title: article.title, url: article.url, domain: article.domain })))
        }
      } catch { /* Demo state remains */ }
      if (!cancelled) setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [])

  const markers = useMemo<EarthquakeMarker[]>(() => quakes.length
    ? quakes.map(q => ({ lat: q.lat, lon: q.lon, mag: q.mag, title: `${q.place} — M${q.mag.toFixed(1)}` }))
    : demoMarkers, [quakes])

  const runSearch = async () => {
    const term = search.trim()
    if (!term) return
    setSelected(term.toUpperCase())
    try {
      const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(term)}&count=1&language=en&format=json`)
      if (response.ok) {
        const data = await response.json()
        const place = data.results?.[0]
        if (place) {
          setSelected(place.name.toUpperCase())
          setCoords(`${place.latitude.toFixed(4)}°  /  ${place.longitude.toFixed(4)}°`)
          setGlobeTarget({ lat: place.latitude, lon: place.longitude })
          const weatherResponse = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,wind_speed_10m,weather_code`)
          if (weatherResponse.ok) {
            const weatherData = await weatherResponse.json()
            setWeather({ temperature: weatherData.current.temperature_2m, wind: weatherData.current.wind_speed_10m, code: weatherData.current.weather_code })
          }
        }
      }
    } catch { /* Preserve last valid location */ }
  }

  const fullscreen = () => document.documentElement.requestFullscreen?.()

  return (
    <div className="nexus-app">
      <header className="topbar">
        <button className="brand" onClick={() => setActive('GLOBAL MAP')} aria-label="Nexus Global home">
          <div className="brand-mark"><Globe2 size={20} /></div>
          <div><strong>NEXUS</strong><span>GLOBAL</span></div>
        </button>
        <div className="search-box">
          <Search size={15} />
          <input value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && runSearch()} placeholder="Search country or city" />
          <kbd>⌘ K</kbd>
        </div>
        <div className="top-actions">
          <div className="utc"><span>UTC</span><strong>{utc.toISOString().slice(11,19)}</strong></div>
          <div className="connection"><i /><span>CONNECTED</span></div>
          <button className="icon-button" title="Settings"><Settings size={17} /></button>
          <button className="icon-button" onClick={fullscreen} title="Fullscreen"><Expand size={17} /></button>
        </div>
      </header>

      <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
        <button className="collapse" onClick={() => setCollapsed(v => !v)}>{collapsed ? <ChevronRight /> : <ChevronLeft />}</button>
        <nav>
          {navItems.map(({ label, icon: Icon }) => (
            <button key={label} className={active === label ? 'active' : ''} onClick={() => setActive(label)} title={label}>
              <Icon size={18} /><span>{label}</span>
              {active === label && <i />}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot"><Database size={14} /><span>DATA LINK<br/><strong>OPERATIONAL</strong></span></div>
      </aside>

      <main className="workspace">
        <div className="globe-stage">
          <Globe markers={markers} mode={mode} target={globeTarget} cameraAction={cameraAction} daylight={daylight} />
          <div className="scanline" />
          <div className="stage-heading"><span>SENSOR FUSION / LIVE VIEW</span><strong>{selected}</strong></div>
          <div className="map-tools">
            <button onClick={() => setMode(mode === '3D' ? '2D' : '3D')}><Layers3 size={15} /><span>{mode}</span></button>
            <button title="Zoom in" onClick={() => setCameraAction(a => ({ kind: 'zoom-in', nonce: a.nonce + 1 }))}><ZoomIn size={16} /></button>
            <button title="Zoom out" onClick={() => setCameraAction(a => ({ kind: 'zoom-out', nonce: a.nonce + 1 }))}><ZoomOut size={16} /></button>
            <button title="Center view" onClick={() => { setGlobeTarget(null); setCameraAction(a => ({ kind: 'center', nonce: a.nonce + 1 })) }}><Crosshair size={16} /></button>
          </div>
          <div className="layer-switch"><Sun size={14} /><span>DAYLIGHT</span><button className={`toggle ${daylight ? 'on' : ''}`} onClick={() => setDaylight(v => !v)}><i /></button></div>

          <AnimatePresence mode="wait">
            {active !== 'GLOBAL MAP' && (
              <motion.section key={active} className="module-panel" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}>
                <ModuleView active={active} quakes={quakes} weather={weather} news={news} loading={loading} />
              </motion.section>
            )}
          </AnimatePresence>
        </div>

        <aside className="right-panel">
          <div className="panel-header"><div><span>LOCATION INTELLIGENCE</span><strong>{selected}</strong></div><button><SlidersHorizontal size={15} /></button></div>
          <div className="location-status"><span className="live-dot" /> ACTIVE MONITORING</div>
          <div className="coord-box"><span>GEOGRAPHIC COORDINATES</span><strong>{coords}</strong></div>
          <div className="metric-grid">
            <div><Thermometer size={15}/><span>TEMP</span><strong>{weather ? `${weather.temperature.toFixed(1)}°C` : '—'}</strong></div>
            <div><Wind size={15}/><span>WIND</span><strong>{weather ? `${weather.wind.toFixed(1)} km/h` : '—'}</strong></div>
          </div>
          <div className="section-title"><span>RECENT SIGNALS</span><em>{loading ? 'UPDATING' : 'LIVE / USGS'}</em></div>
          <div className="signal-list">
            {quakes.length ? quakes.slice(0,4).map(q => (
              <button key={q.id} className="signal" onClick={() => { setCoords(`${q.lat.toFixed(2)}°  /  ${q.lon.toFixed(2)}°`); setSelected(q.place.toUpperCase()); setGlobeTarget({ lat: q.lat, lon: q.lon }) }}>
                <span className={`magnitude ${q.mag >= 6 ? 'high' : ''}`}>{q.mag.toFixed(1)}</span>
                <div><strong>{q.place}</strong><small>{new Date(q.time).toLocaleDateString()} · DEPTH {q.depth.toFixed(0)} KM</small></div>
              </button>
            )) : <div className="demo-state"><AlertTriangle size={14}/><span>USGS live feed unavailable.<br/>No live events displayed.</span></div>}
          </div>
          <div className="source"><span>SOURCE</span><strong>USGS · OPEN-METEO · GDELT</strong></div>
        </aside>
      </main>

      <footer className="timeline">
        <div className="timeline-title"><Radio size={13}/><span>EVENT TIMELINE</span><strong>2026</strong></div>
        <div className="timeline-track">
          <button onClick={() => setDateOffset(v => v - 1)}><ChevronLeft size={14}/></button>
          <div className="ticks">{['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'].map((m,i)=><div key={m} className={i===11-dateOffset ? 'selected' : ''}><span>{m}</span>{i%3===0&&<i/>}</div>)}</div>
          <button onClick={() => setDateOffset(v => v + 1)}><ChevronRight size={14}/></button>
        </div>
        <div className="timeline-date"><span>SELECTED DATE</span><strong>DEC 08, 2026</strong></div>
      </footer>
    </div>
  )
}

function ModuleView({ active, quakes, weather, news, loading }: { active: ModuleName; quakes: Quake[]; weather: {temperature:number;wind:number;code:number}|null; news:{title:string;url:string;domain:string}[]; loading:boolean }) {
  if (active === 'EARTHQUAKES') return <><PanelTitle active={active}/><div className="quake-summary"><div><span>SIGNIFICANT EVENTS</span><strong>{loading ? '—' : quakes.length}</strong></div><div><span>MAX MAGNITUDE</span><strong>{quakes.length ? quakes[0].mag.toFixed(1) : '—'}</strong></div></div><div className="module-list">{quakes.slice(0,5).map(q=><div key={q.id}><b>M{q.mag.toFixed(1)}</b><span>{q.place}</span><small>{new Date(q.time).toLocaleTimeString()}</small></div>)}</div></>
  if (active === 'WEATHER') return <><PanelTitle active={active}/><div className="weather-hero"><CloudSun size={40}/><div><strong>{weather ? `${weather.temperature.toFixed(1)}°C` : 'NO LIVE DATA'}</strong><span>{weather ? `Wind ${weather.wind.toFixed(1)} km/h` : 'Open-Meteo unavailable'}</span></div></div><div className="weather-chart">{[32,38,35,44,41,52,48].map((v,i)=><i key={i} style={{height:`${v}%`}}/> )}</div></>
  if (active === 'GLOBAL NEWS') return <><PanelTitle active={active}/><div className="news-list">{news.length ? news.map((n,i)=><a key={i} href={n.url} target="_blank" rel="noreferrer"><span>{n.domain}</span><strong>{n.title}</strong></a>) : <div className="demo-state">GDELT live feed unavailable. No fabricated headlines are shown.</div>}</div></>
  if (active === 'AI ASSISTANT') return <><PanelTitle active={active}/><div className="assistant"><div className="assistant-message"><BrainCircuit size={16}/><p>I can summarize verified USGS, Open-Meteo, GDELT, and NASA public data. Ask about current events or compare conditions.</p></div><div className="prompt-row"><button>Summarize earthquakes</button><button>Weather comparison</button></div><div className="assistant-input"><input placeholder="Ask about global intelligence…"/><button><Zap size={15}/></button></div></div></>
  if (active === 'ALERTS') return <><PanelTitle active={active}/><div className="toggle-list"><label>Significant earthquakes <button className="toggle on"><i/></button></label><label>Severe weather <button className="toggle"><i/></button></label><label>Environmental events <button className="toggle"><i/></button></label></div></>
  if (active === 'ANALYTICS') return <><PanelTitle active={active}/><div className="bar-chart"><span><i style={{height:'48%'}}/><b>EQ</b></span><span><i style={{height:'72%'}}/><b>WX</b></span><span><i style={{height:'38%'}}/><b>EVT</b></span><span><i style={{height:'58%'}}/><b>ENV</b></span></div></>
  return <><PanelTitle active={active}/><div className="module-description"><Satellite size={28}/><p>{active === 'SPACE & SATELLITES' ? 'NASA Earth observation and public satellite imagery are available through source-specific services. Configure satellite catalog access in production.' : 'Submarine cable and infrastructure overlays require verified vector data. This map is currently in source-validation mode.'}</p></div></>
}

function PanelTitle({ active }: { active: ModuleName }) {
  return <div className="panel-title"><span>{active}</span><button><Maximize2 size={14}/></button></div>
}

export default App
