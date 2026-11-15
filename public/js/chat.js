// Real-time chat for /assignments/:id/chat.
// The server already rendered the page and the history; this script keeps it live with Socket.IO.
(() => {
  const root = document.getElementById('chat');
  if (!root) return;

  const assignmentId = Number(root.dataset.assignmentId);
  const myRole = root.dataset.myRole;
  const isLive = root.dataset.live === 'true';
  const isClosed = root.dataset.closed === 'true';

  const $ = (id) => document.getElementById(id);
  const box = $('messages');
  const form = $('chatForm');
  const input = $('body');
  const errorEl = $('chatError');
  const typingEl = $('typing');
  const onlineNames = new Set();
  let sessionTimer = null;

  // ---------- Helpers ----------
  function showError(text) {
    errorEl.textContent = text;
    setTimeout(() => {
      if (errorEl.textContent === text) errorEl.textContent = '';
    }, 5000);
  }

  function formatTime(iso) {
    return new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  }

  // textContent (never innerHTML): a message like <script> is shown as text, not run.
  function addMessage(m) {
    const empty = $('emptyNote');
    if (empty) empty.remove();

    const div = document.createElement('div');
    div.className = m.sender_role === myRole ? 'msg mine' : 'msg';
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = `${m.sender_name} · ${formatTime(m.sent_at)}`;
    div.append(meta, document.createTextNode(m.body));
    box.append(div);
    box.scrollTop = box.scrollHeight;
  }

  async function reloadHistory() {
    const res = await fetch(`/api/assignments/${assignmentId}/messages`);
    const json = await res.json();
    if (!json.data) return;
    box.replaceChildren();
    json.data.forEach(addMessage);
    box.scrollTop = box.scrollHeight;
  }

  function renderOnline() {
    $('online').textContent = onlineNames.size > 0 ? `Online: ${[...onlineNames].join(', ')}` : '';
  }

  function setConnection(text, on) {
    $('connStatus').textContent = text;
    $('connDot').className = on ? 'dot on' : 'dot';
  }

  // ---------- Live session bar ----------
  function showSession(session) {
    if (!isLive || isClosed) return;
    clearInterval(sessionTimer);
    const running = session && session.status === 'active';
    $('liveBar').classList.toggle('active', Boolean(running));
    $('startBtn').hidden = Boolean(running);
    $('endBtn').hidden = !running;
    $('sessionInfo').textContent = running ? 'Live session running' : 'No live session';
    $('sessionTimer').textContent = '';
    if (!running) return;

    const started = new Date(session.started_at);
    const tick = () => {
      const s = Math.max(0, Math.floor((Date.now() - started) / 1000));
      $('sessionTimer').textContent = `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
    };
    tick();
    sessionTimer = setInterval(tick, 1000);
  }

  // Timer for a session that was already running when the page loaded
  const startedAt = isLive && !isClosed ? $('sessionTimer').dataset.startedAt : '';
  if (startedAt) showSession({ status: 'active', started_at: startedAt });

  // ---------- Socket.IO ----------
  box.scrollTop = box.scrollHeight;
  const socket = io();

  // (2) + (5) from the proposal: join the room, then reload history and session state.
  socket.on('connect', () => {
    setConnection('Connected', true);
    socket.emit('join-assignment', { assignmentId }, async (reply) => {
      if (reply.error) return showError(reply.error.message);
      onlineNames.clear();
      reply.data.online.forEach((name) => onlineNames.add(name));
      renderOnline();
      await reloadHistory();
      if (isLive && !isClosed) {
        const res = await fetch(`/api/assignments/${assignmentId}/sessions/active`);
        const json = await res.json();
        showSession(json.data);
      }
    });
  });

  socket.on('disconnect', () => setConnection('Reconnecting…', false));
  socket.on('connect_error', (err) => {
    setConnection(err.message === 'UNAUTHORIZED' ? 'Logged out. Please log in again.' : 'Connection problem…', false);
  });

  socket.on('new-message', (m) => {
    if (Number(m.assignment_id) === assignmentId) addMessage(m);
  });

  socket.on('typing', (t) => {
    typingEl.textContent = t.isTyping ? `${t.anonymous_name} is typing…` : '';
  });

  socket.on('presence', (p) => {
    if (p.online) onlineNames.add(p.anonymous_name);
    else onlineNames.delete(p.anonymous_name);
    renderOnline();
  });

  socket.on('session-started', (s) => showSession(s));
  socket.on('session-ended', () => showSession(null));

  // ---------- Sending ----------
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const body = input.value;
      if (!body.trim()) return;
      socket.emit('send-message', { assignmentId, body }, (reply) => {
        if (reply.error) return showError(reply.error.message);
        input.value = '';
      });
    });

    // Enter sends, Shift+Enter makes a new line
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        form.requestSubmit();
      }
    });

    // Typing indicator: "typing" once when you start, "stopped" after 1.5 s without keys
    let typingTimeout = null;
    input.addEventListener('input', () => {
      if (!typingTimeout) socket.emit('typing', { assignmentId, isTyping: true });
      clearTimeout(typingTimeout);
      typingTimeout = setTimeout(() => {
        socket.emit('typing', { assignmentId, isTyping: false });
        typingTimeout = null;
      }, 1500);
    });
  }

  if (isLive && !isClosed) {
    $('startBtn').addEventListener('click', () => {
      socket.emit('start-session', { assignmentId }, (r) => r.error && showError(r.error.message));
    });
    $('endBtn').addEventListener('click', () => {
      if (!confirm('End the live session?')) return;
      socket.emit('end-session', { assignmentId }, (r) => r.error && showError(r.error.message));
    });
  }
})();
