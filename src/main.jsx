import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { photoLocation } from './photoLocation.js';
import WorldMap from './WorldMap.jsx';
import { api, listPublished, mapStyle, photoUrl, supabase } from './data.js';
import './theme.css';

function CatIcon({ size = 27 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none"
    stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 11 3.5 4l5.6 3.2a12 12 0 0 1 5.8 0L20.5 4l-.5 7c1 1.3 1.1 2.3 1.1 3.6 0 3.6-4.1 6.1-9.1 6.1s-9.1-2.5-9.1-6.1c0-1.3.1-2.3 1.1-3.6Z" />
    <path d="M8 13h.1m7.8 0h.1m-5 3 1 .7 1-.7" />
  </svg>;
}

function Gallery({ items, onClose }) {
  const dialog = useRef(null);
  const [index, setIndex] = useState(0);
  const item = items[index];
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return <dialog className="gallery" ref={dialog} aria-label="Cat photos"
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => { if (event.target === dialog.current) onClose(); }}>
    <div className="gallery-content">
      <header className="gallery-header">
        <h2>{item.label ?? 'Cat sighting'}</h2>
        <button type="button" className="icon-button" aria-label="Close gallery" onClick={onClose}>×</button>
      </header>
      <img className="gallery-photo" src={photoUrl(item)} alt={item.label ? `Cat photographed in ${item.label}` : 'Uploaded cat photo'} />
      {item.story && <p className="story">{item.story}</p>}
      {item.credit && <p className="credit">
        <a href={item.source} target="_blank" rel="noreferrer">{item.credit}</a> · Resized
        {item.license && <> · <a href={item.license} target="_blank" rel="noreferrer">License</a></>}
      </p>}
      {items.length > 1 && <div className="gallery-nav">
        <button onClick={() => setIndex((index + items.length - 1) % items.length)}>Previous</button>
        <span aria-live="polite">{index + 1} of {items.length}</span>
        <button onClick={() => setIndex((index + 1) % items.length)}>Next</button>
      </div>}
    </div>
  </dialog>;
}

