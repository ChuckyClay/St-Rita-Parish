const API_BASE = 'https://api.stritaparishnchiru.com';

/* =========================
   UTILITIES
========================= */

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json();
}

function setLoading(container, text = 'Loading...') {
  container.innerHTML = `<div class="card"><p>${escapeHtml(text)}</p></div>`;
}

function setError(container, text = 'Unable to load data.') {
  container.innerHTML = `<div class="card"><p>${escapeHtml(text)}</p></div>`;
}

function setEmpty(container, text = 'No data available.') {
  container.innerHTML = `<div class="card"><p>${escapeHtml(text)}</p></div>`;
}

function initDonateAutomation() {
  const form = document.getElementById('donate-form');
  const amountInput = document.getElementById('donate-amount');
  const purposeInput = document.getElementById('donate-purpose');
  const statusOutput = document.getElementById('donate-status');
  const copyButton = document.getElementById('copy-donate-details');
  const paybillNumber = document.getElementById('paybill-number');
  const paybillAccount = document.getElementById('paybill-account');

  if (!form || !amountInput || !purposeInput || !statusOutput || !copyButton || !paybillNumber || !paybillAccount) {
    return;
  }

  function setStatus(message, type = 'success') {
    statusOutput.textContent = message;
    statusOutput.classList.remove('donate-status-success', 'donate-status-error');
    statusOutput.classList.add(type === 'error' ? 'donate-status-error' : 'donate-status-success');
  }

  async function copyDetails() {
    const payload = [
      'St. Rita Parish Donation Details',
      `Paybill: ${paybillNumber.textContent.trim()}`,
      `Account Number: ${paybillAccount.textContent.trim()}`,
      amountInput.value ? `Amount: KES ${amountInput.value.trim()}` : null,
      purposeInput.value ? `Purpose: ${purposeInput.value.trim()}` : null
    ].filter(Boolean).join('\n');

    try {
      await navigator.clipboard.writeText(payload);
      setStatus('Payment details copied. Use them in M-Pesa Paybill.', 'success');
    } catch (err) {
      console.error('Copy donation details failed:', err);
      setStatus('Copy failed. You can still read the details on screen.', 'error');
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    setStatus('Payment details updated. Copy them and complete the Paybill payment.', 'success');
  });

  copyButton.addEventListener('click', copyDetails);
}

/* =========================
   MOBILE MENU
========================= */

function initMenuToggle() {
  const toggle = document.getElementById('menu-toggle');
  const nav = document.querySelector('.site-header nav');

  if (!toggle || !nav) return;

  function openMenu() {
    nav.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeMenu() {
    nav.classList.remove('open');
    document.body.style.overflow = '';
  }

  function isOpen() {
    return nav.classList.contains('open');
  }

  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    if (isOpen()) {
      closeMenu();
    } else {
      openMenu();
    }
  });

  nav.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      closeMenu();
    });
  });

  document.addEventListener('click', (e) => {
    if (isOpen() && !nav.contains(e.target) && !toggle.contains(e.target)) {
      closeMenu();
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 768) {
      closeMenu();
    }
  });
}

/* =========================
   DAILY READINGS PREVIEW (HOME)
========================= */

async function loadDailyReadingsPreview() {
  const container = document.getElementById('daily-readings-preview');
  if (!container) return;

  setLoading(container, 'Loading today’s readings...');

  try {
    const readings = await fetchJson(`${API_BASE}/api/readings?lang=en`);

    if (!Array.isArray(readings) || readings.length === 0) {
      setEmpty(container, 'No readings available today.');
      return;
    }

    const first = readings[0];

    container.innerHTML = `
      <h3>${escapeHtml(first.day_title || 'Daily Reading')}</h3>
      ${first.lectionary ? `<p class="meta">${escapeHtml(first.lectionary)}</p>` : ''}
      <p><strong>${escapeHtml(first.title)}</strong></p>
      <p class="muted">${escapeHtml((first.content || '').slice(0, 180))}...</p>
    `;
  } catch (err) {
    console.error('Daily readings preview error:', err);
    setError(container, 'Unable to load daily readings.');
  }
}

/* =========================
   ANNOUNCEMENTS PREVIEW (HOME)
========================= */

