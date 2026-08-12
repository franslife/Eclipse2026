import { fromUrl } from "geotiff";

export type EclipseMomentKey = "c1" | "c2" | "maximum" | "c3" | "c4";

export type EclipseCircumstances = {
  source: "IGN" | "NASA";
  isCentral: boolean;
  magnitude: number;
  obscuration: number;
  sunAltitude: number;
  sunAzimuth: number;
  moments: Record<EclipseMomentKey, number | null>;
  totalityMs: number;
  sunsetMs: number | null;
};

const DATE_UTC = Date.UTC(2026, 7, 12);
const IGN_COG =
  "https://www.ign.es/web/resources/viewer/eclipses/10bandas2026_3857_COG.tiff";

function decimalUtcToMs(value: number) {
  return DATE_UTC + value * 60 * 60 * 1000;
}

export async function calculateIgn(lat: number, lon: number) {
  const radius = 6378137;
  const x = radius * lon * Math.PI / 180;
  const y = radius * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
  const tiff = await fromUrl(IGN_COG);
  const image = await tiff.getImage();
  const [minX, minY, maxX, maxY] = image.getBoundingBox();

  if (x < minX || x > maxX || y < minY || y > maxY) {
    throw new Error("Fuera de la cobertura del IGN");
  }

  const px = Math.floor(((x - minX) / (maxX - minX)) * image.getWidth());
  const py = Math.floor(((maxY - y) / (maxY - minY)) * image.getHeight());
  const raster = await image.readRasters({
    window: [px, py, px + 1, py + 1],
    interleave: true,
  });
  const values = Array.from(raster as ArrayLike<number>);

  if (values.length < 10 || values.some(Number.isNaN) || values[2] < 0) {
    throw new Error("Sin datos del IGN para esta ubicación");
  }

  const c1 = decimalUtcToMs(values[5]);
  const maximum = decimalUtcToMs(values[6]);
  const c4 = decimalUtcToMs(values[7]);
  const c2 = values[8] > 0 ? decimalUtcToMs(values[8]) : null;
  const c3 = values[9] > 0 ? decimalUtcToMs(values[9]) : null;

  return {
    source: "IGN",
    isCentral: Boolean(c2 && c3),
    magnitude: c2 && c3 ? 1 : values[2],
    obscuration: values[2],
    sunAltitude: values[0],
    sunAzimuth: values[1],
    moments: { c1, c2, maximum, c3, c4 },
    totalityMs: c2 && c3 ? c3 - c2 : 0,
    sunsetMs: decimalUtcToMs(values[4]),
  } satisfies EclipseCircumstances;
}

// Besselian elements published by NASA/GSFC for 2026-08-12 (ΔT 75.4 s).
const E = [
  2461265.24, 18, -3, 3, 75.4,
  0.47551399, 0.51892489, -0.00007730, -0.00000804,
  0.77118301, -0.23016800, -0.00012460, 0.00000377,
  14.79666996, -0.01206500, -0.00000300,
  88.74778748, 15.00308990, 0,
  0.53795499, 0.00009390, -0.00001210,
  -0.00814200, 0.00009350, -0.00001210,
  0.00461410, 0.00459110,
];

type Circ = number[];

