// 여기만 고치면 말과 빠르기가 바뀝니다. 바퀴를 움직이는 글자는 app.js가 left/right를 보고 고릅니다.
const CONFIG = {
  idle: '빨간 점을 가고 싶은 쪽으로 끌어 보세요',
  idlePC: '방향키를 누르거나 빨간 점을 끌어 보세요',
  blocked: '앞에 물체가 있어요. 뒤로 가거나 돌아 주세요',
  speeds: [{ name: '느리게', code: '2' }, { name: '보통', code: '4' }, { name: '빠르게', code: '7' }],
  startSpeed: 0,
  // 위쪽부터 시계 방향 8칸. left/right = 바퀴가 도는 쪽(f 앞, b 뒤, '' 멈춤)
  moves: [
    { name: '앞으로', left: 'f', right: 'f' },
    { name: '앞으로 가며 오른쪽', left: 'f', right: '' },
    { name: '제자리에서 오른쪽', left: 'f', right: 'b' },
    { name: '뒤로 가며 오른쪽', left: 'b', right: '' },
    { name: '뒤로', left: 'b', right: 'b' },
    { name: '뒤로 가며 왼쪽', left: '', right: 'b' },
    { name: '제자리에서 왼쪽', left: 'b', right: 'f' },
    { name: '앞으로 가며 왼쪽', left: '', right: 'f' }
  ]
};
