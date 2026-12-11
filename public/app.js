const byId = id => document.getElementById(id);
const money = amount => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
let state;
let busy = false;

function message(text, error = false) {
  const box = byId('message');
  box.textContent = text;
  box.classList.toggle('error', error);
  box.hidden = false;
}

async function api(path = '', options = {}) {
  const response = await fetch(`/api/parking${path}`, { ...options, headers: { 'Content-Type': 'application/json' } });
  const body = await response.json();
  if (!response.ok) throw new Error(body.message || `Request failed (${response.status}).`);
  return body;
}

function cell(text) {
  const node = document.createElement('td');
  node.textContent = text;
  return node;
}

function render(snapshot) {
  state = snapshot;
  for (const key of ['capacity', 'occupied', 'available']) byId(key).textContent = snapshot[key];
  byId('rate').textContent = money(snapshot.hourlyRate);
  byId('connection').textContent = 'Connected';
  byId('ticket-count').textContent = `${snapshot.tickets.length} vehicle${snapshot.tickets.length === 1 ? '' : 's'}`;
  byId('empty').hidden = snapshot.tickets.length > 0;
  byId('bays').replaceChildren();
  for (let slot = 1; slot <= snapshot.capacity; slot++) {
    const ticket = snapshot.tickets.find(item => item.slot === slot);
    const bay = document.createElement('div');
    bay.className = `bay${ticket ? ' taken' : ''}`;
    const number = document.createElement('span'); number.className = 'bay-number'; number.textContent = `BAY ${String(slot).padStart(2, '0')}`;
    const label = document.createElement('strong'); label.textContent = ticket ? ticket.plate : 'Available';
    const status = document.createElement('small'); status.textContent = ticket ? 'Vehicle parked' : 'Ready for arrival';
    bay.append(number, label, status); byId('bays').append(bay);
  }
  byId('tickets').replaceChildren();
  for (const ticket of snapshot.tickets) {
    const row = document.createElement('tr');
    const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(ticket.enteredAt)) / 60000));
    const action = document.createElement('td');
    const button = document.createElement('button'); button.className = 'checkout'; button.type = 'button'; button.textContent = 'Check out →';
    button.setAttribute('aria-label', `Check out ${ticket.plate}`);
    button.disabled = busy;
    button.addEventListener('click', () => checkout(ticket.id)); action.append(button);
    row.append(cell(ticket.plate), cell(String(ticket.slot).padStart(2, '0')), cell(new Date(ticket.enteredAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })), cell(`${minutes} min`), action);
    byId('tickets').append(row);
  }
}

async function refresh() {
  try { render(await api()); }
  catch (error) { byId('connection').textContent = 'Offline'; message(error.message, true); }
}

async function checkout(id) {
  if (busy) return;
  busy = true;
  byId('park-button').disabled = true;
  if (state) render(state);
  try {
    const receipt = await api(`/entries/${encodeURIComponent(id)}`, { method: 'DELETE' });
    byId('receipt-details').textContent = `${receipt.plate} · Bay ${String(receipt.slot).padStart(2, '0')} · ${receipt.parkedMinutes} minutes parked`;
    byId('receipt-fee').textContent = money(receipt.fee);
    byId('receipt').hidden = false;
    message(`${receipt.plate} checked out. Bay ${receipt.slot} is free again.`);
  } catch (error) { message(error.message, true); }
  finally { busy = false; byId('park-button').disabled = false; await refresh(); }
}

byId('entry-form').addEventListener('submit', async event => {
  event.preventDefault(); if (busy) return;
  busy = true; byId('park-button').disabled = true;
  try {
    const ticket = await api('/entries', { method: 'POST', body: JSON.stringify({ plate: byId('plate').value }) });
    message(`${ticket.plate} checked in to bay ${ticket.slot}.`);
    byId('entry-form').reset();
  } catch (error) { message(error.message, true); }
  finally { busy = false; byId('park-button').disabled = false; await refresh(); }
});
byId('refresh').addEventListener('click', refresh);
setInterval(() => { if (!busy) refresh(); }, 15000);
refresh();
