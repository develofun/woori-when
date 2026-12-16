import { useEffect, useState } from 'react'
import { MapContainer, TileLayer, Marker, Tooltip, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Venue } from './VenueDialog'
function FitPlaces({ venues }: { venues: Venue[] }) {
  const map = useMap()
  useEffect(() => {
    map.invalidateSize()
    if (!venues.length) return
    const coords: L.LatLngTuple[] = venues.map(p => [p.lat, p.lng])
    map.fitBounds(L.latLngBounds(coords), { padding: [40, 40], maxZoom: 15, animate: false })
  }, [map, venues])
  return null
}
export default function PlaceMap({ venues, onSelect }: { venues: Venue[]; onSelect: (p: Venue) => void }) {
  const [failed, setFailed] = useState(false)
  const center: L.LatLngTuple = venues.length ? [venues[0].lat, venues[0].lng] : [37.545, 127.00]
  return <div className="map-cover" aria-label="추천 장소 지도">
    <MapContainer className="venue-map" center={center} zoom={12} scrollWheelZoom={false}>
      <TileLayer url="https://tiles.osm.kr/hot/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
        eventHandlers={{ tileerror: () => setFailed(true), tileload: () => setFailed(false) }} />
      <FitPlaces venues={venues} />
      {venues.map((p, i) => <Marker key={p.id} position={[p.lat, p.lng]} title={p.name}
        icon={L.divIcon({ className: 'venue-marker', html: `<span>${i + 1}</span>`,
          iconSize: [32, 32], iconAnchor: [16, 32] })}
        eventHandlers={{ click: () => onSelect(p) }}><Tooltip>{p.name}</Tooltip></Marker>)}
    </MapContainer>
    {failed && <span className="map-notice">지도 배경을 불러오지 못했어요. 마커와 목록은 사용할 수 있어요.</span>}
  </div>
}