function Home({ session }) {
  const [sightings, setSightings] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [gallery, setGallery] = useState(null);
  const map = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    listPublished(controller.signal).then((items) => {
      if (!controller.signal.aborted) setSightings(items);
    }).catch((reason) => {
      if (!controller.signal.aborted) setError(reason.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);
  return <main className="home">
    <div className="map-intro">
      <div><h1>Explore the map</h1><p>Open a pin to meet a cat and read its story.</p></div>
      <Link className="button primary" to={session ? '/upload' : '/login'}>Add a sighting <span aria-hidden="true">↗</span></Link>
    </div>
    <section className="main-map" aria-label="Cat sightings">
      <WorldMap sightings={sightings} onOpen={setGallery} mapRef={map} />
      <aside className="map-key" aria-live="polite">
        <CatIcon size={21} />
        <div><strong>{loading ? 'Loading sightings…' : `${sightings.length} ${sightings.length === 1 ? 'sighting' : 'sightings'}`}</strong>
          {!supabase && <small>Sample photos</small>}
          {supabase && !mapStyle && <small>World overview</small>}
        </div>
      </aside>
      {error && <p className="map-error" role="alert">{error}</p>}
    </section>
    {sightings.length > 0 && <details className="map-list">
      <summary>Browse sightings as a list</summary>
      <ul>{sightings.map((item) => <li key={item.id}>
        <button type="button" onClick={() => setGallery([item])}>{item.label ?? `Sighting at ${item.latitude.toFixed(2)}, ${item.longitude.toFixed(2)}`}</button>
      </li>)}</ul>
    </details>}
    {gallery && <Gallery items={gallery} onClose={() => setGallery(null)} />}
  </main>;
}

function Login({ session, callbackError }) {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function requestLink(event) {
    event.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(), options: { shouldCreateUser: false, emailRedirectTo: `${location.origin}/upload` },
      });
      if (error && error.status !== 400 && error.status !== 422) throw error;
      setMessage('If this email is invited, check your inbox for a sign-in link.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  if (session) return <Navigate to="/upload" replace />;
  return <main className="page compact">
    <div className="panel form-panel">
      <span className="brand-icon"><CatIcon /></span>
      <h1>Sign in</h1>
      <p>Use your invited email to get a sign-in link.</p>
      {!supabase && <p className="notice">Sign-in is unavailable in sample mode.</p>}
      <form onSubmit={requestLink}>
        <label>Email address<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <button className="primary" disabled={!supabase || busy}>{busy ? 'Sending…' : 'Send sign-in link'}</button>
      </form>
      {(message || callbackError) && <p role="status">{message || callbackError}</p>}
    </div>
  </main>;
}

function Upload({ session }) {
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [suggested, setSuggested] = useState(null);
  const [pin, setPin] = useState(null);
  const [locationMessage, setLocationMessage] = useState('');
  const [checking, setChecking] = useState(false);
  const [locating, setLocating] = useState(false);
  const [story, setStory] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const selection = useRef(0);
  const staged = useRef(null);
  const photoInput = useRef(null);
  const locationMap = useRef(null);
  useEffect(() => {
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  async function choose(event) {
    const picked = event.target.files?.[0];
    if (!picked) return;
    event.target.value = '';
    const request = ++selection.current;
    staged.current = null;
    setError('');
    setSuggested(null);
    setPin(null);
    setFile(null);
    setChecking(false);
    setLocating(false);
    setLocationMessage('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(picked.type) || picked.size > 20 * 1024 * 1024) {
      setError('Choose a JPEG, PNG, or WebP photo under 20 MB.');
      return;
    }
    setFile(picked);
    setChecking(true);
    setLocationMessage('Checking the photo for GPS data…');
    try {
      const point = await photoLocation(picked);
      if (request !== selection.current) return;
      setSuggested(point);
      setPin(point);
      setLocationMessage(point ? 'Photo GPS imported. Check the spot before publishing.'
        : 'Where was this photo taken?');
    } catch {
      if (request === selection.current) setLocationMessage('Where was this photo taken?');
    } finally {
      if (request === selection.current) setChecking(false);
    }
  }
  function useCurrentLocation() {
    const request = ++selection.current;
    setLocating(true);
    setLocationMessage('Finding your current location…');
    function failed() {
      if (request !== selection.current) return;
      setLocating(false);
      setLocationMessage('Current location unavailable. Tap the map to choose a spot.');
    }
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (request !== selection.current) return;
      if (Math.abs(coords.latitude) > 85) return failed();
      const point = [coords.longitude, coords.latitude];
      setSuggested(point);
      setPin(point);
      setLocating(false);
      setLocationMessage('Using your current location. Check that it matches where you took the photo.');
    }, failed, { timeout: 10000 });
  }
  function placePin() {
    ++selection.current;
    setLocating(false);
    setLocationMessage('Tap the map or move it under the crosshair to place a pin.');
    locationMap.current?.getCanvas().focus();
  }
  function pickLocation(point) {
    ++selection.current;
    setLocating(false);
    setPin(point);
    setLocationMessage('Pin placed manually. Check the spot before publishing.');
  }
  async function submit(event) {
    event.preventDefault();
    if (busy || checking || locating || !file || !pin) return;
    setBusy(true);
    setError('');
    try {
      let id = staged.current;
      if (!id) {
        id = crypto.randomUUID();
        const { error } = await supabase.storage.from('cat-staging').upload(`${session.user.id}/${id}`, file);
        if (error) throw error;
        staged.current = id;
      }
      await api(session, { method: 'POST', body: { id, longitude: pin[0], latitude: pin[1], story } });
      navigate('/my-sightings');
    } catch (error) {
      if (error.status === 404) staged.current = null;
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return <main className="page">
    <h1>Add a sighting</h1>
    <form className="upload-grid" onSubmit={submit}>
      <section className="panel form-panel">
        <h2>Cat photo</h2>
        <button type="button" onClick={() => photoInput.current.click()} disabled={busy}>Choose photo</button>
        <div hidden>
          <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} />
        </div>
        <small>JPEG, PNG, or WebP · Up to 20 MB</small>
        {file && <small>{file.name}</small>}
        {file && preview && <img className="upload-preview" src={preview} alt="Selected cat" />}
        <label>The cat’s story <span className="optional">(optional)</span>
          <textarea rows="5" maxLength="2000" value={story} onChange={(event) => setStory(event.target.value)} disabled={busy} />
        </label>
      </section>
      <section className="panel form-panel">
        <h2>Location</h2>
        <p aria-live="polite">{locationMessage || 'Choose a photo, then confirm where it was taken.'}</p>
        {file && !checking && <>
          {!pin && <div className="actions">
            {navigator.geolocation && <button type="button" disabled={busy || locating}
              onClick={useCurrentLocation}>Use my current location</button>}
            <button type="button" disabled={busy} onClick={placePin}>Place a pin</button>
          </div>}
          <WorldMap key={preview} center={suggested} onPick={pickLocation} mapRef={locationMap} />
        </>}
        {pin && <small>Selected pin: {pin[1].toFixed(4)}, {pin[0].toFixed(4)}</small>}
        <button className="primary" disabled={!file || !pin || checking || locating || busy}>{busy ? 'Publishing…' : 'Publish sighting'}</button>
        {error && <p className="error" role="alert">{error}</p>}
      </section>
    </form>
  </main>;
}

function Management({ session, moderation }) {
  const [state, setState] = useState({ items: [], more: false });
  const [page, setPage] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(null);
  const [confirm, setConfirm] = useState(null);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api(session, { query: `?scope=${moderation ? 'moderation' : 'mine'}&page=${page}` })
      .then((data) => { if (active) setState(data); })
      .catch((error) => { if (active) { setState({ items: [], more: false }); setError(error.message); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [session, moderation, page, refresh]);
  async function remove(item) {
    setPending(item.id);
    setError('');
    try {
      await api(session, { method: 'DELETE', body: { id: item.id } });
      if (state.items.length === 1 && page > 0) setPage(page - 1);
      else setRefresh(refresh + 1);
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(null);
      setConfirm(null);
    }
  }
  return <main className="page">
    <h1>{moderation ? 'Moderation' : 'My Sightings'}</h1>
    {error && <p className="error" role="alert">{error}</p>}
    {loading && <p role="status">Loading sightings…</p>}
    {!loading && !error && !state.items.length && <p>No sightings to show.</p>}
    <div className="sighting-grid">{state.items.map((item) => <article key={item.id} className="panel sighting-card">
      {!item.deleted_at && <img loading="lazy" src={photoUrl(item)} alt="Uploaded cat" />}
      {item.story && <p className="story">{item.story}</p>}
      <p className="credit">{new Date(item.created_at).toLocaleDateString()} · {item.latitude.toFixed(3)}, {item.longitude.toFixed(3)}</p>
      {confirm === item.id ? <div className="actions">
        <button className="danger" disabled={Boolean(pending)} onClick={() => remove(item)}>{pending ? 'Removing…' : 'Confirm removal'}</button>
        <button disabled={Boolean(pending)} onClick={() => setConfirm(null)}>Cancel</button>
      </div> : <button disabled={Boolean(pending)} onClick={() => setConfirm(item.id)}>{item.deleted_at ? 'Retry photo removal' : 'Remove sighting'}</button>}
    </article>)}</div>
    {(page > 0 || state.more) && <div className="actions paging">
      <button disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>Previous page</button>
      <button disabled={!state.more || loading} onClick={() => setPage(page + 1)}>Next page</button>
    </div>}
  </main>;
}

function App() {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(!supabase);
  const [owner, setOwner] = useState(false);
  const [callbackError, setCallbackError] = useState('');
  useEffect(() => {
    if (!supabase) return;
    const problem = new URLSearchParams(location.hash.slice(1)).get('error_description') ||
      new URLSearchParams(location.search).get('error_description');
    if (problem) setCallbackError('This sign-in link could not be used. Request a new link.');
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, value) => {
      setSession(value);
      setReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    setOwner(false);
    if (!session) return;
    let active = true;
    api(session, { query: '?scope=role' }).then((result) => {
      if (active) setOwner(result.owner);
    }).catch(() => {});
    return () => { active = false; };
  }, [session]);
  const protect = (view) => !ready ? <main className="page"><p role="status">Checking sign-in…</p></main>
    : session ? view : <Navigate to="/login" replace />;
  return <>
    <header className="site-header">
      <Link className="brand" to="/"><span className="brand-icon"><CatIcon /></span><span>Cats of the World</span></Link>
      <nav aria-label="Main navigation">
        <NavLink to="/">Map</NavLink>
        {session ? <>
          <NavLink to="/upload">Upload</NavLink><NavLink to="/my-sightings">My Sightings</NavLink>
          {owner && <NavLink to="/moderation">Moderation</NavLink>}
          <button className="nav-button" onClick={() => supabase.auth.signOut()}>Sign out</button>
        </> : <NavLink className="login-link" to="/login">Sign in</NavLink>}
      </nav>
    </header>
    <Routes>
      <Route path="/" element={<Home session={session} />} />
      <Route path="/login" element={<Login session={session} callbackError={callbackError} />} />
      <Route path="/upload" element={protect(<Upload session={session} />)} />
      <Route path="/my-sightings" element={protect(<Management key="mine" session={session} />)} />
      <Route path="/moderation" element={protect(<Management key="moderation" session={session} moderation />)} />
      <Route path="*" element={<main className="page"><h1>Page not found</h1><Link to="/">Return to the map</Link></main>} />
    </Routes>
  </>;
}

createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>);
