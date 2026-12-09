const fs = require('fs');
const path = require('path');

// On Railway set DATA_DIR=/data and attach a Volume mounted at /data so data survives redeploys.
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DATA_DIR, 'db.json');
let db = { counter: 0, tickets: {}, closed: {}, snippets: {} };

try {
  if (fs.existsSync(FILE)) db = { ...db, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) };
} catch (e) {
  console.error('Could not read db.json, starting fresh:', e.message);
}

function save() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, FILE);
}

module.exports = {
  nextId() { db.counter += 1; save(); return db.counter; },
  addTicket(t) { db.tickets[t.channelId] = t; save(); },
  getByChannel(id) { return db.tickets[id] || null; },
  getByUser(userId) { return Object.values(db.tickets).find(t => t.userId === userId) || null; },
  update(t) { db.tickets[t.channelId] = t; save(); },
  closeTicket(t) {
    delete db.tickets[t.channelId];
    db.closed[t.id] = t;
    save();
  },
  getClosed(id) { return db.closed[id] || null; },
  updateClosed(t) { db.closed[t.id] = t; save(); },
  snippets: {
    all() { return db.snippets; },
    get(n) { return db.snippets[n] || null; },
    set(n, content, by) { db.snippets[n] = { content, by, updated: Date.now() }; save(); },
    del(n) { const had = !!db.snippets[n]; delete db.snippets[n]; save(); return had; },
  },
};
