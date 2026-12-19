// Serveur relais du jeu de cartes Krystopolis, version à héberger en ligne (Render, Railway, un VPS…).
// Même fonctionnement que Godot/serveur/relais.gd : salons à code, puis transmission des messages.
// Lancer : npm install puis npm start. Le port vient de la variable PORT (sinon 7777).
const http = require('http');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 7777;
const LETTRES = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const salons = new Map(); // code -> [hote, invite|null]

const serveurHttp = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Serveur Krystopolis en marche. Salons ouverts : ' + salons.size + '\n');
});
const wss = new WebSocketServer({ server: serveurHttp });

function envoyer(ws, d) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(d)); }
function nouveauCode() {
  let c = '';
  while (!c || salons.has(c)) { c = ''; for (let i = 0; i < 4; i++) c += LETTRES[Math.floor(Math.random() * LETTRES.length)]; }
  return c;
}
function quitterSalon(ws) {
  const code = ws.salon;
  if (!code || !salons.has(code)) return;
  const [h, i] = salons.get(code);
  const autre = h === ws ? i : h;
  salons.delete(code);
  ws.salon = '';
  if (autre) { autre.salon = ''; envoyer(autre, { t: 'parti' }); }
}

wss.on('connection', (ws) => {
  ws.salon = '';
  ws.on('message', (data) => {
    const brut = data.toString();
    let d; try { d = JSON.parse(brut); } catch { return; }
    if (!d || typeof d !== 'object') return;
    if (d.t === 'ping') return envoyer(ws, { t: 'pong' });
    if (d.t === 'creer') {
      quitterSalon(ws);
      const code = nouveauCode();
      salons.set(code, [ws, null]);
      ws.salon = code;
      return envoyer(ws, { t: 'salon', code });
    }
    if (d.t === 'rejoindre') {
      const code = String(d.code || '').trim().toUpperCase();
      const s = salons.get(code);
      if (!s) return envoyer(ws, { t: 'erreur', txt: 'Aucune partie avec le code ' + code + '.' });
      if (s[1]) return envoyer(ws, { t: 'erreur', txt: 'Cette partie a déjà deux joueurs.' });
      quitterSalon(ws);
      s[1] = ws; ws.salon = code;
      envoyer(s[0], { t: 'pret', role: 0 });
      envoyer(ws, { t: 'pret', role: 1 });
      return;
    }
    const s = salons.get(ws.salon);
    if (!s) return;
    const autre = s[0] === ws ? s[1] : s[0];
    if (autre && autre.readyState === 1) autre.send(brut);
  });
  ws.on('close', () => quitterSalon(ws));
});

serveurHttp.listen(PORT, () => console.log('Serveur Krystopolis prêt sur le port ' + PORT));