async function loadAnnouncementsPreview() {
  const container = document.getElementById('announcements-preview');
  if (!container) return;

  setLoading(container, 'Loading announcements...');

  try {
    const announcements = await fetchJson(`${API_BASE}/api/announcements`);

    if (!Array.isArray(announcements) || announcements.length === 0) {
      setEmpty(container, 'No announcements available.');
      return;
    }

    const top = announcements.slice(0, 3);

    container.innerHTML = top.map(a => `
      <div class="card">
        <h3>${escapeHtml(a.title)}</h3>
        <p class="meta">${new Date(a.date).toLocaleDateString()}</p>
        <p>${escapeHtml((a.content || '').slice(0, 120))}...</p>
      </div>
    `).join('');
  } catch (err) {
    console.error('Announcements preview error:', err);
    setError(container, 'Unable to load announcements.');
  }
}

/* =========================
   EVENTS PREVIEW (HOME)
========================= */

async function loadEventsPreview() {
  const container = document.getElementById('events-preview');
  if (!container) return;

  setLoading(container, 'Loading events...');

  try {
    const events = await fetchJson(`${API_BASE}/api/events`);

    if (!Array.isArray(events) || events.length === 0) {
      setEmpty(container, 'No upcoming events.');
      return;
    }

    const top = events.slice(0, 3);

    container.innerHTML = events.map(event => `
      <div class="card">
        <h3>${event.title}</h3>

        <p class="meta">
          ${new Date(event.date).toLocaleDateString()} 
          ${event.time ? `• ${event.time}` : ''}
        </p>

        <p>${event.description}</p>

        <div class="countdown" 
            data-date="${event.date}" 
            data-time="${event.time}">
          Loading timer...
        </div>
      </div>
    `).join('');
    startCountdowns();
  } catch (err) {
    console.error('Events preview error:', err);
    setError(container, 'Unable to load events.');
  }
}

function startCountdowns() {
  const elements = document.querySelectorAll('.countdown');

  elements.forEach(el => {
    const date = el.getAttribute('data-date');
    const time = el.getAttribute('data-time') || "00:00";

    // Combine date + time properly
    const eventDateTime = new Date(`${date}T${time}`).getTime();

    // Set an end time 5 hours after the event starts
    const endTime = eventDateTime + (5 * 60 * 60 * 1000);

    const interval = setInterval(() => {
      const now = new Date().getTime();
      const distance = eventDateTime - now;

      const days = Math.floor(distance / (1000 * 60 * 60 * 24));
      const hours = Math.floor((distance / (1000 * 60 * 60)) % 24);
      const minutes = Math.floor((distance / (1000 * 60)) % 60);
      const seconds = Math.floor((distance / 1000) % 60);

      if (now >= endTime) {
        clearInterval(interval);
        el.innerHTML = `<span class="event-ended">⚫ Event Ended</span>`;
        return;
      }

      if (now >= eventDateTime) {
        clearInterval(interval);
        el.innerHTML = `<span class="event-started">🟢 Event Started</span>`;
        return;
      }

      if (days > 0) {
        el.innerHTML = `Starts in: ${days}d ${hours}h ${minutes}m ${seconds}s`;
      } 
      else if (hours > 0) {
        el.innerHTML = `Starts in: ${hours}h ${minutes}m ${seconds}s`;
      } 
      else if (minutes > 0) {
        el.innerHTML = `🔴 Starting Soon: ${minutes}m ${seconds}s`;
      } 
      else {
        el.innerHTML = `⚡ Few Seconds: ${seconds}s`;
      }

    }, 1000);
  });
}

/* =========================
   CHATBOT INJECTION
========================= */

function injectChatbot() {
  if (document.getElementById('chatbot-shell')) return;

  const shell = document.createElement('div');
  shell.id = 'chatbot-shell';
  shell.className = 'chatbot-shell';

  shell.innerHTML = `
    <button id="chatbot-toggle" class="chatbot-toggle" type="button">Ask Rita</button>

    <div id="chatbot-panel" class="chatbot-panel" style="display:none;">
      <div class="chatbot-header">
        <strong>Rita</strong>
      </div>

      <div id="chatbot-messages" class="chatbot-messages">
        <div class="chatbot-message bot">
          Welcome. I'm Rita, your Catholic assistant. I can help with Catholic questions and St. Rita Parish information.
        </div>

        <div class="chatbot-quick">
          <button type="button" data-quick="Guide me through the rosary">Rosary</button>
          <button type="button" data-quick="What are today’s readings?">Readings</button>
          <button type="button" data-quick="What are the mass times?">Mass Times</button>
        </div>
      </div>

      <form id="chatbot-form" class="chatbot-form">
        <input id="chatbot-input" type="text" placeholder="Ask a Catholic question..." required />
        <button type="submit">Send</button>
      </form>
    </div>
  `;

  document.body.appendChild(shell);
}

