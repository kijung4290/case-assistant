"use strict";
(() => {
  // office/phone.js
  var root = document.documentElement;
  var changed = () => {
  };
  var source;
  var timer;
  var lost = "PC의 비서실에 연결하지 못했어요. PC와 Tailscale이 켜져 있는지 확인해 주세요.";
  var online = (ok) => document.body.classList.toggle("offline", !ok);
  async function request(action, params = {}) {
    let response;
    try {
      response = await fetch("/api/call", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json", "x-office": "1" }, body: JSON.stringify({ method: "talk", args: { action, params } }), signal: AbortSignal.timeout(2e5) });
    } catch {
      online(false);
      return { error: lost };
    }
    if (response.status === 401) {
      location.href = "/";
      return new Promise(() => {
      });
    }
    const body = await response.json().catch(() => ({ ok: false, error: lost }));
    document.body.classList.remove("opening");
    online(true);
    return body.ok ? body.result : { error: body.error || lost };
  }
  function connect() {
    clearTimeout(timer);
    source?.close();
    const stream = source = new EventSource("/api/events");
    stream.onopen = () => {
      online(true);
      changed();
    };
    stream.onmessage = (event) => {
      try {
        if (JSON.parse(event.data).channel === "talk:changed") changed();
      } catch {
      }
    };
    stream.onerror = async () => {
      stream.close();
      if (stream !== source) return;
      online(false);
      const state = await fetch("/api/history", { credentials: "same-origin" }).then((r) => r.status, () => 0);
      if (state === 401) {
        location.href = "/";
        return;
      }
      timer = setTimeout(connect, 2500);
    };
  }
  window.talk = { phone: true, request, onUpdate() {
  }, onPhone() {
  }, onTheme() {
  }, onChange(callback) {
    changed = callback;
  } };
  function fit() {
    if (!window.visualViewport || visualViewport.scale > 1.01) return;
    root.style.setProperty("--screen", Math.round(visualViewport.height) + "px");
    scrollTo(0, 0);
  }
  visualViewport?.addEventListener("resize", fit);
  visualViewport?.addEventListener("scroll", fit);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") connect();
  });
  document.body.classList.add("phone", "opening");
  fit();
  connect();
})();
