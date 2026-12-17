/* 화면 미리보기용 샘플 데이터.
 * 실제 릴레이(ai-office-relay)를 부르지 않고 fetch 만 가짜로 응답합니다.
 * 들어 있는 대화는 전부 지어낸 예시입니다. */
(function () {
  try {
    sessionStorage.setItem("ai-office.session", "demo");
    sessionStorage.setItem("ai-office.email", "미리보기 · 샘플 데이터");
  } catch (error) {
    /* 저장 불가 환경은 무시 */
  }

  var now = Date.now();
  function iso(msAgo) {
    return new Date(now - msAgo).toISOString();
  }

  var items = [
    {
      id: "it_demo1",
      message: "이번 주 비서실 할 일 정리해줘",
      source: "web",
      status: "done",
      reply:
        "이번 주는 세 가지입니다. 1) 월요일 보고서 마감, 2) 수요일 계약서 검토, 3) 금요일 정산. 각 항목의 준비물까지 체크리스트로 만들까요?",
      created_at: iso(1000 * 60 * 42),
      replied_at: iso(1000 * 60 * 40),
      acked: true,
      meeting_id: null,
      topic: null,
      turn_index: 0,
      max_turns: 1,
      turns_left: 0,
    },
    {
      id: "it_demo2",
      message: "[자동 회의 1/4] 주제: 주간 보고 자동화",
      source: "agent-room",
      status: "done",
      reply:
        "보고 자동화는 '수집 → 요약 → 발송' 3단계로 나누는 게 좋겠습니다. 먼저 수집 범위를 정하고, 요약은 3문장으로 제한하면 검토 시간이 줄어듭니다.",
      created_at: iso(1000 * 60 * 30),
      replied_at: iso(1000 * 60 * 29),
      acked: true,
      meeting_id: "mt_demo",
      topic: "주간 보고 자동화",
      turn_index: 1,
      max_turns: 4,
      turns_left: 3,
    },
    {
      id: "it_demo3",
      message:
        '[자동 회의 2/4] 주제: 주간 보고 자동화\n\n직전 답변(메타 뮤즈): "보고 자동화는 수집 → 요약 → 발송 3단계로…"',
      source: "pickle",
      status: "done",
      reply:
        "실행 가능성부터 보면, 수집은 이미 메일·캘린더로 자동화돼 있습니다. 요약만 새로 만들면 되니 1주면 충분합니다.",
      created_at: iso(1000 * 60 * 24),
      replied_at: iso(1000 * 60 * 23),
      acked: true,
      meeting_id: "mt_demo",
      topic: "주간 보고 자동화",
      turn_index: 2,
      max_turns: 4,
      turns_left: 2,
    },
    {
      id: "it_demo4",
      message:
        '[자동 회의 3/4] 주제: 주간 보고 자동화\n\n직전 답변(피클 AI): "수집은 이미 메일·캘린더로 자동화돼 있습니다…"',
      source: "agent-room",
      status: "done",
      reply:
        "그러면 남은 건 요약 품질 관리네요. 매주 금요일 17시에 3문장 요약을 만들고, 사람은 1분만 검토하는 규칙으로 가시죠.",
      created_at: iso(1000 * 60 * 18),
      replied_at: iso(1000 * 60 * 17),
      acked: false,
      meeting_id: "mt_demo",
      topic: "주간 보고 자동화",
      turn_index: 3,
      max_turns: 4,
      turns_left: 1,
    },
    {
      id: "it_demo5",
      message:
        '[자동 회의 4/4] 주제: 주간 보고 자동화\n\n직전 답변(메타 뮤즈): "매주 금요일 17시에 3문장 요약…"',
      source: "pickle",
      status: "pending",
      reply: null,
      created_at: iso(1000 * 60 * 4),
      replied_at: null,
      acked: false,
      meeting_id: "mt_demo",
      topic: "주간 보고 자동화",
      turn_index: 4,
      max_turns: 4,
      turns_left: 0,
    },
  ];

  function respond(data) {
    return Promise.resolve({
      ok: true,
      status: 200,
      json: function () {
        return Promise.resolve(data);
      },
    });
  }

  window.fetch = function (url, options) {
    var path = String(url).replace(/^https?:\/\/[^/]+/, "");
    options = options || {};
    if (path.indexOf("/api/agent-chat/feed") === 0) {
      return respond({ ok: true, count: items.length, items: items });
    }
    if (path.indexOf("/api/muse-chat/ack") === 0) {
      var ids = (JSON.parse(options.body || "{}").ids || []).slice();
      items.forEach(function (item) {
        if (ids.indexOf(item.id) >= 0) item.acked = true;
      });
      return respond({ ok: true, updated: ids, missing: [] });
    }
    if (path.indexOf("/api/muse-chat/send") === 0) {
      var body = JSON.parse(options.body || "{}");
      var meeting = Number(body.meeting_turns) > 1;
      var item = {
        id: "it_demo_new" + items.length,
        message: meeting
          ? "[자동 회의 1/" + body.meeting_turns + "] 주제: " + body.message
          : body.message,
        source: meeting ? "agent-room" : body.target === "pickle" ? "pickle" : "web",
        status: "pending",
        reply: null,
        created_at: new Date().toISOString(),
        replied_at: null,
        acked: false,
        meeting_id: meeting ? "mt_demo_new" : null,
        topic: meeting ? body.message : null,
        turn_index: meeting ? 1 : 0,
        max_turns: meeting ? Number(body.meeting_turns) : 1,
        turns_left: meeting ? Number(body.meeting_turns) - 1 : 0,
      };
      items.push(item);
      return respond({ ok: true, item: item, meeting: meeting });
    }
    return respond({ ok: true });
  };
})();
