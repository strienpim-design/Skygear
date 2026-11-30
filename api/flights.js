module.exports = async (req, res) => {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('content-type', 'application/json');
  const q = req.query;
  if (q.fetch) {
    const t = new URL(q.fetch);
    if (!['api.planespotters.net', 'api.adsbdb.com'].includes(t.hostname)) return res.status(403).send('{}');
    const r = await fetch(t);
    return res.status(r.status).send(await r.text());
  }
  const lat = +q.lat, lon = +q.lon, r = +(q.r || 50);
  if (!lat || !lon) return res.status(400).send('{"error":"lat/lon"}');
  const d = r * 1.852 / 111, dl = d / Math.cos(lat * Math.PI / 180), errs = [];
  const srcs = [
    ['adsb.lol', `https://api.adsb.lol/v2/point/${lat}/${lon}/${r}`, j => j.ac],
    ['airplanes.live', `https://api.airplanes.live/v2/point/${lat}/${lon}/${r}`, j => j.ac],
    ['adsb.one', `https://api.adsb.one/v2/point/${lat}/${lon}/${r}`, j => j.ac || j.aircraft],
    ['adsb.fi', `https://opendata.adsb.fi/api/v2/lat/${lat}/lon/${lon}/dist/${r}`, j => j.aircraft || j.ac],
    ['opensky', `https://opensky-network.org/api/states/all?lamin=${lat - d}&lomin=${lon - dl}&lamax=${lat + d}&lomax=${lon + dl}`,
      j => (j.states || []).map(s => ({hex: s[0], flight: s[1], lon: s[5], lat: s[6], alt_baro: s[8] ? 'ground' : (s[7] == null ? null : Math.round(s[7] * 3.281)), gs: (s[9] || 0) * 1.944, track: s[10]}))]
  ];
  for (const [n, x, f] of srcs) {
    try {
      const resp = await fetch(x, {headers: {'user-agent': 'SkyEar/1.0'}});
      const t = await resp.text();
      try {
        const ac = f(JSON.parse(t));
        if (Array.isArray(ac) && ac.length) return res.status(200).send(JSON.stringify({ac, src: n}));
      } catch (e) {}
      errs.push(n + ': ' + resp.status + ' ' + t.slice(0, 60));
    } catch (e) { errs.push(n + ': ' + e.message); }
  }
  res.status(502).send(JSON.stringify({ac: [], errs}));
};
