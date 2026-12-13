// Shared by every page: which server is selected, safe HTML, and API calls.
const GUILD_ID = new URLSearchParams(location.search).get('guild');
if (!/^\d+$/.test(GUILD_ID || '')) location.replace('/servers');

// Anything from Discord (names, reasons, messages) must pass through this.
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function api(path, options) {
  const res = await fetch(`/api/guilds/${GUILD_ID}${path}`, options);
  if (res.status === 401) location.replace('/login.html');
  if (res.status === 403 && (!options || !options.method)) location.replace('/servers');
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res;
}

for (const link of document.querySelectorAll('a.nav-item, a.quick-action-card')) {
  link.href = `${link.getAttribute('href')}?guild=${GUILD_ID}`;
}

const switcher = document.createElement('a');
switcher.className = 'nav-item';
switcher.href = '/servers';
switcher.innerHTML = '<span class="nav-icon"><img src="/assets/swap.png" alt=""></span> <span>Switch Server</span>';
document.querySelector('.sidebar-nav')?.append(switcher);

api('').then(r => r.json()).then(g => { switcher.lastElementChild.textContent = `${g.name} — switch`; });
