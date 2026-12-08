import { useEffect, useRef } from 'react'
import * as THREE from 'three'

export type EarthquakeMarker = { lat: number; lon: number; mag: number; title: string }
export type GlobeTarget = { lat: number; lon: number }
export type CameraAction = { kind: 'center' | 'zoom-in' | 'zoom-out'; nonce: number }

type GlobeProps = {
  markers?: EarthquakeMarker[]
  mode?: '2D' | '3D'
  target?: GlobeTarget | null
  zoom?: number
  cameraAction?: CameraAction
  daylight?: boolean
}

const EARTH_TEXTURES = {
  day: 'https://threejs.org/examples/textures/planets/earth_day_2048.jpg',
  night: 'https://threejs.org/examples/textures/planets/earth_lights_2048.png',
  clouds: 'https://threejs.org/examples/textures/planets/earth_clouds_1024.png',
  normal: 'https://threejs.org/examples/textures/planets/earth_normal_2048.jpg',
  specular: 'https://threejs.org/examples/textures/planets/earth_specular_2048.jpg',
}

function latLonToVector(lat: number, lon: number, radius: number) {
  const phi = (90 - lat) * Math.PI / 180
  const theta = (lon + 180) * Math.PI / 180
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  )
}

export default function Globe({ markers = [], mode = '3D', target = null, zoom = 1, cameraAction = null, daylight = true }: GlobeProps) {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const scene = new THREE.Scene()
    scene.fog = new THREE.FogExp2('#06101e', 0.012)

    const camera = new THREE.PerspectiveCamera(38, host.clientWidth / host.clientHeight, 0.1, 100)
    camera.position.set(0, 0, mode === '3D' ? 4.15 / zoom : 5.25)

    if (cameraAction?.kind === 'zoom-in') camera.position.z = THREE.MathUtils.clamp(camera.position.z - 0.55, 2.75, 7.2)
    if (cameraAction?.kind === 'zoom-out') camera.position.z = THREE.MathUtils.clamp(camera.position.z + 0.55, 2.75, 7.2)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(host.clientWidth, host.clientHeight)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    host.appendChild(renderer.domElement)

    const earthGroup = new THREE.Group()
    earthGroup.rotation.y = -0.62
    scene.add(earthGroup)

    const textureLoader = new THREE.TextureLoader()
    textureLoader.setCrossOrigin('anonymous')

    const fallbackCanvas = document.createElement('canvas')
    fallbackCanvas.width = 2048
    fallbackCanvas.height = 1024
    const ctx = fallbackCanvas.getContext('2d')!
    const ocean = ctx.createLinearGradient(0, 0, 0, fallbackCanvas.height)
    ocean.addColorStop(0, '#071b38')
    ocean.addColorStop(0.5, '#0b3e62')
    ocean.addColorStop(1, '#061321')
    ctx.fillStyle = ocean
    ctx.fillRect(0, 0, fallbackCanvas.width, fallbackCanvas.height)

    const fallbackTexture = new THREE.CanvasTexture(fallbackCanvas)
    fallbackTexture.colorSpace = THREE.SRGBColorSpace

    const earthMaterial = new THREE.MeshPhongMaterial({
      map: fallbackTexture,
      specular: new THREE.Color('#64b8d1'),
      shininess: 18,
    })

    const dayTexture = textureLoader.load(
      EARTH_TEXTURES.day,
      texture => {
        texture.colorSpace = THREE.SRGBColorSpace
        earthMaterial.map = texture
        earthMaterial.needsUpdate = true
      },
    )
    dayTexture.name = 'earth-day-texture'

    textureLoader.load(EARTH_TEXTURES.normal, texture => {
      earthMaterial.normalMap = texture
      earthMaterial.needsUpdate = true
    })
    textureLoader.load(EARTH_TEXTURES.specular, texture => {
      earthMaterial.specularMap = texture
      earthMaterial.needsUpdate = true
    })

    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(1.65, 128, 128),
      earthMaterial,
    )
    earthGroup.add(earth)

    // A small cloud sphere gives the Earth its dynamic low-atmosphere volume.
    const cloudTexture = textureLoader.load(EARTH_TEXTURES.clouds)
    const clouds = new THREE.Mesh(
      new THREE.SphereGeometry(1.672, 96, 96),
      new THREE.MeshPhongMaterial({ map: cloudTexture, transparent: true, opacity: 0.43, depthWrite: false, blending: THREE.NormalBlending }),
    )
    earthGroup.add(clouds)

    // Night lights and atmospheric shell.
    const nightTexture = textureLoader.load(EARTH_TEXTURES.night, texture => { texture.colorSpace = THREE.SRGBColorSpace })
    const nightSide = new THREE.Mesh(
      new THREE.SphereGeometry(1.655, 96, 96),
      new THREE.MeshBasicMaterial({ map: nightTexture, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false }),
    )
    earthGroup.add(nightSide)

    const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.76, 96, 96),
      new THREE.ShaderMaterial({
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vWorldPosition;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            vec4 worldPosition = modelMatrix * vec4(position, 1.0);
            vWorldPosition = worldPosition.xyz;
            gl_Position = projectionMatrix * viewMatrix * worldPosition;
          }
        `,
        fragmentShader: `
          varying vec3 vNormal;
          varying vec3 vWorldPosition;
          void main() {
            vec3 viewDirection = normalize(cameraPosition - vWorldPosition);
            float rim = 1.0 - max(dot(normalize(vNormal), viewDirection), 0.0);
            float glow = pow(rim, 3.2);
            gl_FragColor = vec4(0.18, 0.68, 1.0, glow * 0.72);
          }
        `,
        transparent: true,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    earthGroup.add(atmosphere)

    const ambient = new THREE.AmbientLight('#6f91a8', 0.32)
    scene.add(ambient)
    const sun = new THREE.DirectionalLight('#fff5d6', 4.2)
    sun.position.set(-4, 2.5, 5)
    scene.add(sun)

    const markerGroup = new THREE.Group()
    markers.forEach(marker => {
      const position = latLonToVector(marker.lat, marker.lon, 1.69)
      const radius = 0.012 + Math.min(Math.max(marker.mag, 0), 8) * 0.0032
      const color = marker.mag >= 6 ? '#ff5d78' : marker.mag >= 5 ? '#ffad5c' : '#66d9ff'
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 14, 14),
        new THREE.MeshBasicMaterial({ color }),
      )
      dot.position.copy(position)
      dot.userData.title = marker.title
      markerGroup.add(dot)

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(radius * 1.5, radius * 2.3, 24),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }),
      )
      ring.position.copy(position)
      ring.lookAt(new THREE.Vector3(0, 0, 0))
      ring.rotateX(Math.PI)
      markerGroup.add(ring)
    })
    earthGroup.add(markerGroup)

    // Public Natural Earth country boundaries, drawn directly onto the globe.
    const borderGroup = new THREE.Group()
    borderGroup.name = 'country-borders'
    earthGroup.add(borderGroup)
    fetch('https://raw.githubusercontent.com/datasets/geo-countries/master/data/countries.geojson')
      .then(response => response.ok ? response.json() : Promise.reject(new Error('Boundary service unavailable')))
      .then(data => {
        if (!data?.features) return
        const borderPositions: number[] = []
        for (const feature of data.features) {
          const geometries = feature.geometry?.type === 'Polygon'
            ? [feature.geometry.coordinates]
            : feature.geometry?.type === 'MultiPolygon'
              ? feature.geometry.coordinates
              : []
          for (const polygon of geometries) {
            for (const ring of polygon) {
              for (let i = 0; i < ring.length - 1; i++) {
                const a = latLonToVector(ring[i][1], ring[i][0], 1.674)
                const b = latLonToVector(ring[i + 1][1], ring[i + 1][0], 1.674)
                borderPositions.push(a.x, a.y, a.z, b.x, b.y, b.z)
              }
            }
          }
        }
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(borderPositions, 3))
        borderGroup.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
          color: '#73c6e5', transparent: true, opacity: 0.48,
        })))
      })
      .catch(() => { /* The real Earth remains usable if border data is unavailable. */ })

    // Milky, low-noise star field around the Earth.
    const starsGeometry = new THREE.BufferGeometry()
    const starPositions: number[] = []
    const starColors: number[] = []
    for (let i = 0; i < 1800; i++) {
      const r = 9 + Math.random() * 18
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      starPositions.push(r * Math.sin(phi) * Math.cos(theta), r * Math.sin(phi) * Math.sin(theta), r * Math.cos(phi))
      const blue = 0.72 + Math.random() * 0.28
      starColors.push(0.48, 0.72, blue)
    }
    starsGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3))
    starsGeometry.setAttribute('color', new THREE.Float32BufferAttribute(starColors, 3))
    scene.add(new THREE.Points(starsGeometry, new THREE.PointsMaterial({ size: 0.018, vertexColors: true, transparent: true, opacity: 0.72 })))

    let dragging = false
    let previousX = 0
    let previousY = 0
    let targetRotationX = 0
    let targetRotationY = -0.62
    let userInteracting = false

    if (target) {
      targetRotationX = THREE.MathUtils.clamp(THREE.MathUtils.degToRad(-target.lat), -1.25, 1.25)
      targetRotationY = THREE.MathUtils.degToRad(-target.lon)
      earthGroup.rotation.x = targetRotationX
      earthGroup.rotation.y = targetRotationY
      userInteracting = true
    }

    const pointerDown = (event: PointerEvent) => {
      dragging = true
      userInteracting = true
      previousX = event.clientX
      previousY = event.clientY
    }
    const pointerMove = (event: PointerEvent) => {
      if (!dragging) return
      targetRotationY += (event.clientX - previousX) * 0.0048
      targetRotationX += (event.clientY - previousY) * 0.0032
      targetRotationX = THREE.MathUtils.clamp(targetRotationX, -1.25, 1.25)
      previousX = event.clientX
      previousY = event.clientY
    }
    const pointerUp = () => { dragging = false }
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      camera.position.z = THREE.MathUtils.clamp(camera.position.z + event.deltaY * 0.002, 2.75, 7.2)
      userInteracting = true
    }

    renderer.domElement.style.cursor = 'grab'
    renderer.domElement.addEventListener('pointerdown', pointerDown)
    renderer.domElement.addEventListener('pointermove', pointerMove)
    renderer.domElement.addEventListener('pointerup', pointerUp)
    renderer.domElement.addEventListener('pointerleave', pointerUp)
    renderer.domElement.addEventListener('wheel', wheel, { passive: false })

    let frame = 0
    const animate = () => {
      frame = requestAnimationFrame(animate)
      clouds.rotation.y += 0.00008
      earth.rotation.y += 0.000012
      if (!dragging && !userInteracting) {
        earthGroup.rotation.y += 0.00022
        targetRotationY = earthGroup.rotation.y
      }
      earthGroup.rotation.x += (targetRotationX - earthGroup.rotation.x) * 0.07
      earthGroup.rotation.y += (targetRotationY - earthGroup.rotation.y) * 0.07
      renderer.render(scene, camera)
    }
    animate()

    const resize = () => {
      camera.aspect = host.clientWidth / host.clientHeight
      camera.updateProjectionMatrix()
      renderer.setSize(host.clientWidth, host.clientHeight)
    }
    window.addEventListener('resize', resize)

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
      renderer.domElement.removeEventListener('pointerdown', pointerDown)
      renderer.domElement.removeEventListener('pointermove', pointerMove)
      renderer.domElement.removeEventListener('pointerup', pointerUp)
      renderer.domElement.removeEventListener('pointerleave', pointerUp)
      renderer.domElement.removeEventListener('wheel', wheel)
      renderer.dispose()
      if (renderer.domElement.parentElement === host) host.removeChild(renderer.domElement)
    }
  }, [markers, mode, target, zoom, cameraAction, daylight])

  return <div ref={hostRef} className="globe-canvas" aria-label="Interactive realistic 3D Earth globe" />
}
