# Eclipse 2026 · España

Webapp en español para seguir el eclipse total de Sol del 12 de agosto de 2026 desde cualquier punto de España. La ubicación inicial es Soto del Henares, Torrejón de Ardoz (`40.46181, -3.43856`).

## Qué incluye

- reloj local, fase actual y cuenta atrás al siguiente contacto;
- contador dedicado durante la totalidad, de C2 a C3;
- avisos con sonido y síntesis de voz en español;
- modo test de 75 segundos para probar el flujo completo;
- búsqueda de localidades españolas y entrada manual de coordenadas;
- lectura directa por coordenadas de las diez capas GeoTIFF oficiales del IGN;
- cálculo independiente con los elementos besselianos de NASA/GSFC;
- preferencias guardadas únicamente en `localStorage` del navegador;
- indicaciones prioritarias de seguridad ocular.

## Datos iniciales verificados

Horarios en hora oficial peninsular (CEST), obtenidos de la capa oficial del IGN para el punto exacto:

| Contacto | Hora |
| --- | --- |
| C1 | 19:36:43 |
| C2 | 20:32:00 |
| Máximo | 20:32:16 |
| C3 | 20:32:32 |
| C4 | 21:24:20 (tras la puesta de Sol) |

Totalidad IGN: **32,5 s**. El cálculo NASA/GSFC para nivel del mar da aproximadamente **23,9 s**; la diferencia es esperable al estar el punto cerca del borde de la franja y usar modelos distintos.

Fuentes:

- [Visualizador oficial IGN](https://visualizadores.ign.es/eclipses/2026)
- [Condiciones de observación IGN/OAN](https://eclipses.ign.es/condiciones-de-observacion.html)
- [Mapa interactivo NASA/GSFC](https://eclipse.gsfc.nasa.gov/SEsearch/SEsearchmap.php?Ecl=20260812)
- [Elementos besselianos NASA/GSFC](https://eclipse.gsfc.nasa.gov/SEsearch/SEdata.php?Ecl=20260812)

## Uso local

Requiere Node.js 22.13 o posterior.

```bash
npm install
npm run dev
```

Abre `http://localhost:3000`.

## Verificación

```bash
npm run lint
npx tsc --noEmit
npm test
```

## Publicación futura

El código queda preparado para versionarlo en GitHub. La creación del repositorio y la configuración de Vercel se harán en un paso posterior; no se incluyen credenciales ni recursos externos en esta versión.

## Seguridad

La app es informativa. En todas las fases parciales se deben usar gafas solares certificadas ISO 12312-2. Solo se puede observar sin filtro durante la totalidad, entre C2 y C3, y se deben volver a colocar las gafas antes de C3. Ante cualquier duda prevalecen las recomendaciones oficiales del IGN.
