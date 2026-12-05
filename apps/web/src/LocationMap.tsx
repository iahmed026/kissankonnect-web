import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export default function LocationMap({ latitude,longitude,label,onPick }:{
  latitude:string;longitude:string;label:string;onPick:(latitude:string,longitude:string)=>void
}){
  const container=useRef<HTMLDivElement>(null)
  const map=useRef<L.Map|null>(null)
  const marker=useRef<L.CircleMarker|null>(null)
  const pick=useRef(onPick)
  useEffect(()=>{pick.current=onPick},[onPick])
  useEffect(()=>{
    if(!container.current)return
    const instance=L.map(container.current,{scrollWheelZoom:false}).setView([30.3,70.5],5)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(instance)
    instance.on('click',(event:L.LeafletMouseEvent)=>{
      pick.current(event.latlng.lat.toFixed(6),event.latlng.lng.toFixed(6))
    })
    map.current=instance
    const resize = new ResizeObserver(() => instance.invalidateSize())
    resize.observe(container.current)
    return () => {
      resize.disconnect()
      instance.remove()
      map.current = null
      marker.current = null
    }
  },[])
  useEffect(()=>{
    if(!map.current||!latitude||!longitude)return
    const lat=Number(latitude),lon=Number(longitude)
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return
    const point:L.LatLngTuple=[lat,lon]
    if(!marker.current){
      marker.current=L.circleMarker(point,{radius:8,color:'#17452e',fillOpacity:.8}).addTo(map.current)
      map.current.setView(point,Math.max(10,map.current.getZoom()))
    }else marker.current.setLatLng(point)
  },[latitude,longitude])
  return <div ref={container} className="location-map" aria-label={label}/>
}

