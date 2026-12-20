import React, { useEffect, useRef, useState } from 'react';
import maplibre from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { mapStyle } from './data.js';

const catIcon = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11 3.5 4l5.6 3.2a12 12 0 0 1 5.8 0L20.5 4l-.5 7c1 1.3 1.1 2.3 1.1 3.6 0 3.6-4.1 6.1-9.1 6.1s-9.1-2.5-9.1-6.1c0-1.3.1-2.3 1.1-3.6Z"/><path d="M8 13h.1m7.8 0h.1m-5 3 1 .7 1-.7"/></svg>';
const empty = { type: 'FeatureCollection', features: [] };

function points(sightings) {
  return {
    type: 'FeatureCollection',
    features: sightings.map(({ id, longitude, latitude }) => ({
      type: 'Feature', properties: { id }, geometry: { type: 'Point', coordinates: [longitude, latitude] },
    })),
  };
}

function getStyle(container) {
  const css = getComputedStyle(container);
  const color = (name) => css.getPropertyValue(name).trim();
  return {
    version: 8,
    sources: { world: { type: 'geojson', data: '/world.geojson', attribution: 'Natural Earth' } },
    layers: [
      { id: 'water', type: 'background', paint: { 'background-color': color('--color-blue') } },
      { id: 'land', type: 'fill', source: 'world', paint: { 'fill-color': color('--color-cream') } },
      { id: 'borders', type: 'line', source: 'world', paint: { 'line-color': color('--color-sage'), 'line-opacity': 0.45 } },
    ],
  };
}

export default function WorldMap({ sightings = [], onOpen, center, onPick, mapRef }) {
  const container = useRef(null);
  const current = useRef(null);
  const state = useRef(null);
  const [error, setError] = useState('');
  const picking = Boolean(onPick);
  state.current = { sightings, onOpen, onPick, center };

  useEffect(() => {
    let map;
    try {
      map = new maplibre.Map({
        container: container.current, style: mapStyle ?? getStyle(container.current),
        center: center ?? [12, 19], zoom: center ? 12 : Math.max(0.65, Math.log2(container.current.clientWidth / 512)),
        maxZoom: 18, maxPitch: 0, renderWorldCopies: true,
      });
    } catch {
      setError('The interactive map could not start on this device.');
      return;
    }
    current.current = map;
    if (mapRef) mapRef.current = map;
    map.addControl(new maplibre.NavigationControl({ showCompass: false }), 'top-right');
    const markers = new Map();
    let markerRecords;
    const scheduled = { frame: 0 };
    const updateMarkers = () => {
      const source = map.getSource('cats');
      if (!source || !map.isSourceLoaded('cats')) return;
      if (markerRecords !== state.current.sightings) {
        markers.forEach((marker) => marker.remove());
        markers.clear();
        markerRecords = state.current.sightings;
      }
      const visible = new Set();
      const records = new Map(state.current.sightings.map((item) => [item.id, item]));
      for (const feature of map.queryRenderedFeatures({ layers: ['cat-targets'] })) {
        const { cluster_id: cluster, point_count: count, id } = feature.properties;
        const key = cluster == null ? id : `cluster-${cluster}`;
        if (visible.has(key)) continue;
        visible.add(key);
        if (markers.has(key)) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = count ? 'marker marker-count' : 'marker';
        button.setAttribute('aria-label', count ? `Open gallery of ${count} sightings` : 'Open cat sighting');
        if (count) button.textContent = count;
        else button.innerHTML = catIcon;
        button.addEventListener('click', async (event) => {
          event.stopPropagation();
          if (cluster == null) {
            const item = state.current.sightings.find((record) => record.id === id);
            if (item) state.current.onOpen([item]);
            return;
          }
          try {
            const firstPage = await source.getClusterLeaves(cluster, 100, 0);
            const items = firstPage.map((leaf) => records.get(leaf.properties.id)).filter(Boolean);
            for (let offset = 100; offset < count; offset += 100) {
              const page = await source.getClusterLeaves(cluster, 100, offset);
              items.push(...page.map((leaf) => records.get(leaf.properties.id)).filter(Boolean));
            }
            if (items.length) state.current.onOpen(items);
          } catch {
            setError('The gallery changed. Select the marker again.');
          }
        });
        const marker = new maplibre.Marker({ element: button }).setLngLat(feature.geometry.coordinates).addTo(map);
        markers.set(key, marker);
      }
      for (const [key, marker] of markers) {
        if (!visible.has(key)) {
          marker.remove();
          markers.delete(key);
        }
      }
    };
    const schedule = () => {
      cancelAnimationFrame(scheduled.frame);
      scheduled.frame = requestAnimationFrame(updateMarkers);
    };
    map.on('style.load', () => {
      const blue = getComputedStyle(container.current).getPropertyValue('--color-blue').trim();
      for (const layer of map.getStyle().layers) {
        if (layer.type === 'fill' && layer['source-layer'] === 'water') map.setPaintProperty(layer.id, 'fill-color', blue);
      }
      if (!picking && !map.getSource('cats')) {
        map.addSource('cats', {
          type: 'geojson', data: points(state.current.sightings), cluster: true, clusterRadius: 39, clusterMaxZoom: 18,
        });
        map.addLayer({ id: 'cat-targets', type: 'circle', source: 'cats', paint: { 'circle-radius': 22, 'circle-opacity': 0 } });
        schedule();
      }
    });
    if (!picking) {
      map.on('move', schedule);
      map.on('idle', schedule);
    } else {
      map.on('moveend', (event) => {
        if (!event.originalEvent && !event.picked) return;
        if (event.originalEvent?.type === 'resize') return;
        const { lng, lat } = map.getCenter().wrap();
        state.current.onPick([lng, lat]);
      });
      map.on('click', ({ lngLat }) => map.easeTo({ center: lngLat.wrap(), duration: 170 }, { picked: true }));
    }
    let fallback = false;
    map.on('error', () => {
      if (mapStyle && !map.isStyleLoaded() && !map.getSource('world') && !fallback) {
        fallback = true;
        setError('Street tiles are unavailable. Showing the world overview.');
        map.setStyle(getStyle(container.current));
      }
    });
    return () => {
      cancelAnimationFrame(scheduled.frame);
      markers.forEach((marker) => marker.remove());
      map.remove();
      current.current = null;
      if (mapRef) mapRef.current = null;
    };
  }, [picking, mapRef]);

  useEffect(() => {
    const source = current.current?.getSource('cats');
    source?.setData(sightings.length ? points(sightings) : empty);
  }, [sightings]);

  useEffect(() => {
    if (!picking || !center || !current.current) return;
    current.current.jumpTo({ center, zoom: 12 });
  }, [center, picking]);

  return <div className={`map-frame ${picking ? 'map-picker' : ''}`}>
    <div className="map-canvas" ref={container} aria-label={picking ? 'Choose a photo location' : 'World map of cat sightings'} />
    {picking && <div className="crosshair" aria-hidden="true">+</div>}
    {error && <p className="map-error" role="status">{error}</p>}
  </div>;
}
