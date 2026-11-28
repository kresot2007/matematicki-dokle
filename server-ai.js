'use strict';

// Runs the original server with narrowly-scoped runtime patches to integrate
// Wikipedia answer ranking while keeping the main app in server.js.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const serverPath = path.join(__dirname, 'server.js');
let source = fs.readFileSync(serverPath, 'utf8').replace(/\r\n/g, '\n');

const replaceOnce = (text, before, after, label) => {
  if (!text.includes(before)) throw new Error(`Could not apply ${label} patch to server.js`);
  return text.replace(before, after);
};

source = replaceOnce(
  source,
  "const { WebSocketServer } = require('ws');",
  "const { WebSocketServer } = require('ws');\nconst { evaluateAnswer } = require('./answer-ranker');",
  'answer-ranker import',
);
source = replaceOnce(source, "ws.on('message', raw => {", "ws.on('message', async raw => {", 'async WebSocket handler');
source = replaceOnce(
  source,
  'answered: r.answers.has(p.id), gained:',
  "answered: r.answers.has(p.id), answerText: (r.answers.get(p.id) || {}).text || '', gained:",
  'current answer state',
);
source = replaceOnce(
  source,
  'else tier = tierOf(total <= 1 ? 1 : 1 - (c - 1) / (total - 1));',
  'else if (a.aiTier != null) tier = a.aiTier;\n    else tier = tierOf(total <= 1 ? 1 : 1 - (c - 1) / (total - 1));',
  'Wikipedia answer scoring',
);

const answerBranch = /    } else if \(m\.t === 'ans'[\s\S]*?room\.answers\.size >= room\.players\.size\) reveal\(room\); else push\(room\);\n    }/;
if (!answerBranch.test(source)) throw new Error('Could not locate answer handler in server.js');
source = source.replace(answerBranch, `    } else if (m.t === 'ans' && room && pid && room.phase === 'q' && Date.now() >= room.openAt && Date.now() <= room.endsAt) {
      const text = String(m.text || '').trim().slice(0, 80);
      if (!text) return;
      if (!m.force) { const s = suggest(room, text); if (s) return send(ws, { t: 'confirm', text, suggestion: s }); }
      const qd = QUESTIONS[room.i];

      // Točna pitanja ostaju strogo provjerena.
      if (qd.correct && norm(text) !== norm(qd.correct))
        return send(ws, { t: 'reject', text, reason: 'wrong', correct: qd.correct });

      let accepted = { text, n: norm(text), t: Date.now() };

      // Sva otvorena pitanja (sa ili bez known popisa) rangiraju se putem
      // hrvatske Wikipedije i broja pregleda stranice.
      if (!qd.correct) {
        send(ws, { t: 'checking', text });
        const result = await evaluateAnswer(qd.q, text);
        if (room.phase !== 'q' || Date.now() > room.endsAt)
          return send(ws, { t: 'reject', text, reason: 'expired' });
        if (!result.valid)
          return send(ws, { t: 'reject', text, reason: result.reason || 'wrong' });
        accepted = { ...accepted, text: result.canonical, n: norm(result.canonical), aiTier: result.tier };
      }

      // Zamijeniti Map ključ dozvoljava mijenjanje odgovora do isteka vremena.
      room.answers.set(pid, accepted);
      push(room);
    }`);

source = replaceOnce(
  source,
  "if(a&&!a.disabled){a.focus();a.setSelectionRange(a.value.length,a.value.length);}",
  "if(a&&!a.disabled)a.setSelectionRange(a.value.length,a.value.length);",
  'manual keyboard opening',
);
source = replaceOnce(source, "(th||checking?'disabled':'autofocus')", "(th||checking?'disabled':'')", 'remove input autofocus');
source = replaceOnce(
  source,
  "+(M.answered?'<p class=\"chalk\">Odgovor je prihvaćen. Čekamo ostale.</p>':pend?",
  "+(pend?",
  'answer revision UI',
);
source = replaceOnce(
  source,
  "if(m.t==='reject'){checking=false;pend=null;rej=true;lastTry=m.text;draw();}",
  "if(m.t==='reject'){checking=false;pend=null;rej=true;lastTry=m.text;draw();}",
  'answer rejection UI',
);
source = replaceOnce(
  source,
  "if(m.t==='me'){m.openAt=Date.now()+m.think;",
  "if(m.t==='me'){if(m.answerText)lastTry=m.answerText;m.openAt=Date.now()+m.think;",
  'restore accepted answer text',
);

const patchedModule = new Module(serverPath, module);
patchedModule.filename = serverPath;
patchedModule.paths = Module._nodeModulePaths(__dirname);
patchedModule._compile(source, serverPath);