/* =========================
   CHATBOT LOGIC
========================= */

function appendChatMessage(role, text) {
  const box = document.getElementById('chatbot-messages');
  if (!box) return;

  const div = document.createElement('div');
  div.className = `chatbot-message ${role}`;
  div.textContent = text;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function showTyping() {
  const box = document.getElementById('chatbot-messages');
  if (!box) return;

  removeTyping();

  const div = document.createElement('div');
  div.className = 'chatbot-message bot typing';
  div.id = 'typing-indicator';
  div.textContent = 'Thinking ...';

  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function removeTyping() {
  const existing = document.getElementById('typing-indicator');
  if (existing) existing.remove();
}

function sendQuick(text) {
  const input = document.getElementById('chatbot-input');
  const form = document.getElementById('chatbot-form');
  if (!input || !form) return;

  input.value = text;
  form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
}

function initCatholicChatbot() {
  const toggle = document.getElementById('chatbot-toggle');
  const panel = document.getElementById('chatbot-panel');
  const form = document.getElementById('chatbot-form');
  const input = document.getElementById('chatbot-input');
  const shell = document.getElementById('chatbot-shell');

  if (!toggle || !panel || !form || !input || !shell) return;

  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
  });

  document.addEventListener('click', (e) => {
    if (
      panel.style.display === 'block' &&
      !panel.contains(e.target) &&
      !toggle.contains(e.target)
    ) {
      panel.style.display = 'none';
    }
  });

  shell.querySelectorAll('[data-quick]').forEach(btn => {
    btn.addEventListener('click', () => {
      sendQuick(btn.getAttribute('data-quick') || '');
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const message = input.value.trim();
    if (!message) return;

    appendChatMessage('user', message);
    input.value = '';
    showTyping();

    try {
      const res = await fetch(`${API_BASE}/api/ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message })
      });

      const data = await res.json();
      removeTyping();

      appendChatMessage(
        'bot',
        data.reply || data.error || 'No response available.'
      );
    } catch (err) {
      console.error('Chatbot error:', err);
      removeTyping();
      appendChatMessage('bot', 'Sorry, I could not respond right now.');
    }
  });
}

/* =========================
   ANIMATIONS
========================= */

function runFadeAnimations() {
  document.querySelectorAll('.fade-up').forEach(el => {
    el.style.animationPlayState = 'running';
  });
}


/* =========================
   HOME LITURGICAL COLOUR
========================= */

function loadHomeLiturgicalColour() {
  const container = document.getElementById('home-liturgical-colour');

  if (!container) return;

  if (typeof getLiturgicalColour !== 'function') {
    container.innerHTML = '<p>Liturgical colour information is unavailable.</p>';
    return;
  }

  const today = new Date();
  const result = getLiturgicalColour(today);

  const formattedDate = today.toLocaleDateString('en-KE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  container.innerHTML = `
    <div class="home-liturgical-colour-content">
      <div
        class="liturgical-colour-swatch"
        style="background-color: ${result.hex};"
        aria-label="${escapeHtml(result.name)}"
      ></div>

      <div>
        <p class="meta">${escapeHtml(formattedDate)}</p>
        <h3>${escapeHtml(result.name)}</h3>
        <p><strong>${escapeHtml(result.celebration)}</strong></p>
        <p>${escapeHtml(result.description)}</p>
        <p class="muted">${escapeHtml(result.meaning)}</p>
      </div>
    </div>
  `;
}


/* =========================
   INIT
========================= */

document.addEventListener('DOMContentLoaded', () => {
  initMenuToggle();
  loadHomeLiturgicalColour();
  loadDailyReadingsPreview();
  loadAnnouncementsPreview();
  loadEventsPreview();

  initDonateAutomation();
  injectChatbot();
  initCatholicChatbot();
  runFadeAnimations();
});