export function calculateNasa(lat: number, lon: number): EclipseCircumstances {
  const d2r = Math.PI / 180;
  const r2d = 180 / Math.PI;
  const observer: number[] = [];
  observer[0] = lat * d2r;
  observer[1] = -lon * d2r;
  observer[2] = 0;
  const geocentricLat = Math.atan(0.99664719 * Math.tan(observer[0]));
  observer[4] = 0.99664719 * Math.sin(geocentricLat);
  observer[5] = Math.cos(geocentricLat);

  const timedependent = (c: Circ) => {
    const t = c[1];
    c[2] = ((E[8] * t + E[7]) * t + E[6]) * t + E[5];
    c[10] = (3 * E[8] * t + 2 * E[7]) * t + E[6];
    c[3] = ((E[12] * t + E[11]) * t + E[10]) * t + E[9];
    c[11] = (3 * E[12] * t + 2 * E[11]) * t + E[10];
    c[4] = (E[15] * t * t + E[14] * t + E[13]) * d2r;
    c[5] = Math.sin(c[4]);
    c[6] = Math.cos(c[4]);
    c[12] = (2 * E[15] * t + E[14]) * d2r;
    let mu = E[18] * t * t + E[17] * t + E[16];
    if (mu >= 360) mu -= 360;
    c[7] = mu * d2r;
    c[13] = (2 * E[18] * t + E[17]) * d2r;
    if (c[0] === -2 || c[0] === 0 || c[0] === 2) {
      c[8] = E[21] * t * t + E[20] * t + E[19];
      c[14] = 2 * E[21] * t + E[20];
    }
    if (c[0] === -1 || c[0] === 0 || c[0] === 1) {
      c[9] = E[24] * t * t + E[23] * t + E[22];
      c[15] = 2 * E[24] * t + E[23];
    }
  };

  const timeLocation = (c: Circ) => {
    timedependent(c);
    c[16] = c[7] - observer[1] - E[4] / 13713.44;
    c[17] = Math.sin(c[16]);
    c[18] = Math.cos(c[16]);
    c[19] = observer[5] * c[17];
    c[20] = observer[4] * c[6] - observer[5] * c[18] * c[5];
    c[21] = observer[4] * c[5] + observer[5] * c[18] * c[6];
    c[22] = c[13] * observer[5] * c[18];
    c[23] = c[13] * c[19] * c[5] - c[21] * c[12];
    c[24] = c[2] - c[19];
    c[25] = c[3] - c[20];
    c[26] = c[10] - c[22];
    c[27] = c[11] - c[23];
    if (c[0] === -2 || c[0] === 0 || c[0] === 2) c[28] = c[8] - c[21] * E[25];
    if (c[0] === -1 || c[0] === 0 || c[0] === 1) c[29] = c[9] - c[21] * E[26];
    c[30] = c[26] ** 2 + c[27] ** 2;
  };

  const iterate = (c: Circ, limb: 28 | 29, total = false) => {
    timeLocation(c);
    let sign = c[0] < 0 ? -1 : 1;
    if (total && mid[29] < 0) sign *= -1;
    for (let i = 0; i < 50; i += 1) {
      const n = Math.sqrt(c[30]);
      let correction = (c[26] * c[25] - c[24] * c[27]) / n / c[limb];
      correction = sign * Math.sqrt(Math.max(0, 1 - correction ** 2)) * c[limb] / n;
      correction = (c[24] * c[26] + c[25] * c[27]) / c[30] - correction;
      c[1] -= correction;
      timeLocation(c);
      if (Math.abs(correction) <= 0.000001) break;
    }
  };

  const observe = (c: Circ) => {
    c[31] = Math.asin(
      c[5] * Math.sin(observer[0]) + c[6] * Math.cos(observer[0]) * c[18],
    );
    c[32] = Math.atan2(
      -c[17] * c[6],
      c[5] * Math.cos(observer[0]) - c[18] * Math.sin(observer[0]) * c[6],
    );
  };

  const mid: Circ = [0, 0];
  timeLocation(mid);
  for (let i = 0; i < 50; i += 1) {
    const correction = (mid[24] * mid[26] + mid[25] * mid[27]) / mid[30];
    mid[1] -= correction;
    timeLocation(mid);
    if (Math.abs(correction) <= 0.000001) break;
  }
  observe(mid);
  mid[33] = Math.hypot(mid[24], mid[25]);
  mid[34] = (mid[28] - mid[33]) / (mid[28] + mid[29]);
  mid[35] = (mid[28] - mid[29]) / (mid[28] + mid[29]);

  const c1: Circ = [-2];
  const c2: Circ = [-1];
  const c3: Circ = [1];
  const c4: Circ = [2];
  const n = Math.sqrt(mid[30]);
  let cross = (mid[26] * mid[25] - mid[24] * mid[27]) / n / mid[28];
  let span = Math.sqrt(Math.max(0, 1 - cross ** 2)) * mid[28] / n;
  c1[1] = mid[1] - span;
  c4[1] = mid[1] + span;
  iterate(c1, 28);
  iterate(c4, 28);

  const central = mid[33] < Math.abs(mid[29]);
  if (central) {
    cross = (mid[26] * mid[25] - mid[24] * mid[27]) / n / mid[29];
    span = Math.sqrt(Math.max(0, 1 - cross ** 2)) * mid[29] / n;
    c2[1] = mid[29] < 0 ? mid[1] + span : mid[1] - span;
    c3[1] = mid[29] < 0 ? mid[1] - span : mid[1] + span;
    iterate(c2, 29, true);
    iterate(c3, 29, true);
    observe(c2);
    observe(c3);
  }
  observe(c1);
  observe(c4);

  const toMs = (c: Circ) =>
    DATE_UTC + (c[1] + E[1] - (E[4] - 0.05) / 3600) * 3_600_000;
  const moments = {
    c1: toMs(c1),
    c2: central ? toMs(c2) : null,
    maximum: toMs(mid),
    c3: central ? toMs(c3) : null,
    c4: toMs(c4),
  };

  return {
    source: "NASA",
    isCentral: central,
    magnitude: mid[34],
    obscuration: central ? 1 : Math.max(0, Math.min(1, mid[34])),
    sunAltitude: mid[31] * r2d,
    sunAzimuth: (mid[32] * r2d + 360) % 360,
    moments,
    totalityMs: central && moments.c2 && moments.c3 ? moments.c3 - moments.c2 : 0,
    sunsetMs: null,
  };
}

export const SOTO_FALLBACK: EclipseCircumstances = {
  source: "IGN",
  isCentral: true,
  magnitude: 1,
  obscuration: 1,
  sunAltitude: 7.140357,
  sunAzimuth: 283.477112,
  moments: {
    c1: decimalUtcToMs(17.612035751342773),
    c2: decimalUtcToMs(18.53339385986328),
    maximum: decimalUtcToMs(18.537935256958008),
    c3: decimalUtcToMs(18.542430877685547),
    c4: decimalUtcToMs(19.40575408935547),
  },
  totalityMs: (18.542430877685547 - 18.53339385986328) * 3_600_000,
  sunsetMs: decimalUtcToMs(19.256498336791992),
};
