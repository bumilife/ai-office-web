/* AI 비서실 대시보드 — 피클 AI + 메타 뮤즈 대화방 */
(function () {
  "use strict";

  var CFG = window.AI_OFFICE_CONFIG || {};
  var RELAY = String(CFG.RELAY_URL || "").trim().replace(/\/+$/, "");
  var CLIENT_ID = String(CFG.GOOGLE_CLIENT_ID || "").trim();
  var CONFIGURED =
    Boolean(RELAY && CLIENT_ID) && !/REPLACE/i.test(RELAY) && !/REPLACE/i.test(CLIENT_ID);

  var KEYS = {
    session: "ai-office.session",
    email: "ai-office.email",
    tab: "ai-office.tab",
    target: "ai-office.target",
    mode: "ai-office.mode",
    turns: "ai-office.turns",
  };

  var RESPONDER = {
    web: { key: "muse", name: "메타 뮤즈", avatar: "🎼" },
    "agent-room": { key: "muse", name: "메타 뮤즈", avatar: "🎼" },
    pickle: { key: "pickle", name: "피클 AI", avatar: "🥒" },
  };

  var HEADER_RE = /^\[자동 회의\s*(\d+)\s*\/\s*(\d+)\]\s*주제\s*[:：]\s*/;

  var state = {
    items: [],
    hidden: new Set(),
    tab: "direct",
    target: "muse",
    mode: "question",
    turns: 4,
    timer: null,
    acking: false,
    busy: false,
  };

  var el = {};

  /* ---------------- 저장소 (sessionStorage만 사용) ---------------- */
  function store(key, value) {
    try {
      if (value === undefined) return window.sessionStorage.getItem(key);
      if (value === null) window.sessionStorage.removeItem(key);
      else window.sessionStorage.setItem(key, value);
    } catch (error) {
      /* 사생활 보호 모드 등 저장 불가 → 무시 */
    }
    return null;
  }

  function getSession() {
    return store(KEYS.session) || "";
  }

  function setSession(token, email) {
    store(KEYS.session, token);
    store(KEYS.email, email || "");
  }

  /* ---------------- 공통 ---------------- */
  function hhmm(value) {
    var date = value instanceof Date ? value : new Date(value);
    if (isNaN(date.getTime())) return "";
    return date.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
  }

  function node(tag, className, text) {
    var item = document.createElement(tag);
    if (className) item.className = className;
    if (text !== undefined && text !== null) item.textContent = text;
    return item;
  }

  function setNote(text, isError) {
    var note = state.tab === "direct" ? el.directSync : el.roomSync;
    if (!note) return;
    note.textContent = text;
    note.classList.toggle("error", Boolean(isError));
  }

  function syncNoteText() {
    var interval = state.tab === "direct" ? 25 : 28;
    return interval + "초마다 자동 " + (state.tab === "direct" ? "확인" : "동기화");
  }

  /* ---------------- 로그인 ---------------- */
  function showLogin(message) {
    stopPolling();
    el.loginView.hidden = false;
    el.appView.hidden = true;
    el.logout.hidden = true;
    el.who.hidden = true;
    setLoginError(message || "");
  }

  function setLoginError(message) {
    if (!message) {
      el.loginError.hidden = true;
      el.loginError.textContent = "";
      return;
    }
    el.loginError.hidden = false;
    el.loginError.textContent = message;
  }

  function showApp() {
    el.loginView.hidden = true;
    el.appView.hidden = false;
    el.logout.hidden = false;
    var email = store(KEYS.email) || "";
    el.who.hidden = !email;
    el.who.textContent = email;
    applyTab(state.tab, true);
    syncFeed();
    schedule();
  }

  function logout(message) {
    store(KEYS.session, null);
    store(KEYS.email, null);
    state.items = [];
    state.hidden.clear();
    render();
    showLogin(message || "");
    mountGoogleButton();
  }

  function loadGis() {
    return new Promise(function (resolve, reject) {
      if (window.google && window.google.accounts && window.google.accounts.id) {
        resolve();
        return;
      }
      var script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = function () {
        resolve();
      };
      script.onerror = function () {
        reject(new Error("구글 로그인 스크립트를 불러오지 못했습니다."));
      };
      document.head.appendChild(script);
    });
  }

  function mountGoogleButton() {
    if (!CONFIGURED) return Promise.resolve();
    return loadGis()
      .then(function () {
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: handleCredential,
          ux_mode: "popup",
          auto_select: false,
        });
        el.gsiButton.innerHTML = "";
        window.google.accounts.id.renderButton(el.gsiButton, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "signin_with",
          shape: "pill",
          locale: "ko",
        });
      })
      .catch(function (error) {
        setLoginError(error.message);
      });
  }

  function handleCredential(response) {
    setLoginError("");
    fetch(RELAY + "/api/auth/google", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential: response.credential }),
    })
      .then(function (res) {
        return res
          .json()
          .catch(function () {
            return {};
          })
          .then(function (data) {
            if (!res.ok) {
              throw new Error(data.detail || "로그인에 실패했습니다. (" + res.status + ")");
            }
            return data;
          });
      })
      .then(function (data) {
        setSession(data.token, data.email);
        showApp();
      })
      .catch(function (error) {
        setLoginError(error.message);
      });
  }

  /* ---------------- API ---------------- */
  function api(path, options) {
    options = options || {};
    var headers = Object.assign({}, options.headers || {});
    var token = getSession();
    if (token) headers.Authorization = "Bearer " + token;
    if (options.body) headers["Content-Type"] = "application/json";
    return fetch(RELAY + path, {
      method: options.method || "GET",
      headers: headers,
      body: options.body,
    }).then(function (res) {
      return res
        .json()
        .catch(function () {
          return {};
        })
        .then(function (data) {
          if (res.status === 401) {
            logout("세션이 만료되었습니다. 다시 로그인해 주세요.");
            var unauthorized = new Error("unauthorized");
            unauthorized.status = 401;
            throw unauthorized;
          }
          if (!res.ok) {
            var error = new Error(data.detail || "요청에 실패했습니다. (" + res.status + ")");
            error.status = res.status;
            throw error;
          }
          return data;
        });
    });
  }

  /* ---------------- 동기화 ---------------- */
  function syncFeed() {
    if (!getSession() || !CONFIGURED) return Promise.resolve();
    return api("/api/agent-chat/feed?limit=60")
      .then(function (data) {
        state.items = Array.isArray(data.items) ? data.items : [];
        render();
        ackVisible();
        setNote(syncNoteText() + " · 마지막 " + hhmm(new Date()));
      })
      .catch(function (error) {
        if (error.status === 401) return;
        setNote("동기화 실패: " + error.message, true);
      });
  }

  function schedule() {
    clearTimeout(state.timer);
    var interval = state.tab === "direct" ? 25000 : 28000;
    state.timer = setTimeout(function () {
      if (!document.hidden) syncFeed();
      schedule();
    }, interval);
  }

  function stopPolling() {
    clearTimeout(state.timer);
    state.timer = null;
  }

  function ackVisible() {
    if (state.acking) return;
    var ids = visibleItems()
      .filter(function (item) {
        return item.status === "done" && !item.acked;
      })
      .map(function (item) {
        return item.id;
      });
    if (!ids.length) return;
    state.acking = true;
    api("/api/muse-chat/ack", { method: "POST", body: JSON.stringify({ ids: ids }) })
      .then(function (data) {
        var updated = new Set((data && data.updated) || []);
        state.items.forEach(function (item) {
          if (updated.has(item.id)) item.acked = true;
        });
      })
      .catch(function () {
        /* 다음 동기화에서 다시 시도 */
      })
      .then(function () {
        state.acking = false;
      });
  }

  /* ---------------- 보이는 항목 ---------------- */
  function visibleItems() {
    if (state.tab === "direct") {
      return state.items.filter(function (item) {
        if (item.meeting_id) return false;
        if (state.target === "pickle") return item.source === "pickle";
        return item.source === "web" || item.source === "agent-room";
      });
    }
    return state.items.filter(function (item) {
      return !state.hidden.has(item.id);
    });
  }

  /* ---------------- 렌더링 ---------------- */
  function render() {
    var list = visibleItems();
    var log = state.tab === "direct" ? el.directLog : el.roomLog;
    if (!log) return;
    var wasAtBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 90;
    log.innerHTML = "";

    if (!list.length) {
      var empty = node("p", "empty-state");
      if (state.tab === "direct") {
        empty.textContent =
          "위에서 대상을 고르고 한 번만 물어보세요.\n답변이 오면 여기 표시되고 바로 확인 처리됩니다.";
      } else {
        empty.textContent =
          "아직 대화가 없습니다.\n💬 1회 질문 또는 🤝 자동 회의로 첫 메시지를 보내보세요.";
      }
      log.appendChild(empty);
    } else {
      list.forEach(function (item) {
        renderItem(log, item);
      });
    }

    if (state.tab === "room") {
      el.toggleCleanup.hidden = false;
      el.toggleCleanup.textContent = state.hidden.size ? "되돌리기" : "정리";
      el.toggleCleanup.disabled = !state.items.length && !state.hidden.size;
    }

    if (wasAtBottom || !list.length) {
      log.scrollTop = log.scrollHeight;
    }
  }

  function renderItem(log, item) {
    var isMeeting = Boolean(item.meeting_id);
    var turnIndex = Number(item.turn_index) || 0;
    var maxTurns = Number(item.max_turns) || 1;
    var responder = RESPONDER[item.source] || RESPONDER.web;

    if (isMeeting && turnIndex <= 1) {
      log.appendChild(
        node("div", "meeting-start", "🤝 자동 회의 " + maxTurns + "턴 · 주제")
      );
      var topic = (item.topic || stripHeader(item.message) || item.message || "").trim();
      log.appendChild(bubbleRow("me", "나", "나", topic, item.created_at));
    } else if (isMeeting && turnIndex >= 2) {
      log.appendChild(
        node(
          "div",
          "relay-badge",
          "🤝 회의 " + turnIndex + "/" + maxTurns + " · " + responder.name + "에게 전달 중"
        )
      );
    } else {
      log.appendChild(bubbleRow("me", "나", "나", item.message, item.created_at));
    }

    if (item.status === "done" && item.reply) {
      log.appendChild(
        bubbleRow(responder.key, responder.avatar, responder.name, item.reply, item.replied_at)
      );
    } else if (item.status === "pending") {
      log.appendChild(thinkingRow(responder));
    }
  }

  function stripHeader(text) {
    return String(text || "").replace(HEADER_RE, "");
  }

  function bubbleRow(kind, avatarText, name, text, at) {
    var mine = kind === "me";
    var row = node("div", "row" + (mine ? " me" : ""));
    var avatar = node("div", "avatar " + (mine ? "avatar-me" : "avatar-" + kind), avatarText);
    var stack = node("div", "stack");
    stack.appendChild(node("span", "name", name));
    stack.appendChild(node("div", "bubble " + (mine ? "me" : kind), text));
    if (at) stack.appendChild(node("span", "caption", hhmm(at)));
    row.appendChild(avatar);
    row.appendChild(stack);
    return row;
  }

  function thinkingRow(responder) {
    var row = node("div", "row");
    row.appendChild(node("div", "avatar avatar-" + responder.key, responder.avatar));
    var stack = node("div", "stack");
    stack.appendChild(node("span", "name", responder.name));
    var bubble = node("div", "bubble " + responder.key + " pending thinking");
    bubble.appendChild(node("span", "", "•"));
    bubble.appendChild(node("span", "", "•"));
    bubble.appendChild(node("span", "", "•"));
    stack.appendChild(bubble);
    stack.appendChild(node("span", "caption", "답변 대기 중"));
    row.appendChild(stack);
    return row;
  }

  /* ---------------- 탭/모드 ---------------- */
  function applyTab(tab, silent) {
    state.tab = tab === "room" ? "room" : "direct";
    store(KEYS.tab, state.tab);
    Array.prototype.forEach.call(document.querySelectorAll(".tab"), function (button) {
      var active = button.dataset.tab === state.tab;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", active ? "true" : "false");
    });
    el.tabDirect.hidden = state.tab !== "direct";
    el.tabRoom.hidden = state.tab !== "room";
    setNote(syncNoteText());
    render();
    if (!silent) {
      syncFeed();
      schedule();
    }
  }

  function applyTarget(target) {
    state.target = target === "pickle" ? "pickle" : "muse";
    store(KEYS.target, state.target);
    Array.prototype.forEach.call(document.querySelectorAll(".target"), function (button) {
      button.classList.toggle("is-active", button.dataset.target === state.target);
    });
    render();
    syncFeed();
  }

  function applyMode(mode) {
    state.mode = mode === "meeting" ? "meeting" : "question";
    store(KEYS.mode, state.mode);
    Array.prototype.forEach.call(document.querySelectorAll(".mode"), function (button) {
      button.classList.toggle("is-active", button.dataset.mode === state.mode);
    });
    el.turnPills.hidden = state.mode !== "meeting";
    el.roomInput.placeholder =
      state.mode === "meeting"
        ? "회의 주제를 적어주세요 (" + state.turns + "턴)"
        : "대화방에 보낼 메시지";
  }

  function applyTurns(turns) {
    state.turns = [4, 6, 8].indexOf(Number(turns)) >= 0 ? Number(turns) : 4;
    store(KEYS.turns, String(state.turns));
    Array.prototype.forEach.call(document.querySelectorAll(".pill"), function (button) {
      button.classList.toggle("is-active", Number(button.dataset.turns) === state.turns);
    });
    if (state.mode === "meeting") {
      el.roomInput.placeholder = "회의 주제를 적어주세요 (" + state.turns + "턴)";
    }
  }

  /* ---------------- 보내기 ---------------- */
  function send(payload, input) {
    if (state.busy) return;
    var text = (input.value || "").trim();
    if (!text) {
      input.focus();
      return;
    }
    state.busy = true;
    var buttons = [el.directSend, el.roomSend];
    buttons.forEach(function (button) {
      button.disabled = true;
    });
    api("/api/muse-chat/send", { method: "POST", body: JSON.stringify(payload(text)) })
      .then(function () {
        input.value = "";
        autosize(input);
        return syncFeed();
      })
      .catch(function (error) {
        if (error.status !== 401) setNote("보내지 못했습니다: " + error.message, true);
      })
      .then(function () {
        state.busy = false;
        buttons.forEach(function (button) {
          button.disabled = false;
        });
      });
  }

  function autosize(input) {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 132) + "px";
  }

  /* ---------------- 초기화 ---------------- */
  function boot() {
    el = {
      setupBanner: document.getElementById("setup-banner"),
      setupDetail: document.getElementById("setup-detail"),
      loginView: document.getElementById("login-view"),
      loginError: document.getElementById("login-error"),
      loginNote: document.getElementById("login-note"),
      gsiButton: document.getElementById("gsi-button"),
      appView: document.getElementById("app-view"),
      logout: document.getElementById("logout"),
      who: document.getElementById("who"),
      tabDirect: document.getElementById("tab-direct"),
      tabRoom: document.getElementById("tab-room"),
      directLog: document.getElementById("direct-log"),
      roomLog: document.getElementById("room-log"),
      directSync: document.getElementById("direct-sync"),
      roomSync: document.getElementById("room-sync"),
      directForm: document.getElementById("direct-form"),
      directInput: document.getElementById("direct-input"),
      directSend: document.getElementById("direct-send"),
      roomForm: document.getElementById("room-form"),
      roomInput: document.getElementById("room-input"),
      roomSend: document.getElementById("room-send"),
      turnPills: document.getElementById("turn-pills"),
      toggleCleanup: document.getElementById("toggle-cleanup"),
    };

    state.tab = store(KEYS.tab) === "room" ? "room" : "direct";
    state.target = store(KEYS.target) === "pickle" ? "pickle" : "muse";
    state.mode = store(KEYS.mode) === "meeting" ? "meeting" : "question";
    state.turns = Number(store(KEYS.turns)) || 4;

    if (!CONFIGURED) {
      el.setupBanner.hidden = false;
      el.setupDetail.textContent =
        "config.js 의 GOOGLE_CLIENT_ID 와 RELAY_URL 을 실제 값으로 바꾼 뒤 다시 열어주세요.";
      el.loginNote.textContent = "지금은 로그인할 수 없습니다(설정 대기).";
    }

    document.querySelectorAll(".tab").forEach(function (button) {
      button.addEventListener("click", function () {
        applyTab(button.dataset.tab);
      });
    });

    document.querySelectorAll(".target").forEach(function (button) {
      button.addEventListener("click", function () {
        applyTarget(button.dataset.target);
      });
    });

    document.querySelectorAll(".mode").forEach(function (button) {
      button.addEventListener("click", function () {
        applyMode(button.dataset.mode);
      });
    });

    document.querySelectorAll(".pill").forEach(function (button) {
      button.addEventListener("click", function () {
        applyTurns(button.dataset.turns);
      });
    });

    el.logout.addEventListener("click", function () {
      logout("");
    });

    el.toggleCleanup.addEventListener("click", function () {
      if (state.hidden.size) {
        state.hidden.clear();
      } else {
        state.items.forEach(function (item) {
          state.hidden.add(item.id);
        });
      }
      render();
    });

    el.directForm.addEventListener("submit", function (event) {
      event.preventDefault();
      send(function (text) {
        return { message: text, target: state.target, meeting_turns: 1 };
      }, el.directInput);
    });

    el.roomForm.addEventListener("submit", function (event) {
      event.preventDefault();
      send(function (text) {
        return {
          message: text,
          target: "muse",
          meeting_turns: state.mode === "meeting" ? state.turns : 1,
        };
      }, el.roomInput);
    });

    [el.directInput, el.roomInput].forEach(function (input) {
      input.addEventListener("input", function () {
        autosize(input);
      });
      input.addEventListener("keydown", function (event) {
        if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
          event.preventDefault();
          var form = input.closest("form");
          if (form) form.requestSubmit();
        }
      });
    });

    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && getSession()) syncFeed();
    });

    applyMode(state.mode);
    applyTurns(state.turns);
    applyTarget(state.target);

    if (getSession()) {
      showApp();
    } else {
      showLogin("");
      mountGoogleButton();
    }
  }

  boot();
})();
