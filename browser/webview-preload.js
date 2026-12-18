// Runs inside every page. Detects login fields, captures submitted credentials,
// and autofills saved ones. Talks only to the Nova host window, never the network.
const { ipcRenderer } = require('electron');

const visible = (el) => el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length);
const pwField = () => [...document.querySelectorAll('input[type=password]')].find(visible);
function userField(pw) {
  const scope = pw.form || document;
  const cands = [...scope.querySelectorAll('input')].filter(i =>
    i !== pw && visible(i) && ['text', 'email', 'tel', 'search', ''].includes((i.type || '').toLowerCase()));
  // The username is normally the text field right before the password.
  const before = cands.filter(i => pw.compareDocumentPosition(i) & Node.DOCUMENT_POSITION_PRECEDING);
  return before[before.length - 1] || cands[0] || null;
}

let last = '';
function capture() {
  const pw = pwField();
  if (!pw || !pw.value) return;
  const u = userField(pw);
  const cred = { username: u ? u.value : '', password: pw.value };
  const sig = cred.username + '\n' + cred.password;
  if (sig === last) return;           // don't offer the same pair twice
  last = sig;
  ipcRenderer.sendToHost('nova-login', cred);
}
document.addEventListener('submit', capture, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && pwField()) setTimeout(capture, 0); }, true);
document.addEventListener('click', (e) => {
  if (e.target.closest('button, input[type=submit], [role=button], [type=button]')) setTimeout(capture, 30);
}, true);

function fill(cred) {
  const pw = pwField();
  if (!pw) return;
  const set = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  const u = userField(pw);
  if (u && cred.username) set(u, cred.username);
  set(pw, cred.password);
}
ipcRenderer.on('nova-fill', (_e, cred) => { fill(cred); setTimeout(() => fill(cred), 600); });

const announce = () => pwField() && ipcRenderer.sendToHost('nova-has-login', location.origin);
window.addEventListener('DOMContentLoaded', () => setTimeout(announce, 100));
window.addEventListener('load', () => setTimeout(announce, 300));
