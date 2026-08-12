"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  calculateIgn,
  calculateNasa,
  EclipseCircumstances,
  EclipseMomentKey,
  SOTO_FALLBACK,
} from "./eclipse";
import { moonOffsetPercent } from "./visualization";

const DEFAULT_LOCATION = {
  name: "Soto del Henares · Torrejón de Ardoz",
  detail: "Calle Juan Bautista Monegro, 10",
  lat: 40.46181,
  lon: -3.43856,
};

const INITIAL_NOW = Date.UTC(2026, 7, 12, 17, 0, 0);

const LABELS: Record<EclipseMomentKey, { short: string; title: string }> = {
  c1: { short: "C1", title: "Comienza el eclipse parcial" },
  c2: { short: "C2", title: "Comienza la totalidad" },
  maximum: { short: "MÁX", title: "Máximo del eclipse" },
  c3: { short: "C3", title: "Termina la totalidad" },
  c4: { short: "C4", title: "Termina el eclipse parcial" },
};

type Location = typeof DEFAULT_LOCATION;
type Phase = {
  eyebrow: string;
  title: string;
  detail: string;
  next: EclipseMomentKey | null;
  total: boolean;
};

function formatClock(ms: number | null, seconds = true) {
  if (!ms) return "—";
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    hour: "2-digit",
    minute: "2-digit",
    second: seconds ? "2-digit" : undefined,
    hour12: false,
  }).format(ms);
}

