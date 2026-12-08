import express from 'express'
import cors from 'cors'
import { createServer } from 'node:http'
import { Server } from 'socket.io'

const app = express()
const httpServer = createServer(app)
const io = new Server(httpServer, { cors: { origin: '*' } })
app.use(cors())
app.use(express.json())

const cache = new Map()
const getCached = async (key, url, ttl = 60000) => {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.time < ttl) return hit.data
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Upstream returned ${response.status}`)
  const data = await response.json()
  cache.set(key, { time: Date.now(), data })
  return data
}

app.get('/api/health', (_req, res) => res.json({ status: 'operational', timestamp: new Date().toISOString() }))
app.get('/api/earthquakes', async (_req, res) => {
  try {
    const data = await getCached('earthquakes', 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_month.geojson')
    res.json({ source: 'USGS', updatedAt: new Date().toISOString(), data })
  } catch (error) { res.status(502).json({ error: 'USGS upstream unavailable', source: 'USGS' }) }
})
app.get('/api/weather', async (req, res) => {
  const latitude = Number(req.query.latitude ?? 42.3601)
  const longitude = Number(req.query.longitude ?? -71.0589)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return res.status(400).json({ error: 'Invalid coordinates' })
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,wind_speed_10m,weather_code`
    const data = await getCached(`weather:${latitude}:${longitude}`, url)
    res.json({ source: 'Open-Meteo', updatedAt: new Date().toISOString(), data })
  } catch (error) { res.status(502).json({ error: 'Open-Meteo upstream unavailable', source: 'Open-Meteo' }) }
})
app.get('/api/news', async (_req, res) => {
  try {
    const data = await getCached('news', 'https://api.gdeltproject.org/api/v2/doc/doc?query=(earthquake%20OR%20climate)&mode=ArtList&format=json&maxrecords=8')
    res.json({ source: 'GDELT', updatedAt: new Date().toISOString(), data })
  } catch (error) { res.status(502).json({ error: 'GDELT upstream unavailable', source: 'GDELT' }) }
})

app.get('/api/settings', (_req, res) => res.json({ theme: 'dark', units: 'metric', notifications: true }))
app.put('/api/settings', (req, res) => res.json({ saved: true, settings: req.body }))

io.on('connection', socket => {
  socket.emit('nexus-status', { status: 'connected', timestamp: new Date().toISOString() })
})

const port = Number(process.env.PORT ?? 3001)
httpServer.listen(port, () => console.log(`NEXUS API listening on http://localhost:${port}`))
