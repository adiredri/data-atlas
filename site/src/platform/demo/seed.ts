/*
  PROTO-only demo data: a signed-in learner "דנה כהן" with ten friends and a full history, so every screen of the
  review prototype has something to show. Loaded only behind `import.meta.env.VITE_PROTO`, never part of the real bundle.
*/
import { loadIndex } from '@/features/progress/lib/content';

export type Row = Record<string, unknown>;
export type Db = Record<string, Row[]>;

export const ME = 'u-dana';
export const DEMO_EMAIL = 'dana@users.data-atlas.invalid';

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function mondayOf(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
/** tiny deterministic generator so the demo looks the same on every load */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PEOPLE: Array<[string, string, string, string]> = [
  ['u-noa', 'noa_l', 'נועה לוי', 'a03'],
  ['u-yoni', 'yoni_b', 'יוני ברק', 'a07'],
  ['u-maya', 'maya_k', 'מאיה כץ', 'a11'],
  ['u-omer', 'omer_s', 'עומר שמש', 'a02'],
  ['u-tal', 'tal_r', 'טל רוזן', 'a14'],
  ['u-itay', 'itay_m', 'איתי מזרחי', 'a05'],
  ['u-shir', 'shir_a', 'שיר אברהם', 'a09'],
  ['u-guy', 'guy_p', 'גיא פרידמן', 'a16'],
  ['u-lior', 'lior_d', 'ליאור דהן', 'a12'],
  ['u-rina', 'rina_h', 'רינה חזן', 'a20'],
];
const STRANGERS: Array<[string, string, string, string]> = [
  ['u-eden', 'eden_g', 'עדן גולן', 'a04'],
  ['u-amit', 'amit_v', 'עמית ורד', 'a18'],
];

const SKILLS = ['foundations', 'sql', 'python', 'spark', 'lakehouse', 'modeling', 'data-quality', 'orchestration', 'git', 'governance'];
const TERMS: Array<[string, string]> = [
  ['sql', 'cte'],
  ['sql', 'aggregate-function'],
  ['lakehouse', 'delta-lake'],
  ['ingestion', 'cdc'],
  ['git', 'git-reset'],
  ['git', 'git-stash'],
  ['modeling', 'dbt-ref'],
  ['spark', 'etl'],
];
const ROLES = ['מנתחת BI', 'מפתחת BI', 'אנליסטית נתונים', 'מהנדסת נתונים', 'ארכיטקטית נתונים'];

export async function buildSeed(): Promise<Db> {
  const now = Date.now();
  const r = rng(7);
  const today = new Date();
  const db: Db = {};
  const add = (t: string, rows: Row | Row[]) => ((db[t] ??= []).push(...(Array.isArray(rows) ? rows : [rows])), undefined);

  let lessons: string[] = [];
  try {
    lessons = (await loadIndex()).lessons.map((l) => l.id);
  } catch {
    lessons = Array.from({ length: 60 }, (_, i) => `m01-l${i + 1}`);
  }
  const problemIds = [
    ...Array.from({ length: 40 }, (_, i) => `sql-${String(i + 1).padStart(3, '0')}`),
    ...Array.from({ length: 20 }, (_, i) => `py-${String(i + 1).padStart(3, '0')}`),
    ...Array.from({ length: 8 }, (_, i) => `git-${String(i + 1).padStart(3, '0')}`),
  ];

  const everyone = [[ME, 'dana_c', 'דנה כהן', 'a08'], ...PEOPLE, ...STRANGERS] as Array<[string, string, string, string]>;
  everyone.forEach(([id, username, display_name, avatar], i) => {
    add('profiles', { id, username, display_name, avatar, avatar_path: null });
    add('profile_details', {
      user_id: id,
      bio: id === ME ? 'עוברת מ-BI להנדסת נתונים. אוהבת SQL נקי ו-Delta Lake.' : 'לומדת ומתרגלת כל יום.',
      role_current: ROLES[i % 3],
      role_target: ROLES[3 + (i % 2)],
      weekly_goal_minutes: 240,
      weekly_goal_lessons: 5,
      privacy: 'all',
      study_day: i % 7,
      study_time: '20:00',
      timezone: 'Asia/Jerusalem',
      first_name: display_name.split(' ')[0],
      last_name: display_name.split(' ')[1],
      years_experience: 2 + (i % 6),
      company: id === ME ? 'חברת ביטוח' : null,
      links: id === ME ? { linkedin: 'https://www.linkedin.com/in/dana-cohen', github: 'https://github.com/dana-c' } : {},
    });
  });
  add('profile_private', { user_id: ME, birth_year: 1993, birth_date: '1993-05-14', city: 'תל אביב', country: 'IL' });
  add('user_preferences', { user_id: ME, preferences: {}, updated_at: iso(now) });

  // progress for me and for every friend: volume falls with the index, so the board has a real order
  let feedId = 0;
  everyone.forEach(([id], i) => {
    const scale = id === ME ? 1 : Math.max(0.25, 1.05 - i * 0.07);
    const done = Math.min(lessons.length, Math.round(48 * scale));
    const solved = Math.round(36 * scale);
    const streak = id === ME ? 12 : Math.round(2 + r() * 20);
    add('progress_summary', {
      user_id: id,
      lessons_completed: done,
      problems_solved: solved,
      minutes_total: Math.round(done * 14 + solved * 9),
      points_total: Math.round(done * 10 + solved * 9),
      streak_current: streak,
      streak_best: streak + Math.round(r() * 15),
      last_active_date: ymd(today),
      updated_at: iso(now),
    });
    for (let w = 0; w < 12; w++) {
      const mins = Math.round((70 + r() * 220) * scale * (w === 0 ? 0.7 : 1));
      add('weekly_stats', {
        user_id: id,
        week_start: ymd(new Date(mondayOf(today).getTime() - w * 7 * DAY + 12 * 3_600_000)),
        minutes: mins,
        lessons: Math.round(mins / 40),
        problems: Math.round(mins / 25),
        points: Math.round(mins * 1.6),
      });
    }
    SKILLS.forEach((skill, k) => {
      const xp = Math.round((110 - k * 9) * scale * (0.6 + r() * 0.5));
      add('skill_mastery', { user_id: id, skill, xp, level: xp >= 100 ? 4 : xp >= 50 ? 3 : xp >= 20 ? 2 : xp >= 5 ? 1 : 0, correct_count: xp, wrong_count: Math.round(xp / 5) });
    });
    lessons.slice(0, done).forEach((lesson_id, k) =>
      add('lesson_state', { user_id: id, lesson_id, status: 'completed', times_completed: 1 + (k % 9 === 0 ? 1 : 0), quiz_correct: 3 + (k % 2), quiz_total: 4, last_completed_at: iso(now - (done - k) * 0.45 * DAY) }),
    );
    if (id === ME) lessons.slice(done, done + 2).forEach((lesson_id) => add('lesson_state', { user_id: id, lesson_id, status: 'in_progress', times_completed: 0, quiz_correct: 1, quiz_total: 4, last_completed_at: null }));
    problemIds.slice(0, solved).forEach((problem_id, k) =>
      add('attempts', { user_id: id, problem_id, attempts_count: 1 + (k % 3), passed: true, best_ms: 40_000 + ((k * 7919) % 200_000), last_attempt_at: iso(now - (solved - k) * 0.5 * DAY) }),
    );
    TERMS.slice(0, id === ME ? 8 : 3).forEach(([skill, term], k) =>
      add('weak_spots', { user_id: id, skill, term, score: 9 - k, wrong_count: 5 - (k % 4), hint_count: 3 - (k % 3), lapse_count: k % 3, correct_days: k % 3, status: k > 5 ? 'closed' : 'open', last_event_at: iso(now - k * DAY) }),
    );
    if (id !== ME && i < 9) {
      ['lesson_completed', 'problem_solved', 'streak_milestone', 'module_completed'].forEach((kind, k) => {
        const meta = kind === 'problem_solved' ? { difficulty: ['easy', 'medium', 'hard'][k % 3] } : kind === 'streak_milestone' ? { days: 7 + 7 * (i % 3) } : {};
        add('activity_feed', { id: ++feedId, user_id: id, kind, ref_id: kind === 'lesson_completed' ? lessons[i * 2] ?? 'm01-l1' : kind === 'problem_solved' ? problemIds[i + k] : kind === 'module_completed' ? 'm01' : null, meta, created_at: iso(now - (i * 3 + k * 5 + 1) * 3_600_000) });
      });
    }
  });
  // my own cards for spaced repetition (some due)
  lessons.slice(0, 18).forEach((l, k) =>
    add('srs_cards', { user_id: ME, card_id: `card:${l}`, box: 1 + (k % 5), due_at: iso(now + (k - 6) * DAY), reviews: 2 + (k % 6), lapses: k % 3 === 0 ? 1 : 0, last_reviewed_at: iso(now - (k + 1) * DAY) }),
  );
  // progress journal
  for (let k = 0; k < 60; k++) {
    const kind = (['lesson_completed', 'quiz_answer', 'problem_attempt', 'srs_review', 'minutes'] as const)[k % 5];
    add('progress_events', { user_id: ME, client_event_id: `demo-${k}`, kind, ref_id: kind === 'minutes' ? null : kind === 'problem_attempt' ? problemIds[k % 30] : lessons[k % 40], payload: kind === 'minutes' ? { minutes: 20 + (k % 4) * 10 } : { correct: k % 4 !== 0, passed: k % 3 !== 0 }, occurred_at: iso(now - k * 0.6 * DAY) });
  }

  // friendships: all ten accepted, two pending requests to me, one I sent
  PEOPLE.forEach(([id], k) => add('friendships', { id: `f-${id}`, requester: k % 2 ? ME : id, addressee: k % 2 ? id : ME, status: 'accepted', created_at: iso(now - (k + 4) * 3 * DAY) }));
  add('friendships', [
    { id: 'f-eden', requester: 'u-eden', addressee: ME, status: 'pending', created_at: iso(now - 3_600_000 * 5) },
    { id: 'f-amit', requester: ME, addressee: 'u-amit', status: 'pending', created_at: iso(now - DAY * 2) },
  ]);
  // kudos on a few feed items
  (db.activity_feed ?? []).slice(0, 8).forEach((f, k) => k % 2 === 0 && add('kudos', { feed_id: f.id, from_user: ME, to_user: f.user_id }));
  (db.activity_feed ?? []).slice(3, 9).forEach((f, k) => add('kudos', { feed_id: f.id, from_user: PEOPLE[k]![0], to_user: f.user_id }));

  // challenges: a race, one sent, one finished, plus the weekly one
  const sunday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay());
  const ch = (id: string, kind: string, problem_id: string, created_by: string | null, title: string | null, status: string, ago: number, extra: Row = {}) =>
    add('challenges', { id, kind, problem_id, created_by, title, status, week_start: null, time_limit_s: null, created_at: iso(now - ago), finished_at: status === 'finished' ? iso(now - ago + 900_000) : null, ...extra });
  const en = (challenge_id: string, user_id: string, status: string, attempts: number, passed: boolean, solve_ms: number | null) =>
    add('challenge_entries', { challenge_id, user_id, status, attempts, passed, solve_ms, started_at: status === 'invited' ? null : iso(now - DAY), finished_at: status === 'finished' ? iso(now - DAY + solve_ms!) : null });
  ch('c0000000-0000-4000-8000-000000000001', 'race', 'sql-012', ME, 'מרוץ על שאילתה עם JOIN', 'finished', 2 * DAY, { time_limit_s: 600 });
  en('c0000000-0000-4000-8000-000000000001', ME, 'finished', 2, true, 312_000);
  en('c0000000-0000-4000-8000-000000000001', 'u-noa', 'finished', 3, true, 401_000);
  ch('c0000000-0000-4000-8000-000000000002', 'send', 'sql-020', 'u-yoni', 'אתגר מיוני: חלונות', 'open', 5 * 3_600_000);
  en('c0000000-0000-4000-8000-000000000002', 'u-yoni', 'finished', 1, true, 220_000);
  en('c0000000-0000-4000-8000-000000000002', ME, 'invited', 0, false, null);
  ch('c0000000-0000-4000-8000-000000000003', 'send', 'py-007', ME, 'פייתון: ניקוי נתונים', 'open', DAY);
  en('c0000000-0000-4000-8000-000000000003', ME, 'accepted', 1, false, null);
  en('c0000000-0000-4000-8000-000000000003', 'u-maya', 'accepted', 0, false, null);
  ch('c0000000-0000-4000-8000-000000000004', 'send', 'sql-005', ME, null, 'finished', 6 * DAY);
  en('c0000000-0000-4000-8000-000000000004', ME, 'finished', 1, true, 150_000);
  en('c0000000-0000-4000-8000-000000000004', 'u-omer', 'finished', 4, false, 700_000);
  ch('c0000000-0000-4000-8000-000000000005', 'weekly', 'sql-018', null, 'אתגר השבוע', 'open', 2 * DAY, { week_start: ymd(sunday) });
  [ME, 'u-noa', 'u-tal', 'u-yoni'].forEach((u, k) => en('c0000000-0000-4000-8000-000000000005', u, k === 3 ? 'accepted' : 'finished', 1 + k, k !== 2, 180_000 + k * 90_000));
  add('challenge_solutions', [
    { challenge_id: 'c0000000-0000-4000-8000-000000000001', user_id: ME, code: 'SELECT a.name, SUM(p.amount) AS total\nFROM agents a\nJOIN payments p ON p.agent_id = a.id\nGROUP BY a.name\nORDER BY total DESC;', lang: 'sql' },
    { challenge_id: 'c0000000-0000-4000-8000-000000000001', user_id: 'u-noa', code: 'SELECT name, total FROM (\n  SELECT a.name, SUM(p.amount) total FROM agents a JOIN payments p ON p.agent_id = a.id GROUP BY a.name\n) ORDER BY total DESC', lang: 'sql' },
  ]);

  // chat: direct threads with the first four friends, plus a discussion under a lesson and a problem
  PEOPLE.slice(0, 4).forEach(([id], k) => {
    const tid = `t-${id}`;
    add('threads', { id: tid, kind: 'direct', ref_kind: null, ref_id: null, direct_key: [ME, id].sort().join(':') });
    add('thread_members', [
      { thread_id: tid, user_id: ME, last_read_at: iso(now - (k === 0 ? 0 : 2 * 3_600_000)) },
      { thread_id: tid, user_id: id, last_read_at: iso(now) },
    ]);
  });
  let msgId = 0;
  const say = (thread_id: string, sender_id: string, body: string, ago: number, meta: Row = {}) => add('messages', { id: ++msgId, thread_id, sender_id, parent_id: null, body, meta, created_at: iso(now - ago) });
  say('t-u-noa', 'u-noa', 'היי דנה! פתרת את האתגר של השבוע?', 3 * 3_600_000);
  say('t-u-noa', ME, 'עוד לא, תקועה על ה-window function 😅', 2.9 * 3_600_000);
  say('t-u-noa', 'u-noa', 'תסתכלי על השיעור על חלונות, יש שם דוגמה כמעט זהה', 2.8 * 3_600_000, { card: { kind: 'lesson', id: lessons[10] ?? 'm01-l1' } });
  say('t-u-noa', ME, 'וואו מושלם, תודה!', 2.7 * 3_600_000);
  say('t-u-yoni', 'u-yoni', 'שלחתי לך אתגר חדש, בואי נראה מי מהיר יותר', 5 * 3_600_000);
  say('t-u-yoni', 'u-yoni', 'ההימור: מי שמפסיד מכבד בקפה ☕', 4.9 * 3_600_000);
  say('t-u-maya', ME, 'את רוצה לעשות מחר סשן תרגול ב-Python?', DAY);
  say('t-u-maya', 'u-maya', 'כן! ב-20:00 מתאים לי', DAY - 600_000);
  say('t-u-omer', 'u-omer', 'ראית את הפתרון של נועה למרוץ? ממש אלגנטי', 2 * DAY);
  const lt = 'th-lesson';
  add('threads', { id: lt, kind: 'content', ref_kind: 'lesson', ref_id: lessons[2] ?? 'm01-l3', direct_key: null });
  say(lt, 'u-tal', 'מישהו יכול להסביר למה Delta שומר היסטוריה ולא פשוט דורס?', 2 * DAY);
  say(lt, 'u-shir', 'כי כל כתיבה היא קובץ חדש ויומן עסקאות, ככה אפשר לחזור אחורה (time travel).', 2 * DAY - 3_600_000);
  say(lt, ME, 'ומה עם VACUUM? הוא מוחק את הקבצים הישנים, נכון?', 2 * DAY - 7_200_000, { spoiler: false });
  const pt = 'th-problem';
  add('threads', { id: pt, kind: 'content', ref_kind: 'problem', ref_id: 'sql-012', direct_key: null });
  say(pt, 'u-guy', 'רמז: חשבו על LEFT JOIN במקום INNER', DAY, { spoiler: true });
  say(pt, ME, 'תודה, זה פתר לי את זה', DAY - 1_800_000);

  add('shared_goals', [
    { id: 'g-1', created_by: ME, partner_id: 'u-noa', title: 'לסיים את מודול ה-SQL עד סוף החודש', target_kind: 'module', target_ref: 'm20', due_on: ymd(new Date(now + 12 * DAY)), status: 'active', created_at: iso(now - 4 * DAY) },
    { id: 'g-2', created_by: 'u-maya', partner_id: ME, title: 'עשרה תרגילי Python השבוע', target_kind: 'custom', target_ref: null, due_on: ymd(new Date(now + 3 * DAY)), status: 'pending', created_at: iso(now - 3_600_000 * 8) },
    { id: 'g-3', created_by: ME, partner_id: 'u-itay', title: 'שיעורי Git: מסלול שלם', target_kind: 'module', target_ref: 'm50', due_on: null, status: 'done', created_at: iso(now - 20 * DAY) },
  ]);

  add('notifications', [
    { id: 1, kind: 'friend_request', actor_id: 'u-eden', ref: {}, read_at: null, created_at: iso(now - 5 * 3_600_000) },
    { id: 2, kind: 'challenge', actor_id: 'u-yoni', ref: { challenge_id: 'c0000000-0000-4000-8000-000000000002' }, read_at: null, created_at: iso(now - 5 * 3_600_000) },
    { id: 3, kind: 'kudos', actor_id: 'u-noa', ref: {}, read_at: null, created_at: iso(now - 9 * 3_600_000) },
    { id: 4, kind: 'reply', actor_id: 'u-shir', ref: { thread_id: lt }, read_at: iso(now - DAY), created_at: iso(now - 2 * DAY) },
    { id: 5, kind: 'goal', actor_id: 'u-maya', ref: {}, read_at: iso(now - DAY), created_at: iso(now - 8 * 3_600_000) },
    { id: 6, kind: 'challenge_result', actor_id: 'u-noa', ref: { challenge_id: 'c0000000-0000-4000-8000-000000000001' }, read_at: iso(now - DAY), created_at: iso(now - 2 * DAY) },
  ]);

  // notes, bookmarks, gaps notebook, resume point
  lessons.slice(3, 9).forEach((l, k) => add('bookmarks', { id: `b${k}`, ref_kind: 'lesson', ref_id: l, anchor: null, created_at: iso(now - k * DAY) }));
  add('bookmarks', { id: 'bp1', ref_kind: 'problem', ref_id: 'sql-020', anchor: null, created_at: iso(now - 2 * DAY) });
  [
    ['lesson', lessons[1], 'Delta = Parquet + יומן עסקאות. לזכור: ACID בלי שרת מסד נתונים.'],
    ['lesson', lessons[4], 'ההבדל בין INNER ל-LEFT JOIN: מה קורה לשורות בלי התאמה.'],
    ['problem', 'sql-012', 'לבדוק NULL לפני GROUP BY, נפלתי על זה פעמיים.'],
    ['lesson', lessons[8], 'שאלה לראיון: מה ההבדל בין partition ל-bucket?'],
  ].forEach(([ref_kind, ref_id, body], k) => add('notes', { id: `n${k}`, ref_kind, ref_id, anchor: null, body, updated_at: iso(now - k * 1.5 * DAY) }));
  [
    ['term', 'חסר מונח על "watermark" בסטרימינג', 'sent', 'draft'],
    ['unclear', 'ההסבר על SCD2 לא ברור לי, חסרה דוגמה עם תאריכים', 'draft', ''],
    ['idea', 'להוסיף מצב "מבחן" שמערבב שאלות מכל המודולים', 'in_progress', 'נבדק, נכנס לתכנון'],
    ['bug', 'הכפתור "הבא" בשיעור 14 לא מגיב בטלפון', 'added', 'תוקן בגרסה האחרונה'],
  ].forEach(([kind, text, status, admin_note], k) =>
    add('gap_notes', { id: `00000000-0000-4000-8000-00000000000${k}`, user_id: ME, kind, text, page_ref: '/path', quote: null, priority: k === 2 ? 'high' : 'normal', status, admin_note: admin_note || null, resolved_ref: null, dup_of: null, created_at: iso(now - (k + 1) * DAY), sent_at: status === 'draft' ? null : iso(now - k * DAY) }),
  );
  add('resume_state', [
    { user_id: ME, ref_kind: 'lesson', ref_id: lessons[48] ?? lessons[0], state: {}, updated_at: iso(now - 3_600_000) },
    { user_id: ME, ref_kind: 'problem', ref_id: 'sql-031', state: { code: 'SELECT * FROM agents' }, updated_at: iso(now - 2 * DAY) },
  ]);
  return db;
}