function formatDuration(ms: number) {
  const safe = Math.max(0, ms);
  const days = Math.floor(safe / 86_400_000);
  const hours = Math.floor((safe % 86_400_000) / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const tenths = Math.floor((safe % 1000) / 100);
  if (days) return `${days}d ${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m`;
  if (hours) return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${tenths}`;
}

function getPhase(now: number, data: EclipseCircumstances): Phase {
  const { c1, c2, maximum, c3, c4 } = data.moments;
  if (c1 && now < c1) return { eyebrow: "Preparación", title: "Esperando al primer contacto", detail: "Gafas puestas antes de mirar al Sol", next: "c1", total: false };
  if (c2 && now < c2) return { eyebrow: "Fase parcial", title: "La Luna ya cubre el Sol", detail: "Mantén las gafas puestas", next: "c2", total: false };
  if (c2 && c3 && now >= c2 && now < c3) return { eyebrow: "Totalidad", title: "Ahora sí: mira sin filtro", detail: "Atención al aviso para volver a protegerte", next: "c3", total: true };
  if (maximum && now < maximum) return { eyebrow: "Fase parcial", title: "Avanzando hacia el máximo", detail: "Mantén las gafas puestas", next: "maximum", total: false };
  if (data.sunsetMs && now >= data.sunsetMs && c4 && now < c4) return { eyebrow: "Bajo el horizonte", title: "El Sol ya se ha puesto", detail: "El eclipse continúa astronómicamente hasta C4", next: "c4", total: false };
  if (c4 && now < c4) return { eyebrow: "Fase parcial", title: "El Sol vuelve a aparecer", detail: "Gafas puestas hasta el final", next: "c4", total: false };
  return { eyebrow: "Eclipse finalizado", title: "La sombra ya ha pasado", detail: "Gracias por observar con seguridad", next: null, total: false };
}

function makeTestData(start: number): EclipseCircumstances {
  return {
    source: "IGN",
    isCentral: true,
    magnitude: 1,
    obscuration: 1,
    sunAltitude: 7.1,
    sunAzimuth: 283.5,
    moments: {
      c1: start + 10_000,
      c2: start + 30_000,
      maximum: start + 42_000,
      c3: start + 55_000,
      c4: start + 75_000,
    },
    totalityMs: 25_000,
    sunsetMs: null,
  };
}

function beep(urgent = false) {
  const AudioCtx = window.AudioContext || (window as typeof window & { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  const context = new AudioCtx();
  [0, urgent ? 0.18 : 0.24].forEach((offset, index) => {
    if (!urgent && index === 1) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = urgent ? 880 : 660;
    gain.gain.setValueAtTime(0.0001, context.currentTime + offset);
    gain.gain.exponentialRampToValueAtTime(0.18, context.currentTime + offset + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + offset + 0.16);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(context.currentTime + offset);
    oscillator.stop(context.currentTime + offset + 0.18);
  });
  window.setTimeout(() => context.close(), 700);
}

function announce(message: string, urgent = false) {
  beep(urgent);
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(message);
  utterance.lang = "es-ES";
  utterance.rate = urgent ? 1.05 : 0.94;
  utterance.volume = 1;
  window.speechSynthesis.speak(utterance);
}

export default function Home() {
  const [now, setNow] = useState(INITIAL_NOW);
  const [location, setLocation] = useState<Location>(DEFAULT_LOCATION);
  const [liveData, setLiveData] = useState<EclipseCircumstances>(SOTO_FALLBACK);
  const [nasaData, setNasaData] = useState(() => calculateNasa(DEFAULT_LOCATION.lat, DEFAULT_LOCATION.lon));
  const [sourceState, setSourceState] = useState<"verified" | "loading" | "fallback" | "error">("verified");
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [testData, setTestData] = useState<EclipseCircumstances | null>(null);
  const [locationOpen, setLocationOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [latInput, setLatInput] = useState(String(DEFAULT_LOCATION.lat));
  const [lonInput, setLonInput] = useState(String(DEFAULT_LOCATION.lon));
  const [searching, setSearching] = useState(false);
  const [placeResults, setPlaceResults] = useState<Array<{ display_name: string; lat: string; lon: string }>>([]);
  const firedAlerts = useRef(new Set<string>());
  const data = testData ?? liveData;
  const phase = useMemo(() => getPhase(now, data), [now, data]);

  const loadLocation = useCallback(async (next: Location, defaultPoint = false) => {
    setSourceState("loading");
    setNasaData(calculateNasa(next.lat, next.lon));
    try {
      const ign = await calculateIgn(next.lat, next.lon);
      setLiveData(ign);
      setSourceState("verified");
    } catch {
      if (defaultPoint) {
        setLiveData(SOTO_FALLBACK);
        setSourceState("fallback");
      } else {
        setLiveData(calculateNasa(next.lat, next.lon));
        setSourceState("error");
      }
    }
  }, []);

  useEffect(() => {
    const initialize = window.setTimeout(() => {
      setNow(Date.now());
      const stored = window.localStorage.getItem("eclipse26-location");
      const storedAlerts = window.localStorage.getItem("eclipse26-alerts") === "true";
      if (storedAlerts) setAlertsEnabled(true);
      if (stored) {
        try {
          const parsed = JSON.parse(stored) as Location;
          if (Number.isFinite(parsed.lat) && Number.isFinite(parsed.lon)) {
            setLocation(parsed);
            setLatInput(String(parsed.lat));
            setLonInput(String(parsed.lon));
            void loadLocation(parsed);
          }
        } catch { /* Keep the verified default. */ }
      } else {
        void loadLocation(DEFAULT_LOCATION, true);
      }
    }, 0);
    return () => window.clearTimeout(initialize);
  }, [loadLocation]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), testData ? 100 : 1000);
    return () => window.clearInterval(interval);
  }, [testData]);

  useEffect(() => {
    if (!alertsEnabled) return;
    const alerts = testData
      ? [
          [data.moments.c1! - 5_000, "test-c1-5", "Prueba: cinco segundos para el primer contacto", false],
          [data.moments.c2! - 10_000, "test-c2-10", "Prueba: diez segundos para la totalidad", false],
          [data.moments.c2!, "test-c2", "Comienza la totalidad. Ya puedes quitarte las gafas", true],
          [data.moments.c3! - 10_000, "test-c3-10", "Diez segundos. Prepárate para volver a ponerte las gafas", true],
          [data.moments.c3! - 5_000, "test-c3-5", "Cinco segundos. Gafas preparadas", true],
          [data.moments.c3!, "test-c3", "Gafas puestas ahora", true],
        ] as const
      : [
          [data.moments.c1! - 60_000, "c1-60", "Un minuto para el primer contacto. Gafas puestas", false],
          [data.moments.c2! - 300_000, "c2-300", "Cinco minutos para la totalidad", false],
          [data.moments.c2! - 60_000, "c2-60", "Un minuto para la totalidad. Mantén las gafas puestas", false],
          [data.moments.c2! - 10_000, "c2-10", "Diez segundos para la totalidad", true],
          [data.moments.c2!, "c2", "Comienza la totalidad. Ya puedes quitarte las gafas", true],
          [data.moments.c3! - 30_000, "c3-30", "Treinta segundos para el final. Ten las gafas preparadas", true],
          [data.moments.c3! - 10_000, "c3-10", "Diez segundos. Prepárate para volver a ponerte las gafas", true],
          [data.moments.c3! - 5_000, "c3-5", "Cinco segundos. Gafas preparadas", true],
          [data.moments.c3!, "c3", "Gafas puestas ahora", true],
        ] as const;

    for (const [time, id, message, urgent] of alerts) {
      if (time && now >= time && now < time + (testData ? 700 : 1_500) && !firedAlerts.current.has(id)) {
        firedAlerts.current.add(id);
        announce(message, urgent);
      }
    }
  }, [now, alertsEnabled, data, testData]);

  function saveLocation(next: Location) {
    setLocation(next);
    setLatInput(String(next.lat));
    setLonInput(String(next.lon));
    window.localStorage.setItem("eclipse26-location", JSON.stringify(next));
    setLocationOpen(false);
    setPlaceResults([]);
    setQuery("");
    void loadLocation(next);
  }

  async function searchPlaces(event: FormEvent) {
    event.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=es&limit=5&q=${encodeURIComponent(query)}`,
        { headers: { "Accept-Language": "es" } },
      );
      setPlaceResults(await response.json());
    } catch {
      setPlaceResults([]);
    } finally {
      setSearching(false);
    }
  }

  function submitCoordinates(event: FormEvent) {
    event.preventDefault();
    const lat = Number(latInput.replace(",", "."));
    const lon = Number(lonInput.replace(",", "."));
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 35 || lat > 44.5 || lon < -19 || lon > 5) return;
    saveLocation({ name: "Ubicación personalizada", detail: `${lat.toFixed(5)}°, ${lon.toFixed(5)}°`, lat, lon });
  }

  function toggleAlerts() {
    const next = !alertsEnabled;
    setAlertsEnabled(next);
    window.localStorage.setItem("eclipse26-alerts", String(next));
    if (next) announce("Avisos activados. Sonido y voz funcionan correctamente");
    else window.speechSynthesis.cancel();
  }

  function startTest() {
    firedAlerts.current.clear();
    const start = Date.now();
    setNow(start);
    setTestData(makeTestData(start));
    if (!alertsEnabled) {
      setAlertsEnabled(true);
      window.localStorage.setItem("eclipse26-alerts", "true");
      announce("Modo de prueba iniciado. Avisos activados");
    } else announce("Modo de prueba iniciado");
  }

  const nextTime = phase.next ? data.moments[phase.next] : null;
  const remaining = nextTime ? nextTime - now : 0;
  const totalProgress = data.moments.c2 && data.moments.c3
    ? Math.max(0, Math.min(1, (now - data.moments.c2) / (data.moments.c3 - data.moments.c2)))
    : 0;
  const eclipseProgress = data.moments.c1 && data.moments.c4
    ? Math.max(0, Math.min(1, (now - data.moments.c1) / (data.moments.c4 - data.moments.c1)))
    : 0;
  const moonOffset = moonOffsetPercent(eclipseProgress);
  const sourceLabel = sourceState === "loading" ? "Consultando IGN…" : data.source === "IGN" ? "Datos oficiales IGN" : "Cálculo NASA/GSFC";

  return (
    <main className={phase.total ? "app is-total" : "app"}>
      <div className="stars" aria-hidden="true" />
      <header className="topbar">
        <a className="brand" href="#inicio" aria-label="Eclipse 12 de agosto de 2026">
          <span className="brand-mark"><i /></span>
          <span><b>ECLIPSE</b><small>12 AGO · 2026</small></span>
        </a>
        <div className="top-actions">
          <button className="location-button" onClick={() => setLocationOpen(true)}>
            <span>⌖</span><span><small>Observando desde</small>{location.name}</span><b>⌄</b>
          </button>
          <button className={alertsEnabled ? "icon-button active" : "icon-button"} onClick={toggleAlerts} aria-label={alertsEnabled ? "Desactivar avisos" : "Activar avisos"} title="Sonido y voz">
            {alertsEnabled ? "◖))" : "◖×"}
          </button>
          <button className="test-button" onClick={testData ? () => setTestData(null) : startTest}>
            {testData ? "Salir del test" : "▷ Modo test"}
          </button>
        </div>
      </header>

      {testData && (
        <div className="test-strip"><b>Modo test en curso</b><span>Simulación completa en 75 segundos</span><button onClick={startTest}>Reiniciar</button></div>
      )}

      <aside className="author-signature" aria-label="Autor de la aplicación">
        {/* Static Vercel build does not include the Next.js image runtime. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/fran-gonzalez.png" alt="Fran Gonzalez" width={43} height={43} />
        <span><small>Desarrollado por</small><strong>Fran Gonzalez</strong></span>
        <i aria-hidden="true">✦</i>
      </aside>

      <section className="hero" id="inicio">
        <div className="hero-copy">
          <div className="status-line"><span className={phase.total ? "pulse total" : "pulse"} />{phase.eyebrow}<span>·</span><time>{formatClock(now)}</time><em>CEST</em></div>
          <h1>{phase.title}</h1>
          <p className="phase-detail">{phase.detail}</p>

          <div className="countdown-card">
            <div className="countdown-head">
              <span>{phase.total ? "Tiempo de totalidad restante" : phase.next ? `Hasta ${LABELS[phase.next].short} · ${LABELS[phase.next].title}` : "Estado"}</span>
              {phase.next && <strong>{formatClock(nextTime)}</strong>}
            </div>
            <div className="countdown">{phase.next ? formatDuration(remaining) : "COMPLETADO"}</div>
            {phase.total && <div className="total-progress"><i style={{ width: `${(1 - totalProgress) * 100}%` }} /></div>}
          </div>

          <div className="safety-card">
            <span className="safety-icon">◉</span>
            <div><b>{phase.total ? "Solo durante la totalidad" : "Protege tus ojos"}</b><p>{phase.total ? "Puedes mirar sin filtro únicamente hasta C3. Sigue el aviso de voz." : "Usa gafas ISO 12312-2 en todas las fases parciales. Nunca uses gafas de sol, radiografías ni filtros caseros."}</p></div>
            <a href="https://eclipses.ign.es/como-observar-eclipses.html" target="_blank" rel="noreferrer">Guía oficial ↗</a>
          </div>
        </div>

        <div className="sky-card" aria-label="Visualización de la posición relativa de la Luna frente al Sol">
          <div className="sky-meta"><span>Representación</span><b>{Math.round(eclipseProgress * 100)}% del recorrido</b></div>
          <div className={phase.total ? "eclipse-visual total" : "eclipse-visual"}>
            <div className="orbit-ring" />
            <div className="sun-disc" />
            <div
              className="moon-disc"
              data-offset={moonOffset.toFixed(3)}
              style={{ transform: `translate(calc(-50% + ${moonOffset}%), -50%)` }}
            />
            <div className="horizon"><i /></div>
          </div>
          <div className="sky-footer"><span><i className="sun-dot" /> Sol a {data.sunAltitude.toFixed(1)}°</span><span>Oeste · azimut {data.sunAzimuth.toFixed(0)}°</span></div>
        </div>
      </section>

      <section className="timeline-section">
        <div className="section-heading"><div><span>Tu secuencia</span><h2>Los cinco momentos clave</h2></div><p>Hora oficial peninsular · 12 de agosto de 2026</p></div>
        <div className="timeline">
          {(Object.keys(LABELS) as EclipseMomentKey[]).map((key, index) => {
            const value = data.moments[key];
            const passed = Boolean(value && now >= value);
            const current = phase.next === key;
            return (
              <article className={`${passed ? "moment passed" : "moment"}${current ? " current" : ""}`} key={key}>
                <div className="moment-top"><span>{passed ? "✓" : LABELS[key].short}</span><i>{index + 1}</i></div>
                <h3>{formatClock(value)}</h3>
                <p>{LABELS[key].title}</p>
                {key === "c3" && <small>Gafas puestas de nuevo</small>}
                {key === "c4" && data.sunsetMs && value && value > data.sunsetMs && <small>Tras la puesta de Sol</small>}
              </article>
            );
          })}
        </div>
        <div className="duration-line"><span>Duración de la totalidad según IGN</span><strong>{formatDuration(liveData.totalityMs)}</strong><em>En esta ubicación</em></div>
      </section>

      <section className="details-grid">
        <article className="source-card">
          <div className="card-kicker"><span className={sourceState === "verified" || sourceState === "fallback" ? "verified-dot" : ""} />{sourceLabel}</div>
          <h2>Datos contrastados, sin falsa precisión</h2>
          <p>El contador usa las circunstancias locales del IGN dentro de España. Cerca del borde de totalidad, pequeñas diferencias de modelo cambian mucho la duración.</p>
          <div className="comparison">
            <div><span>Fuente</span><b>C2</b><b>C3</b><b>Totalidad</b></div>
            <div><span>IGN / OAN</span><b>{formatClock(liveData.moments.c2)}</b><b>{formatClock(liveData.moments.c3)}</b><b>{formatDuration(liveData.totalityMs)}</b></div>
            <div><span>NASA / GSFC</span><b>{formatClock(nasaData.moments.c2)}</b><b>{formatClock(nasaData.moments.c3)}</b><b>{formatDuration(nasaData.totalityMs)}</b></div>
          </div>
          <div className="source-links">
            <a href="https://visualizadores.ign.es/eclipses/2026" target="_blank" rel="noreferrer">Visualizador IGN ↗</a>
            <a href="https://eclipse.gsfc.nasa.gov/SEsearch/SEsearchmap.php?Ecl=20260812" target="_blank" rel="noreferrer">Mapa NASA/GSFC ↗</a>
            <a href="https://eclipse.gsfc.nasa.gov/SEsearch/SEdata.php?Ecl=20260812" target="_blank" rel="noreferrer">Elementos besselianos ↗</a>
          </div>
        </article>

        <article className="check-card">
          <div className="card-kicker">Antes de salir</div>
          <h2>Tu lista esencial</h2>
          <ul>
            <li><span>✓</span><div><b>Horizonte oeste despejado</b><p>El Sol estará muy bajo; evita edificios, árboles y relieve.</p></div></li>
            <li><span>✓</span><div><b>Gafas certificadas a mano</b><p>Comprueba que no tengan arañazos ni perforaciones.</p></div></li>
            <li><span>✓</span><div><b>Volumen del portátil alto</b><p>Activa y prueba los avisos con antelación.</p></div></li>
          </ul>
          <button className="wide-button" onClick={startTest}>▷ Probar cuenta atrás, sonido y voz</button>
        </article>
      </section>

      <footer><span>ECLIPSE · 2026</span><p>Herramienta informativa. Ante cualquier duda, sigue siempre las recomendaciones oficiales del IGN.</p><button onClick={() => setLocationOpen(true)}>Cambiar ubicación</button></footer>

      {locationOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setLocationOpen(false)}>
          <section className="location-modal" role="dialog" aria-modal="true" aria-labelledby="location-title">
            <button className="modal-close" onClick={() => setLocationOpen(false)} aria-label="Cerrar">×</button>
            <span className="modal-kicker">Solo España</span>
            <h2 id="location-title">¿Desde dónde observarás?</h2>
            <p>Busca una localidad o introduce coordenadas. Los datos astronómicos se recalcularán desde las capas oficiales del IGN.</p>
            <form className="place-search" onSubmit={searchPlaces}>
              <label htmlFor="place">Localidad o dirección</label>
              <div><input id="place" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ej. Burgos o Paseo del Espolón" /><button>{searching ? "…" : "Buscar"}</button></div>
            </form>
            {placeResults.length > 0 && <div className="results">{placeResults.map((place) => <button key={`${place.lat}-${place.lon}`} onClick={() => saveLocation({ name: place.display_name.split(",")[0], detail: place.display_name, lat: Number(place.lat), lon: Number(place.lon) })}><span>⌖</span><span><b>{place.display_name.split(",")[0]}</b><small>{place.display_name}</small></span></button>)}</div>}
            <div className="or"><span>o usa coordenadas</span></div>
            <form className="coords-form" onSubmit={submitCoordinates}>
              <label>Latitud<input value={latInput} onChange={(e) => setLatInput(e.target.value)} inputMode="decimal" /></label>
              <label>Longitud<input value={lonInput} onChange={(e) => setLonInput(e.target.value)} inputMode="decimal" /></label>
              <button>Usar coordenadas</button>
            </form>
            <button className="default-location" onClick={() => saveLocation(DEFAULT_LOCATION)}>⌂ Volver a Soto del Henares</button>
            <small className="geocoder-note">La búsqueda de nombres usa OpenStreetMap. Los horarios proceden de IGN y NASA/GSFC.</small>
          </section>
        </div>
      )}
    </main>
  );
}
