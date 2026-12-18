'use strict';
// Pruebas del cálculo aproximado del área de un polígono (server/area.js) y de POST /api/area.
const test = require('node:test');
const assert = require('node:assert/strict');
const { polygonArea } = require('../server/area');
const { createApp } = require('../server/app');

const relErr = (got, expected) => Math.abs(got - expected) / expected;

// Un lote de 20 m x 20 m en Arequipa: 1° de latitud ≈ 111 195 m y 1° de longitud ≈ 111 195 m · cos(lat)
const lat = -16.409, lng = -71.5375;
const dLat = 20 / 111195;
const dLng = 20 / (111195 * Math.cos((lat * Math.PI) / 180));
const lote = [
  { lat, lng }, { lat, lng: lng + dLng }, { lat: lat + dLat, lng: lng + dLng }, { lat: lat + dLat, lng },
];

test('área: un lote de 20 x 20 m mide 400 m² y 80 m de perímetro', () => {
  const r = polygonArea(lote);
  assert.ok(relErr(r.areaM2, 400) < 0.001, `área ${r.areaM2}`);
  assert.ok(relErr(r.perimeterM, 80) < 0.001, `perímetro ${r.perimeterM}`);
  assert.equal(r.vertices, 4);
  assert.equal(r.selfIntersecting, false);
});

test('área: triángulo rectángulo de catetos 100 m = 5 000 m²', () => {
  const r = polygonArea([{ lat, lng }, { lat, lng: lng + dLng * 5 }, { lat: lat + dLat * 5, lng }]);
  assert.ok(relErr(r.areaM2, 5000) < 0.001, `área ${r.areaM2}`);
});

test('área: tres puntos en línea recta dan 0', () => {
  const r = polygonArea([{ lat: 0, lng: 0 }, { lat: 0, lng: 0.01 }, { lat: 0, lng: 0.02 }]);
  assert.ok(r.areaM2 < 1e-6);
});

test('área: el sentido (horario o antihorario) no cambia el resultado', () => {
  const r1 = polygonArea(lote);
  const r2 = polygonArea([...lote].reverse());
  assert.ok(Math.abs(r1.areaM2 - r2.areaM2) < 1e-6);
});

test('área: detecta una figura con lados cruzados (forma de 8)', () => {
  const r = polygonArea([lote[0], lote[2], lote[1], lote[3]]);
  assert.equal(r.selfIntersecting, true);
});

test('área: figura grande, cuadro de 1° x 1° en el ecuador ≈ 12 364 km²', () => {
  const r = polygonArea([{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 1, lng: 1 }, { lat: 1, lng: 0 }]);
  assert.ok(relErr(r.areaKm2, 12364) < 0.01, `área ${r.areaKm2}`);
});

test('área: rechaza menos de 3 puntos y coordenadas inválidas', () => {
  assert.throws(() => polygonArea([{ lat: 0, lng: 0 }, { lat: 1, lng: 1 }]), /al menos 3 puntos/);
  assert.throws(() => polygonArea('hola'), /al menos 3 puntos/);
  assert.throws(() => polygonArea([{ lat: 95, lng: 0 }, { lat: 0, lng: 1 }, { lat: 1, lng: 0 }]), /inválidas/);
});

test('POST /api/area responde el área y 400 con datos inválidos', async () => {
  const app = createApp();
  app.locals.store.timer.unref();
  const server = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
  const url = `http://127.0.0.1:${server.address().port}/api/area`;
  const post = body => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    const ok = await post({ points: lote });
    assert.equal(ok.status, 200);
    const data = await ok.json();
    assert.ok(relErr(data.areaM2, 400) < 0.001);
    assert.ok(relErr(data.areaHa, 0.04) < 0.001);

    const bad = await post({ points: [{ lat: 0, lng: 0 }] });
    assert.equal(bad.status, 400);
    assert.match((await bad.json()).error, /al menos 3 puntos/);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
