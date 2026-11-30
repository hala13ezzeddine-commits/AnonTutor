// Real-time chat for /assignments/:id/chat.
// The server rendered the page and the history; this keeps it live with Socket.IO.
// It reuses the connection opened by the header chat panel (public/js/chat-drawer.js).
(() => {
  const root = document.getElementById('chat');
  if (!root) return;

  const assignmentId = Number(root.dataset.assignmentId);
  const myRole = root.dataset.myRole;
  const isLive = root.dataset.live === 'true';
  const isClosed = root.dataset.closed === 'true';
  // The live bar exists only on an open, paid live job (views/assignments/chat.ejs)
  const hasLiveBar = isLive && !isClosed && root.dataset.paid === 'true';

  const $ = (id) => document.getElementById(id);
  const box = $('messages');
  const form = $('chatForm');
  const input = $('body');
  const onlineNames = new Set();
  let sessionTimer = null;

  const shared = window.AnonTutor || {};
  const socket = shared.socket || io();
  shared.activeChatId = String(assignmentId); // the header badge ignores messages shown here

  // ---------- Helpers ----------
  function showError(text) {
    $('chatError').textContent = text;
    setTimeout(() => { if ($('chatError').textContent === text) $('chatError').textContent = ''; }, 5000);
  }
  function initials(name = '') {
    const parts = name.replace(/([a-z])([A-Z])/g, '$1 $2').split(/[\s_]+/).filter(Boolean);
    return ((parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2)) || '?').toUpperCase();
  }
  function avatarHue(name = '') {
    let hash = 0;
    for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
    return hash;
  }

  // A small flag next to the other person's messages; public/js/app.js opens the report dialog.
  function reportButton(messageId) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'msg-report';
    b.title = 'Report message';
    b.setAttribute('aria-label', 'Report message');
    Object.assign(b.dataset, { reportType: 'message', reportId: messageId, reportLabel: 'this message' });
    b.innerHTML = '<i class="bi bi-flag"></i>'; // fixed markup, no user text
    return b;
  }

  // textContent (never innerHTML): a message like <script> is shown as text, not run.
  function addMessage(m) {
    const empty = box.querySelector('.empty-state');
    if (empty) empty.remove();
    const mine = m.sender_role === myRole;
    const row = document.createElement('div');
    row.className = mine ? 'msg-row mine' : 'msg-row';
    if (!mine) {
      const a = document.createElement('span');
      a.className = 'avatar avatar-sm';
      a.style.setProperty('--avatar-hue', avatarHue(m.sender_name));
      a.textContent = initials(m.sender_name);
      row.append(a);
    }
    const bubble = document.createElement('div');
    bubble.className = 'msg';
    shared.fillBubble(bubble, m); // photo/PDF (if any), text, time: shared with the chat panel
    row.append(bubble);
    if (!mine) row.append(reportButton(m.message_id));
    box.append(row);
    box.scrollTop = box.scrollHeight;
  }

  async function markRead() {
    try {
      const res = await fetch(`/api/assignments/${assignmentId}/messages/read`, { method: 'PATCH' });
      const json = await res.json();
      if (res.ok && shared.setUnread) shared.setUnread(json.data.unread);
    } catch { /* not critical */ }
  }

  // (5) Reload the history after every (re)connect. On failure, keep what is shown and say why.
  async function reloadHistory() {
    try {
      const res = await fetch(`/api/assignments/${assignmentId}/messages`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ? json.error.message : `HTTP ${res.status}`);
      if (json.data.length > 0) {
        box.replaceChildren();
        json.data.forEach(addMessage);
      }
    } catch (err) {
      showError(`Could not reload the chat history (${err.message}). The messages shown may be incomplete.`);
    }
  }

  function renderOnline() {
    $('online').textContent = onlineNames.size > 1 ? '· both online' : '';
  }
  function setConnection(text, on) {
    $('connStatus').textContent = text;
    $('connDot').className = on ? 'online-dot on' : 'online-dot';
  }

  // ---------- Live session ----------
  function showSession(session) {
    if (!hasLiveBar) return;
    clearInterval(sessionTimer);
    const running = session && session.status === 'active';
    $('liveBar').classList.toggle('active', Boolean(running));
    $('startBtn').hidden = Boolean(running);
    $('endBtn').hidden = !running;
    $('sessionInfo').textContent = running ? 'Live' : 'No session';
    $('sessionTimer').textContent = '';
    if (!running) return;
    const started = new Date(session.started_at);
    const tick = () => {
      const s = Math.max(0, Math.floor((Date.now() - started) / 1000));
      $('sessionTimer').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    };
    tick();
    sessionTimer = setInterval(tick, 1000);
  }
  const startedAt = hasLiveBar ? $('sessionTimer').dataset.startedAt : '';
  if (startedAt) showSession({ status: 'active', started_at: startedAt });

  // ---------- Socket events ----------
  box.scrollTop = box.scrollHeight;

  function join() {
    setConnection('Connected', true);
    socket.emit('join-assignment', { assignmentId }, async (reply) => {
      if (reply.error) return showError(reply.error.message);
      onlineNames.clear();
      reply.data.online.forEach((name) => onlineNames.add(name));
      renderOnline();
      await reloadHistory();
      if (hasLiveBar) {
        try {
          const res = await fetch(`/api/assignments/${assignmentId}/sessions/active`);
          const json = await res.json();
          if (res.ok) showSession(json.data);
        } catch {
          showError('Could not check the live session status.');
        }
      }
    });
  }
  socket.on('connect', join);
  if (socket.connected) join(); // the shared connection may already be open

  socket.on('disconnect', () => setConnection('Reconnecting…', false));
  socket.on('connect_error', (err) => {
    setConnection(err.message === 'UNAUTHORIZED' ? 'Logged out. Please log in again.' : 'Connection problem…', false);
  });
  socket.on('new-message', (m) => {
    if (Number(m.assignment_id) !== assignmentId) return;
    addMessage(m);
    if (m.sender_role !== myRole) markRead();
  });
  socket.on('typing', (t) => {
    if (Number(t.assignmentId) === assignmentId) $('typing').textContent = t.isTyping ? `${t.anonymous_name} is typing…` : '';
  });
  socket.on('presence', (p) => {
    if (Number(p.assignmentId) !== assignmentId) return;
    if (p.online) onlineNames.add(p.anonymous_name);
    else onlineNames.delete(p.anonymous_name);
    renderOnline();
  });
  // Demo payments: the student just paid → reload so the chat opens (messages, files, live session)
  socket.on('payment-confirmed', (p) => {
    if (Number(p.assignment_id) === assignmentId && root.dataset.paid !== 'true') window.location.reload();
  });
  socket.on('session-started', (s) => { if (Number(s.assignment_id) === assignmentId) showSession(s); });
  socket.on('session-ended', (s) => { if (Number(s.assignment_id) === assignmentId) showSession(null); });

  // ---------- Sending ----------
  if (form) {
    const attach = shared.setupAttach(form, showError);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = input.value;
      const file = attach.file();
      if (file) { // a photo/PDF: uploaded over HTTP, then the server announces it through Socket.IO
        if (body.length > 4000) return showError('The caption can be at most 4000 characters.');
        shared.setSending(form, true);
        try {
          await shared.sendFile(assignmentId, file, body);
          attach.clear();
          input.value = '';
          input.style.height = '';
        } catch (err) {
          showError(err.message);
        } finally {
          shared.setSending(form, false);
        }
        return;
      }
      if (!body.trim()) return showError('Write a message first.');
      if (body.length > 4000) return showError('Messages can be at most 4000 characters.');
      if (!socket.connected) return showError('You are offline. Wait until the chat reconnects, then send again.');
      socket.emit('send-message', { assignmentId, body }, (reply) => {
        if (reply.error) return showError(reply.error.message);
        input.value = '';
        input.style.height = '';
      });
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        form.requestSubmit();
      }
    });

    let typingTimeout = null;
    input.addEventListener('input', () => {
      input.style.height = '';
      input.style.height = `${Math.min(input.scrollHeight, 140)}px`;
      if (!typingTimeout) socket.emit('typing', { assignmentId, isTyping: true });
      clearTimeout(typingTimeout);
      typingTimeout = setTimeout(() => {
        socket.emit('typing', { assignmentId, isTyping: false });
        typingTimeout = null;
      }, 1500);
    });
  }

  if (hasLiveBar) {
    $('startBtn').addEventListener('click', () => {
      socket.emit('start-session', { assignmentId }, (r) => r.error && showError(r.error.message));
    });
    $('endBtn').addEventListener('click', () => {
      if (!confirm('End the live session?')) return;
      socket.emit('end-session', { assignmentId }, (r) => r.error && showError(r.error.message));
    });
  }
})();
