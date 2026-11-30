// The chat panel in the header (Bootstrap offcanvas, views/partials/chatDrawer.ejs).
// - One Socket.IO connection per page, shared with the full chat page (window.AnonTutor.socket).
// - The server puts every connection in a personal room ("user:<id>") and sends "chat-notify"
//   for each new message, so the unread badge updates live on ANY page.
// - Clicking a conversation opens it inside the panel: same rules as the full page
//   (join the room, load history over HTTP, send through the socket, mark as read).
(() => {
  const panelEl = document.getElementById('chatPanel');
  if (!panelEl) return;

  const $ = (id) => document.getElementById(id);
  const myName = panelEl.dataset.myName;
  const socket = io();
  const offcanvas = bootstrap.Offcanvas.getOrCreateInstance(panelEl);

  let conversations = [];
  let openId = null;        // assignment shown inside the panel (string), or null for the list
  let unreadTotal = Number(($('unreadBadge') || {}).textContent) || 0;
  let typingTimer = null;

  // Shared with public/js/chat.js
  window.AnonTutor = { socket, setUnread, activeChatId: null, fillBubble, setupAttach, sendFile, setSending };

  // ---------- Small helpers (same rules as the EJS helpers in src/utils/viewHelpers.js) ----------
  function initials(name = '') {
    const parts = name.replace(/([a-z])([A-Z])/g, '$1 $2').split(/[\s_]+/).filter(Boolean);
    return ((parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2)) || '?').toUpperCase();
  }
  function avatarHue(name = '') {
    let hash = 0;
    for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
    return hash;
  }
  function timeAgo(value) {
    if (!value) return '';
    const s = Math.round((Date.now() - new Date(value).getTime()) / 1000);
    if (s < 60) return 'now';
    if (s < 3600) return `${Math.floor(s / 60)}m`;
    if (s < 86400) return `${Math.floor(s / 3600)}h`;
    return `${Math.floor(s / 86400)}d`;
  }
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text; // textContent: user text is never run as HTML
    return node;
  }
  function avatar(name, size = 'md') {
    const a = el('span', `avatar avatar-${size}`, initials(name));
    a.style.setProperty('--avatar-hue', avatarHue(name));
    return a;
  }

  // ---------- Files in the chat (shared with chat.js) ----------
  // HTTP carries the file (multer on the server, same checks as request files);
  // the server then announces the new message through Socket.IO, like any message.
  const FILE_TYPES = ['application/pdf', 'image/png', 'image/jpeg'];
  const MAX_FILE_MB = 10;

  function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  // The photo preview or PDF card inside a bubble (same markup as views/partials/messageFile.ejs)
  function fileBlock(m) {
    if (!m.has_file) return null;
    const url = `/api/assignments/${m.assignment_id}/messages/${m.message_id}/file`;
    if (m.file_type.startsWith('image/')) {
      const link = el('a', 'msg-file-img');
      Object.assign(link, { href: url, target: '_blank', rel: 'noopener', title: `Open ${m.file_name}` });
      const img = el('img');
      Object.assign(img, { src: url, alt: m.file_name, loading: 'lazy' });
      img.addEventListener('load', () => { const box = link.closest('.chat-scroll'); if (box) box.scrollTop = box.scrollHeight; });
      link.append(img);
      return link;
    }
    const card = el('span', 'msg-file');
    const open = el('a', 'msg-file-open');
    Object.assign(open, { href: url, target: '_blank', rel: 'noopener' });
    const text = el('span', 'min-w-0');
    text.append(el('span', 'msg-file-name', m.file_name), el('span', 'msg-file-size', `${formatSize(m.file_size)} · PDF`));
    open.append(el('i', 'bi bi-file-earmark-pdf'), text);
    const dl = el('a', 'msg-file-dl');
    Object.assign(dl, { href: `${url}?download=1`, title: 'Download' });
    dl.setAttribute('aria-label', `Download ${m.file_name}`);
    dl.append(el('i', 'bi bi-download'));
    card.append(open, dl);
    return card;
  }

  // Fills a message bubble: file (if any), text (if any), time
  function fillBubble(bubble, m) {
    const file = fileBlock(m);
    if (file) bubble.append(file);
    if (m.body) bubble.append(el('span', 'msg-text', m.body));
    bubble.append(el('span', 'meta', new Date(m.sent_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })));
  }

  // Wires the 📎 button of a compose form: checks the file in the browser and shows it in a chip.
  // Returns { file(), clear() }. The server checks everything again.
  function setupAttach(form, showError) {
    const input = form.querySelector('.attach-input');
    const chip = form.querySelector('.attach-chip');
    const text = form.querySelector('textarea');
    const placeholder = text.placeholder;
    let selected = null;
    let previewUrl = null;

    function clear() {
      selected = null;
      input.value = '';
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = null;
      chip.hidden = true;
      chip.replaceChildren();
      text.placeholder = placeholder;
    }

    input.addEventListener('change', () => {
      const file = input.files[0];
      if (!file) return;
      if (!FILE_TYPES.includes(file.type)) { clear(); return showError('Only PDF, PNG and JPEG files can be sent.'); }
      if (file.size > MAX_FILE_MB * 1024 * 1024) { clear(); return showError(`"${file.name}" is larger than ${MAX_FILE_MB} MB.`); }
      clear();
      selected = file;
      if (file.type.startsWith('image/')) {
        previewUrl = URL.createObjectURL(file); // a local preview, nothing is uploaded yet
        const img = el('img');
        img.src = previewUrl;
        img.alt = '';
        chip.append(img);
      } else {
        chip.append(el('i', 'bi bi-file-earmark-pdf'));
      }
      const remove = el('button', 'btn-close');
      remove.type = 'button';
      remove.setAttribute('aria-label', 'Remove the file');
      remove.addEventListener('click', clear);
      chip.append(el('span', 'name', file.name), el('span', 'size', formatSize(file.size)), remove);
      chip.hidden = false;
      text.placeholder = 'Add a caption (optional)…';
      text.focus();
    });

    return { file: () => selected, clear };
  }

  /**
   * Uploads a file message (multipart/form-data) to POST /api/assignments/:id/messages/files.
   * @returns {Promise<object>} the saved message
   * @throws {Error} with the server's message (wrong type, too big, chat closed…)
   */
  async function sendFile(assignmentId, file, caption) {
    const data = new FormData();
    data.append('file', file);
    if (caption.trim()) data.append('caption', caption);
    let res;
    try {
      res = await fetch(`/api/assignments/${assignmentId}/messages/files`, { method: 'POST', body: data });
    } catch {
      throw new Error('Upload failed: check your connection and try again.');
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error ? json.error.message : `Upload failed (HTTP ${res.status}).`);
    return json.data;
  }

  // Shows a spinner on the send button while a file uploads
  function setSending(form, sending) {
    const button = form.querySelector('button[type="submit"]');
    button.disabled = sending;
    button.innerHTML = sending ? '<span class="spinner-border spinner-border-sm"></span>' : '<i class="bi bi-send-fill"></i>'; // fixed markup
  }

  // ---------- Unread badge ----------
  function setUnread(n, bump = false) {
    unreadTotal = Math.max(0, n);
    const badge = $('unreadBadge');
    if (!badge) return;
    badge.textContent = unreadTotal > 99 ? '99+' : unreadTotal;
    badge.hidden = unreadTotal === 0;
    if (bump) {
      badge.classList.remove('bump');
      void badge.offsetWidth; // restart the animation
      badge.classList.add('bump');
    }
  }

  async function markRead(assignmentId) {
    try {
      const res = await fetch(`/api/assignments/${assignmentId}/messages/read`, { method: 'PATCH' });
      const json = await res.json();
      if (res.ok) setUnread(json.data.unread);
      const c = conversations.find((x) => String(x.assignment_id) === String(assignmentId));
      if (c) c.unread = 0;
    } catch {
      /* not critical: the badge corrects itself on the next page load */
    }
  }

  // ---------- List view ----------
  async function loadConversations() {
    try {
      const res = await fetch('/api/assignments/conversations');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ? json.error.message : `HTTP ${res.status}`);
      conversations = json.data.conversations;
      setUnread(json.data.unread);
      if (!openId) renderList();
    } catch (err) {
      $('panelList').replaceChildren(errorState(`Could not load your conversations (${err.message}).`));
    }
  }

  function errorState(text) {
    const box = el('div', 'empty-state');
    box.append(el('i', 'bi bi-wifi-off'), el('h3', '', 'Something went wrong'), el('p', 'small', text));
    return box;
  }

  function renderList() {
    const list = $('panelList');
    if (conversations.length === 0) {
      const box = el('div', 'empty-state');
      box.append(
        el('i', 'bi bi-chat-heart'),
        el('h3', '', 'No conversations yet'),
        el('p', 'small', 'A chat starts when a tutor accepts a request. You will find it here.')
      );
      list.replaceChildren(box);
      return;
    }
    list.replaceChildren(...conversations.map((c) => {
      const item = el('button', `convo-item${c.unread > 0 ? ' unread' : ''}`);
      item.type = 'button';
      const text = el('div', 'flex-grow-1 min-w-0');
      const top = el('div', 'd-flex justify-content-between gap-2');
      top.append(el('span', 'fw-semibold text-truncate', c.other_name), el('span', 'small text-muted flex-none', timeAgo(c.last_sent_at)));
      const subject = el('div', 'small text-muted', `${c.subject_name}${c.status === 'completed' ? ' · completed' : ''}${c.help_mode === 'live' ? ' · live' : ''}`);
      const bottom = el('div', 'd-flex justify-content-between align-items-center gap-2');
      const preview = c.last_body ? `${c.last_is_mine ? 'You: ' : ''}${c.last_body}` : 'No messages yet. Say hello!';
      bottom.append(el('span', 'preview', preview));
      if (c.unread > 0) bottom.append(el('span', 'badge-unread', String(c.unread)));
      text.append(top, subject, bottom);
      item.append(avatar(c.other_name), text);
      item.addEventListener('click', () => openConversation(c));
      return item;
    }));
  }

  // ---------- Conversation view ----------
  function addMessage(m) {
    const box = $('panelMessages');
    const mine = m.sender_name === myName;
    const row = el('div', `msg-row${mine ? ' mine' : ''}`);
    const bubble = el('div', 'msg');
    fillBubble(bubble, m);
    if (!mine) row.append(avatar(m.sender_name, 'sm'));
    row.append(bubble);
    if (!mine) {
      const flag = el('button', 'msg-report');
      flag.type = 'button';
      flag.title = 'Report message';
      flag.setAttribute('aria-label', 'Report message');
      Object.assign(flag.dataset, { reportType: 'message', reportId: m.message_id, reportLabel: 'this message' });
      flag.append(el('i', 'bi bi-flag'));
      row.append(flag);
    }
    box.append(row);
    box.scrollTop = box.scrollHeight;
  }

  function showPanelError(text) {
    $('panelError').textContent = text;
    setTimeout(() => { if ($('panelError').textContent === text) $('panelError').textContent = ''; }, 5000);
  }

  function joinAndLoad(c) {
    const id = String(c.assignment_id);
    socket.emit('join-assignment', { assignmentId: Number(id) }, async (reply) => {
      if (openId !== id) return; // the user went back meanwhile
      if (reply.error) return showPanelError(reply.error.message);
      try {
        const res = await fetch(`/api/assignments/${id}/messages`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ? json.error.message : `HTTP ${res.status}`);
        $('panelMessages').replaceChildren();
        if (json.data.length === 0) $('panelMessages').append(el('p', 'text-center text-muted small mt-4', 'No messages yet. Say hello!'));
        json.data.forEach(addMessage);
        markRead(id);
      } catch (err) {
        showPanelError(`Could not load messages (${err.message}).`);
      }
    });
  }

  function openConversation(c) {
    openId = String(c.assignment_id);
    $('panelList').hidden = true;
    $('panelConvo').hidden = false;
    $('panelBack').hidden = false;
    $('panelFullPage').hidden = false;
    $('panelFullPage').href = `/assignments/${openId}/chat`;
    $('panelReport').hidden = false;
    Object.assign($('panelReport').dataset, { reportType: 'user', reportAssignment: openId, reportLabel: c.other_name });
    $('chatPanelTitle').textContent = c.other_name;
    $('panelSubtitle').textContent = c.status === 'completed' ? `${c.subject_name} · read-only` : c.subject_name;
    showPanelLock(c);
    $('panelTyping').textContent = '';
    $('panelError').textContent = '';
    $('panelMessages').replaceChildren(el('div', 'text-center mt-4', ''));
    $('panelMessages').firstChild.append(el('div', 'spinner-border spinner-border-sm text-primary'));
    joinAndLoad(c);
    if (c.status === 'accepted') setTimeout(() => $('panelInput').focus(), 150);
  }

  // Demo payments: an accepted job's chat is locked until the student pays
  function showPanelLock(c) {
    const locked = c.status === 'accepted' && !c.is_paid;
    $('panelForm').hidden = c.status !== 'accepted' || locked;
    $('panelLocked').hidden = !locked;
    if (!locked) return;
    const student = c.my_role === 'student';
    $('panelLockedText').textContent = student
      ? 'Pay for this request to start chatting.'
      : "Waiting for the student's payment. The chat opens as soon as they pay.";
    $('panelPay').hidden = !student;
    $('panelPay').href = `/requests/${c.request_id}/pay`;
  }

  function backToList() {
    panelAttach.clear();
    if (openId) socket.emit('leave-assignment', { assignmentId: Number(openId) });
    openId = null;
    $('panelConvo').hidden = true;
    $('panelList').hidden = false;
    $('panelBack').hidden = true;
    $('panelFullPage').hidden = true;
    $('panelReport').hidden = true;
    $('chatPanelTitle').textContent = 'Messages';
    $('panelSubtitle').textContent = 'Your conversations';
    renderList();
    loadConversations();
  }

  // ---------- Live events ----------
  // A new message in ANY of my conversations (personal room)
  socket.on('chat-notify', (m) => {
    const id = String(m.assignment_id);
    const mine = m.sender_name === myName;
    const c = conversations.find((x) => String(x.assignment_id) === id);
    const visibleHere = (openId === id && panelEl.classList.contains('show')) || window.AnonTutor.activeChatId === id;

    if (openId === id) {
      addMessage(m);
      if (!mine) markRead(id);
    }
    if (!mine && !visibleHere) setUnread(unreadTotal + 1, true);

    if (c) {
      Object.assign(c, { last_body: m.body || `📎 ${m.file_name}`, last_sent_at: m.sent_at, last_is_mine: mine });
      if (!mine && !visibleHere) c.unread += 1;
      conversations = [c, ...conversations.filter((x) => x !== c)]; // move to the top
      if (!openId) renderList();
    } else if (panelEl.classList.contains('show')) {
      loadConversations(); // a brand-new conversation
    }
  });

  // The student paid (on any page): unlock that conversation if it is open here
  socket.on('payment-confirmed', (p) => {
    const c = conversations.find((x) => String(x.assignment_id) === String(p.assignment_id));
    if (!c) return;
    c.is_paid = true;
    if (openId === String(p.assignment_id)) showPanelLock(c);
  });

  socket.on('typing', (t) => {
    if (String(t.assignmentId) === openId) $('panelTyping').textContent = t.isTyping ? `${t.anonymous_name} is typing…` : '';
  });

  socket.on('connect', () => {
    if (openId) {
      const c = conversations.find((x) => String(x.assignment_id) === openId);
      if (c) joinAndLoad(c); // rejoin after a reconnect and reload the history
    }
  });

  // ---------- Sending ----------
  const panelAttach = setupAttach($('panelForm'), showPanelError);

  $('panelForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = $('panelInput');
    const body = input.value;
    const file = panelAttach.file();
    if (file) { // a photo/PDF (with an optional caption): HTTP upload, the server broadcasts it
      setSending($('panelForm'), true);
      try {
        await sendFile(Number(openId), file, body);
        panelAttach.clear();
        input.value = '';
        input.style.height = '';
      } catch (err) {
        showPanelError(err.message);
      } finally {
        setSending($('panelForm'), false);
      }
      return;
    }
    if (!body.trim()) return showPanelError('Write a message first.');
    if (!socket.connected) return showPanelError('You are offline. Wait a moment and try again.');
    socket.emit('send-message', { assignmentId: Number(openId), body }, (reply) => {
      if (reply.error) return showPanelError(reply.error.message);
      input.value = '';
      input.style.height = '';
    });
  });

  $('panelInput').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      $('panelForm').requestSubmit();
    }
  });

  $('panelInput').addEventListener('input', (event) => {
    const input = event.target;
    input.style.height = '';
    input.style.height = `${Math.min(input.scrollHeight, 140)}px`; // grow with the text
    if (!openId) return;
    if (!typingTimer) socket.emit('typing', { assignmentId: Number(openId), isTyping: true });
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => {
      socket.emit('typing', { assignmentId: Number(openId), isTyping: false });
      typingTimer = null;
    }, 1500);
  });

  // ---------- Panel open / close ----------
  $('panelBack').addEventListener('click', backToList);
  panelEl.addEventListener('show.bs.offcanvas', () => { if (!openId) loadConversations(); });
  panelEl.addEventListener('hidden.bs.offcanvas', () => { if (openId) backToList(); });

  // Keyboard shortcut: Ctrl+M (or Cmd+M) toggles the panel
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'm') {
      event.preventDefault();
      offcanvas.toggle();
    }
  });
})();
