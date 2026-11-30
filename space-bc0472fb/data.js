// 사이시옷 공간 안내 데이터 — 고칠 것은 이 파일만 (길이 단위 cm, 좌표는 위쪽 y가 작은 화면 기준)
// 실측은 사용자 줄자 구두 값(약식)이라 그림은 '대략'이다.
window.SPACE = {
  title: "사이시옷 공간, 이렇게 앉을 수 있어요",
  lead: "모임의 모양과 인원을 고르면, 테이블과 의자를 어떻게 놓으면 좋은지 보여 드려요.",
  inquiry: "11~12명은 테이블을 둘로 나눠 앉으면 가능해요. 별도로 문의해 주세요.",
  recommend: "10명까지 편하게 앉을 수 있어요.",

  // 방 모양: 네 모서리(D 폴딩도어 끝 / A 폴딩도어·화장실벽 모서리 / B 화장실벽·냉장고벽 모서리 / C 냉장고벽 끝). C~D 는 바깥으로 약 42cm 볼록한 유리벽
  room: { D: [-420, 0], A: [0, 0], B: [102, 356], C: [-303, 553], bulge: 42 },

  // 벽에 붙은 것: wall = AB | BC | CD | DA, from = 벽 시작점에서 거리, len = 벽을 따라 길이, depth = 벽에서 방 안쪽으로 깊이(바깥은 음수)
  wallItems: [
    { id: "stair", wall: "CD", from: 130, len: 270, depth: 230, kind: "void", label: "계단", sub: "아래층 입구로 내려가요" },
    { id: "bath", wall: "AB", from: 25, len: 200, depth: -110, kind: "outside", label: "화장실" },
    { id: "fridge", wall: "BC", from: 0, len: 90, depth: 50, kind: "fixed", label: "냉장고·선반" },
    { id: "desk", wall: "BC", from: 150, len: 100, depth: 60, kind: "fixed", label: "책상" }
  ],
  doors: [{ wall: "AB", from: 70, len: 85, label: "화장실 문" }],
  bifold: { wall: "DA", from: 20, len: 380, label: "테라스로 나가는 폴딩 도어" },
  columns: [
    { x: -165, y: 100, r: 22, shape: "rect" },
    { x: -330, y: 40, r: 24, shape: "circle" }
  ],

  // 테이블: w = 가로, h = 세로(긴 쪽이 위아래). 의자는 변마다 seats 개수만큼 자동 배치(l 왼쪽 r 오른쪽 t 위쪽 끝 b 아래쪽 끝)
  tables: {
    big: { w: 100, h: 200 },
    joined: { w: 100, h: 270, seam: 70 },
    small: { w: 70, h: 100 }
  },
  spots: {
    big: { cx: -25, cy: 235, rot: -14 },
    joined: { cx: -30, cy: 183, rot: -14 },
    smallA: { cx: -55, cy: 58 },
    smallB: { cx: -240, cy: 58 }
  },

  types: [
    { id: "talk", name: "대화형", sub: "이야기 나누는 모임" },
    { id: "work", name: "작업형", sub: "노트북을 펼치는 모임" }
  ],
  people: [4, 5, 6, 7, 8, 9, 10],

  layouts: {
    talk: {
      4: { t: [["big", "big", { l: 2, r: 2 }]], note: "큰 테이블에 둘씩 마주 앉아요." },
      5: { t: [["big", "big", { l: 2, r: 2, b: 1 }]], note: "큰 테이블에 마주 앉고, 끝자리에 한 명 더 앉아요." },
      6: { t: [["big", "big", { l: 3, r: 3 }]], note: "큰 테이블 긴 면에 셋씩 마주 앉아요." },
      7: { t: [["big", "big", { l: 3, r: 3, b: 1 }]], note: "긴 면에 셋씩, 끝자리에 한 명이 앉아요." },
      8: { t: [["big", "big", { l: 3, r: 3, t: 1, b: 1 }]], note: "큰 테이블 하나에 여덟 명. 짧은 면에도 앉아요." },
      9: { t: [["joined", "joined", { l: 4, r: 4, b: 1 }]], note: "작은 테이블을 붙여 긴 테이블(2.7m)을 만들어요." },
      10: { t: [["joined", "joined", { l: 4, r: 4, t: 1, b: 1 }]], note: "긴 테이블(2.7m) 하나에 열 명이 앉아요." }
    },
    work: {
      4: { t: [["big", "big", { l: 2, r: 2 }]], note: "노트북을 펼치기 넉넉한 큰 테이블 하나예요." },
      5: { t: [["big", "big", { l: 3, r: 2 }]], note: "큰 테이블에 마주 앉아 작업해요." },
      6: { t: [["big", "big", { l: 3, r: 3 }]], note: "큰 테이블 하나에 셋씩 마주 앉는 구조가 가장 편해요." },
      7: { t: [["big", "big", { l: 3, r: 3 }], ["small", "smallA", { l: 1 }]], note: "큰 테이블에 여섯 명, 작은 테이블에 한 명이에요." },
      8: { t: [["big", "big", { l: 3, r: 3 }], ["small", "smallA", { l: 1, r: 1 }]], note: "큰 테이블에 여섯 명, 작은 테이블에 두 명이 마주 앉아요." },
      9: { t: [["big", "big", { l: 3, r: 3 }], ["small", "smallA", { l: 1, r: 1 }], ["small", "smallB", { l: 1 }]], note: "큰 테이블 여섯 명과 작은 테이블 둘로 나눠 앉아요." },
      10: { t: [["big", "big", { l: 3, r: 3 }], ["small", "smallA", { l: 1, r: 1 }], ["small", "smallB", { l: 1, r: 1 }]], note: "큰 테이블 여섯 명과 작은 테이블 둘에 두 명씩이에요. 노트북 작업은 10명이 가장 쾌적해요." }
    }
  },

  stock: { chairs: 12, stools: 6 },

  // 아직 정보가 없는 안내 (나중에 채움)
  rental: { price: "", rules: "", booking: "" }
};
