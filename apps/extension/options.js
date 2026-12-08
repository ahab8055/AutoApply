const $ = (id) => document.getElementById(id);
chrome.storage.local.get(['api', 'token']).then(({ api, token }) => {
  $('api').value = api ?? 'http://localhost:4561/api';
  $('token').value = token ?? '';
});
$('save').onclick = async () => {
  $('msg').dataset.tone = 'busy';
  $('msg').textContent = 'Checking…';
  const api = $('api').value.trim().replace(/\/+$/, '');
  const token = $('token').value.trim();
  await chrome.storage.local.set({ api, token });
  // check it works: /auth/me with the token
  const res = await fetch(`${api}/auth/me`, { headers: { authorization: `Bearer ${token}` } }).catch((e) => ({ ok: false, statusText: e.message }));
  $('msg').dataset.tone = res.ok ? 'ok' : 'error';
  $('msg').textContent = res.ok ? `Connected as ${(await res.json()).email}.` : `Saved, but the API refused it (${res.status ?? res.statusText}).`;
};
