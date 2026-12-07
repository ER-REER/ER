import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Check, CheckCircle2, ChevronLeft, Clock3, Hourglass, ListTodo, Moon, Pause, Play, Plus, RotateCcw, Settings2, Sun, Trash2, X, BookOpen, Monitor, GraduationCap, ChartNoAxesCombined, Volume2, VolumeX, Sparkles, UserRound } from 'lucide-react';
import './app.css';

type Tab = 'tasks' | 'lessons' | 'timer' | 'study';
type Lesson = { id: string; title: string; done: boolean; progress?: number };
type Priority = 'important' | 'medium' | 'minor';
type Theme = 'light' | 'dark' | 'system';
type Task = { id: string; title: string; priority: Priority; done: boolean; date: string };
type TimerState = { remaining: number; endAt: number | null };

const faDigits = (value: string | number) => String(value).replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]);
const normalizeDigits = (value: string) => value.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
const localDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const priorities: { key: Priority; label: string; className: string }[] = [
  { key: 'important', label: 'مهم', className: 'priority-important' },
  { key: 'medium', label: 'متوسط', className: 'priority-medium' },
  { key: 'minor', label: 'فرعی', className: 'priority-minor' },
];
const weekDays = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
const tabs: { key: Tab; title: string; icon: typeof ListTodo }[] = [
  { key: 'tasks', title: 'برنامه‌ها', icon: ListTodo },
  { key: 'lessons', title: 'درس', icon: GraduationCap },
  { key: 'timer', title: 'تایمر', icon: Hourglass },
  { key: 'study', title: 'ساعت مطالعه', icon: ChartNoAxesCombined },
];

function useStoredState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved ? JSON.parse(saved) as T : initial;
    } catch { return initial; }
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage may be unavailable. */ } }, [key, value]);
  return [value, setValue] as const;
}

function App() {
  const [tab, setTab] = useState<Tab>('tasks');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [theme, setTheme] = useStoredState<Theme>('er-theme', 'light');
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const isDark = theme === 'dark' || (theme === 'system' && systemDark);
  const [accent, setAccent] = useStoredState<string>('er-accent', 'violet');
  const [soundEnabled, setSoundEnabled] = useStoredState<boolean>('er-sound', true);
  const audioRef = useRef<AudioContext | null>(null);
  const playSound = (kind: 'tap' | 'start' | 'pause' | 'finish' = 'tap') => {
    if (!soundEnabled) return;
    try {
      const context = audioRef.current ?? new AudioContext();
      audioRef.current = context;
      if (context.state === 'suspended') void context.resume();
      const notes = kind === 'finish' ? [523, 659, 784] : kind === 'start' ? [523, 659] : kind === 'pause' ? [659, 440] : [620];
      notes.forEach((frequency, index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const begins = context.currentTime + index * (kind === 'tap' ? 0 : 0.075);
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(frequency, begins);
        gain.gain.setValueAtTime(0.0001, begins);
        gain.gain.exponentialRampToValueAtTime(0.025, begins + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, begins + 0.16);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(begins);
        oscillator.stop(begins + 0.17);
      });
    } catch { /* Audio is optional on unsupported browsers. */ }
  };
  useEffect(() => () => { if (audioRef.current) { void audioRef.current.close(); audioRef.current = null; } }, []);
  const [tasks, setTasks] = useStoredState<Task[]>('er-tasks', []);
  const [lessons, setLessons] = useStoredState<Lesson[]>('er-lessons', []);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonError, setLessonError] = useState('');
  const [studyHours, setStudyHours] = useStoredState<Record<string, string>>('er-study-hours', {});
  const [timer, setTimer] = useStoredState<TimerState>('er-timer', { remaining: 25 * 60, endAt: null });
  const [hours, setHours] = useStoredState('er-timer-hours', '0');
  const [minutes, setMinutes] = useStoredState('er-timer-minutes', '25');
  const [now, setNow] = useState(Date.now());
  const [taskTitle, setTaskTitle] = useState('');
  const [priority, setPriority] = useState<Priority>('important');
  const [taskError, setTaskError] = useState('');
  const [timerMessage, setTimerMessage] = useState('');
  const [studyError, setStudyError] = useState('');
  const today = localDateKey(new Date(now));

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(interval);
  }, []);
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => { setSystemDark(media.matches); document.documentElement.classList.toggle('dark', theme === 'dark' || (theme === 'system' && media.matches)); };
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [theme]);
  useEffect(() => {
    document.documentElement.dataset.accent = accent;
  }, [accent]);

  const remaining = timer.endAt ? Math.max(0, Math.ceil((timer.endAt - now) / 1000)) : timer.remaining;
  useEffect(() => {
    if (timer.endAt && remaining === 0) {
      setTimer({ remaining: 0, endAt: null });
      setTimerMessage('زمان تموم شد! خسته نباشی ✨');
      playSound('finish');
    }
  }, [timer.endAt, remaining, setTimer]);

  const todayTasks = useMemo(() => tasks.filter(item => item.date === today).sort((a, b) => Number(a.done) - Number(b.done)), [tasks, today]);
  const completed = todayTasks.filter(item => item.done).length;
  const weekStart = useMemo(() => {
    const date = new Date(now);
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - (date.getDay() + 1) % 7);
    return date;
  }, [today]);
  const week = useMemo(() => weekDays.map((name, index) => {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + index);
    return { name, key: localDateKey(date), date, isToday: localDateKey(date) === today };
  }), [weekStart, today]);
  const totalStudy = week.reduce((sum, day) => sum + (Number(studyHours[day.key]) || 0), 0);
  const displayTime = `${faDigits(String(Math.floor(remaining / 3600)).padStart(2, '0'))}:${faDigits(String(Math.floor((remaining % 3600) / 60)).padStart(2, '0'))}:${faDigits(String(remaining % 60).padStart(2, '0'))}`;

  const addTask = (event: FormEvent) => {
    event.preventDefault();
    const title = taskTitle.trim();
    if (!title) { setTaskError('اول عنوان برنامه رو بنویس.'); return; }
    setTasks(previous => [{ id: crypto.randomUUID(), title, priority, done: false, date: localDateKey(new Date()) }, ...previous]);
    setTaskTitle('');
    setTaskError('');
    playSound('finish');
  };
  const toggleTask = (id: string) => setTasks(previous => previous.map(item => item.id === id ? { ...item, done: !item.done } : item));
  const deleteTask = (id: string) => setTasks(previous => previous.filter(item => item.id !== id));
  const addLesson = (event: FormEvent) => {
    event.preventDefault();
    const title = lessonTitle.trim();
    if (!title) { setLessonError('نام درس رو بنویس.'); return; }
    setLessons(previous => [{ id: crypto.randomUUID(), title, done: false, progress: 0 }, ...previous]);
    setLessonTitle('');
    setLessonError('');
    playSound('finish');
  };
  const toggleLesson = (id: string) => setLessons(previous => previous.map(item => item.id === id ? { ...item, done: !item.done, progress: item.done ? 0 : 100 } : item));
  const updateLessonProgress = (id: string, progress: number) => setLessons(previous => previous.map(item => item.id === id ? { ...item, progress, done: progress === 100 } : item));
  const deleteLesson = (id: string) => setLessons(previous => previous.filter(item => item.id !== id));

  const startTimer = () => {
    const h = Number(normalizeDigits(hours));
    const m = Number(normalizeDigits(minutes));
    const duration = h * 3600 + m * 60;
    if (!Number.isFinite(duration) || h < 0 || m < 0 || m > 59 || duration < 1 || duration > 99 * 3600) {
      setTimerMessage('زمانی بین ۱ دقیقه تا ۹۹ ساعت وارد کن؛ دقیقه کمتر از ۶۰ باشه.'); return;
    }
    const seconds = remaining > 0 && timer.remaining !== 25 * 60 ? remaining : duration;
    setTimer({ remaining: seconds, endAt: Date.now() + seconds * 1000 });
    setTimerMessage('');
    playSound('start');
  };
  const pauseTimer = () => {
    setTimer({ remaining, endAt: null });
    setTimerMessage('تایمر متوقف شد؛ هر وقت خواستی ادامه بده.');
    playSound('pause');
  };
  const resetTimer = () => {
    const h = Number(normalizeDigits(hours)) || 0;
    const m = Number(normalizeDigits(minutes)) || 0;
    setTimer({ remaining: Math.max(0, h * 3600 + m * 60), endAt: null });
    setTimerMessage('');
  };
  const updateDuration = (kind: 'hours' | 'minutes', value: string) => {
    const clean = normalizeDigits(value).replace(/[^0-9]/g, '').slice(0, 2);
    const nextHours = kind === 'hours' ? clean : hours;
    const nextMinutes = kind === 'minutes' ? clean : minutes;
    if (kind === 'hours') setHours(clean);
    else setMinutes(clean);
    setTimerMessage('');
    if (!timer.endAt) setTimer({ remaining: (Number(nextHours) || 0) * 3600 + (Number(nextMinutes) || 0) * 60, endAt: null });
  };
  const updateStudy = (date: string, value: string) => {
    const normalized = normalizeDigits(value).replace(/[٫،,]/g, '.');
    if (normalized && !/^\d{0,2}(\.\d{0,2})?$/.test(normalized)) return;
    if (Number(normalized) > 24) { setStudyError('برای هر روز حداکثر ۲۴ ساعت می‌تونی ثبت کنی.'); return; }
    setStudyError('');
    setStudyHours(previous => ({ ...previous, [date]: normalized }));
  };

  return (
    <div className="app-shell" onClickCapture={event => { const button = (event.target as HTMLElement).closest('button'); if (button && !button.disabled && !['add-task', 'add-lesson', 'start-timer', 'pause-timer'].includes(button.dataset.testid ?? '')) playSound('tap'); }}>
      <div className="app-layout">
        <aside className="sidebar" aria-label="بخش‌های برنامه">
          <div className="brand"><span className="brand-mark">E<span>R</span></span></div>
          <p className="sidebar-label">فضای کار من</p>
          <nav className="side-nav">{tabs.map(item => { const Icon = item.icon; return <button data-testid={`nav-${item.key}`} key={item.key} type="button" onClick={() => setTab(item.key)} className={`side-link ${tab === item.key ? 'active' : ''}`}><Icon size={20} strokeWidth={1.9} /><span>{item.title}</span>{tab === item.key && <ChevronLeft size={17} className="side-chevron" />}</button>; })}</nav>

        </aside>

        <div className="main-area">
          <header className="topbar"><div className="mobile-brand">ER<span className="mobile-brand-dot">.</span></div><div className="topbar-date">{new Intl.DateTimeFormat('fa-IR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(now))}</div><button data-testid="header-theme-toggle" type="button" className="icon-button theme-header-button" aria-label={isDark ? 'فعال‌کردن حالت روشن' : 'فعال‌کردن حالت تاریک'} title={isDark ? 'حالت روشن' : 'حالت تاریک'} aria-pressed={isDark} onClick={() => setTheme(isDark ? 'light' : 'dark')}>{isDark ? <Sun size={21} strokeWidth={1.9} /> : <Moon size={21} strokeWidth={1.9} />}</button><button data-testid="open-settings" type="button" onClick={() => setSettingsOpen(true)} className="icon-button settings-button" aria-label="تنظیمات"><Settings2 size={21} strokeWidth={1.9} /></button></header>
          <main className="content">
            {tab === 'tasks' && <section data-testid="tasks-page" className="page-enter">
              <div className="page-heading"><div><span className="eyebrow">برنامه‌ریزی روزانه</span><h1>برنامه‌های امروز</h1><p>برنامه‌های امروزت را ثبت و پیگیری کن.</p></div><div className="heading-icon"><ListTodo size={28} strokeWidth={1.7} /></div></div>
              <div className="tasks-grid"><div className="tasks-main">
                <div className="panel task-composer"><div className="panel-title"><span className="title-icon"><Plus size={18} /></span><h2>برنامه جدید</h2></div><form onSubmit={addTask}><label htmlFor="task-title" className="field-label">چه کاری می‌خوای انجام بدی؟</label><input data-testid="task-input" id="task-title" className="text-input" value={taskTitle} onChange={e => { setTaskTitle(e.target.value); setTaskError(''); }} placeholder="مثلاً مرور فصل سوم کتاب..." maxLength={120} />{taskError && <p data-testid="task-error" className="field-error">{taskError}</p>}<div className="priority-label">اولویت این برنامه</div><div className="priority-choices" role="group" aria-label="اولویت برنامه">{priorities.map(item => <button data-testid={`priority-${item.key}`} key={item.key} type="button" aria-pressed={priority === item.key} onClick={() => setPriority(item.key)} className={`priority-choice ${priority === item.key ? 'selected' : ''}`}><span className={`priority-dot ${item.className}`} />{item.label}</button>)}</div><button data-testid="add-task" type="submit" className="primary-button add-button"><Plus size={19} /> افزودن برنامه</button></form></div>
                <div className="list-heading"><div><h2>برنامه‌های امروز</h2><span data-testid="task-count" className="count-pill">{faDigits(todayTasks.length)} برنامه</span></div><span className="list-subtitle">{faDigits(completed)} از {faDigits(todayTasks.length)} انجام شده</span></div>
                <div data-testid="task-list" className="task-list">{todayTasks.length ? todayTasks.map(task => { const p = priorities.find(item => item.key === task.priority)!; return <article data-testid={`task-${task.id}`} key={task.id} className={`task-card ${task.done ? 'done' : ''}`}><div className="task-card-top"><span className="task-priority-label"><span className={`priority-dot ${p.className}`} />اولویت {p.label}</span><button data-testid={`delete-task-${task.id}`} type="button" onClick={() => deleteTask(task.id)} className="delete-button" aria-label={`حذف ${task.title}`} title="حذف برنامه"><Trash2 size={18} /></button></div><div className="task-copy"><p>{task.title}</p></div><button data-testid={`toggle-task-${task.id}`} type="button" onClick={() => toggleTask(task.id)} className={`task-complete ${task.done ? 'checked' : ''}`} aria-pressed={task.done}><span className="task-check">{task.done && <Check size={16} strokeWidth={3} />}</span>{task.done ? 'انجام شد' : 'علامت‌گذاری به‌عنوان انجام‌شده'}</button></article>; }) : <div data-testid="tasks-empty" className="empty-state"><span className="empty-illustration"><CheckCircle2 size={30} strokeWidth={1.5} /></span><h3>هنوز برنامه‌ای برای امروز نداری</h3><p>از کادر «برنامه جدید» یک برنامه اضافه کن.</p></div>}</div>
              </div><aside className="daily-aside"><div className="summary-card"><div className="summary-top"><span>نمای کلی امروز</span><span className="summary-sparkle"><Sparkles size={18} /></span></div><strong data-testid="completed-count">{faDigits(completed)} <small>از {faDigits(todayTasks.length)}</small></strong><p>برنامه انجام‌شده</p><div className="progress-track"><div className="progress-fill" style={{ width: `${todayTasks.length ? completed / todayTasks.length * 100 : 0}%` }} /></div></div></aside></div>
            </section>}

            {tab === 'lessons' && <section data-testid="lessons-page" className="page-enter"><div className="page-heading"><div><span className="eyebrow">فهرست درس‌ها</span><h1>درس‌ها</h1><p>نام درس‌ها را ثبت کن و پس از انجام تیک بزن.</p></div><div className="heading-icon"><BookOpen size={28} strokeWidth={1.7} /></div></div><div className="lessons-layout"><div><div className="panel task-composer"><div className="panel-title"><span className="title-icon"><Plus size={18} /></span><h2>درس جدید</h2></div><form onSubmit={addLesson}><label htmlFor="lesson-title" className="field-label">نام درس</label><div className="lesson-form-row"><input data-testid="lesson-input" id="lesson-title" className="text-input" value={lessonTitle} onChange={e => { setLessonTitle(e.target.value); setLessonError(''); }} placeholder="مثلاً ریاضی" maxLength={80} /><button data-testid="add-lesson" type="submit" className="primary-button"><Plus size={18} /> افزودن</button></div>{lessonError && <p data-testid="lesson-error" className="field-error">{lessonError}</p>}</form></div><div className="list-heading"><div><h2>فهرست درس‌ها</h2><span data-testid="lesson-count" className="count-pill">{faDigits(lessons.length)} درس</span></div><span className="list-subtitle">{faDigits(lessons.filter(item => item.done).length)} انجام‌شده</span></div><div data-testid="lesson-list" className="lesson-list">{lessons.length ? lessons.map(lesson => { const progress = Math.min(100, Math.max(0, lesson.progress ?? (lesson.done ? 100 : 0))); return <article data-testid={`lesson-${lesson.id}`} key={lesson.id} className={`lesson-card ${lesson.done ? 'done' : ''}`}><div className="lesson-card-head"><button data-testid={`toggle-lesson-${lesson.id}`} type="button" className={`task-check ${lesson.done ? 'checked' : ''}`} aria-label={lesson.done ? `برداشتن تیک ${lesson.title}` : `تیک زدن ${lesson.title}`} aria-pressed={lesson.done} onClick={() => toggleLesson(lesson.id)}>{lesson.done && <Check size={17} strokeWidth={3} />}</button><span className="lesson-name">{lesson.title}</span><button data-testid={`delete-lesson-${lesson.id}`} type="button" className="delete-button" aria-label={`حذف ${lesson.title}`} onClick={() => deleteLesson(lesson.id)}><Trash2 size={18} /></button></div><div className="lesson-progress-heading"><label htmlFor={`lesson-progress-${lesson.id}`}>پیشرفت درس</label><strong data-testid={`lesson-progress-value-${lesson.id}`}>{faDigits(progress)}٪</strong></div><input data-testid={`lesson-progress-${lesson.id}`} id={`lesson-progress-${lesson.id}`} className="lesson-progress-input" type="range" min="0" max="100" step="5" value={progress} onChange={e => updateLessonProgress(lesson.id, Number(e.target.value))} aria-label={`درصد پیشرفت ${lesson.title}`} style={{ '--progress': `${progress}%` } as React.CSSProperties} /><div className="lesson-progress-track" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={`پیشرفت ${lesson.title}`}><div className="lesson-progress-fill" style={{ width: `${progress}%` }} /></div></article>; }) : <div data-testid="lessons-empty" className="empty-state"><span className="empty-illustration"><BookOpen size={30} strokeWidth={1.5} /></span><h3>هنوز درسی ثبت نکردی</h3><p>نام اولین درس را در کادر بالا بنویس.</p></div>}</div></div></div></section>}

            {tab === 'timer' && <section data-testid="timer-page" className="page-enter"><div className="page-heading"><div><span className="eyebrow">مدیریت زمان</span><h1>تایمر</h1><p>زمان دلخواهت را تنظیم کن و شمارش را شروع کن.</p></div><div className="heading-icon"><Hourglass size={28} strokeWidth={1.7} /></div></div><div className="timer-layout"><div className="panel timer-panel"><div className="timer-topline"><span className="live-dot" /> تایمر تمرکز</div><div className="timer-ring"><div className="timer-ring-inner"><span className="timer-overline">زمان باقی‌مانده</span><div data-testid="timer-display" dir="ltr" className="timer-digits">{displayTime}</div><span className="timer-status">{timer.endAt ? 'در حال شمارش' : remaining === 0 ? 'آماده برای شروع دوباره' : 'آماده برای شروع'}</span></div></div><div className="timer-actions">{timer.endAt ? <button data-testid="pause-timer" type="button" className="primary-button timer-primary" onClick={pauseTimer}><Pause size={19} fill="currentColor" /> مکث</button> : <button data-testid="start-timer" type="button" className="primary-button timer-primary" onClick={startTimer}><Play size={19} fill="currentColor" /> {remaining > 0 && timerMessage.startsWith('تایمر متوقف') ? 'ادامه' : 'شروع تایمر'}</button>}<button data-testid="reset-timer" type="button" className="secondary-button" onClick={resetTimer}><RotateCcw size={18} /> بازنشانی</button></div>{timerMessage && <p data-testid="timer-message" className={`timer-message ${timerMessage.startsWith('زمانی') ? 'field-error' : ''}`}>{timerMessage}</p>}</div><div className="panel duration-panel"><div className="panel-title"><span className="title-icon"><Clock3 size={18} /></span><h2>تنظیم زمان</h2></div><p>زمانی که می‌خوای روی کارت تمرکز کنی رو وارد کن.</p><div className="duration-inputs"><div><label htmlFor="timer-hours" className="field-label">ساعت</label><input data-testid="timer-hours" id="timer-hours" type="text" inputMode="numeric" className="text-input time-input" value={hours} onChange={e => updateDuration('hours', e.target.value)} aria-label="ساعت تایمر" /></div><span className="duration-colon">:</span><div><label htmlFor="timer-minutes" className="field-label">دقیقه</label><input data-testid="timer-minutes" id="timer-minutes" type="text" inputMode="numeric" className="text-input time-input" value={minutes} onChange={e => updateDuration('minutes', e.target.value)} aria-label="دقیقه تایمر" /></div></div><div className="duration-hint">می‌تونی تا ۹۹ ساعت زمان تعیین کنی.</div></div></div></section>}

            {tab === 'study' && <section data-testid="study-page" className="page-enter"><div className="page-heading"><div><span className="eyebrow">گزارش هفتگی</span><h1>ساعت مطالعه</h1><p>ساعت مطالعهٔ هر روز این هفته را ثبت کن.</p></div><div className="heading-icon"><BookOpen size={28} strokeWidth={1.7} /></div></div><div className="study-layout"><div className="study-main"><div className="study-section-heading"><h2>روزهای این هفته</h2><span>ساعت مطالعه هر روز رو وارد کن</span></div><div className="study-list">{week.map(day => <div data-testid={`study-day-${day.key}`} key={day.key} className={`study-day ${day.isToday ? 'today' : ''}`}><div className="study-day-name"><span className="study-day-icon"><BookOpen size={18} /></span><div><strong>{day.name}</strong><span>{new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'long' }).format(day.date)} {day.isToday && <b>· امروز</b>}</span></div></div><div className="study-field"><input data-testid={`study-input-${day.key}`} aria-label={`ساعت مطالعه ${day.name}`} type="text" inputMode="decimal" value={studyHours[day.key] ?? ''} onChange={e => updateStudy(day.key, e.target.value)} placeholder="۰" /><span>ساعت</span></div></div>)}</div>{studyError && <p data-testid="study-error" className="field-error study-error">{studyError}</p>}</div><aside className="study-aside"><div className="study-summary"><span className="study-summary-icon"><BookOpen size={24} /></span><span className="study-summary-label">مجموع مطالعه این هفته</span><strong data-testid="study-total">{totalStudy.toLocaleString('fa-IR', { maximumFractionDigits: 2 })} <small>ساعت</small></strong></div></aside></div></section>}
          </main>
        </div>
      </div>
      <nav className="bottom-nav" aria-label="بخش‌های برنامه">{tabs.map(item => { const Icon = item.icon; return <button data-testid={`mobile-nav-${item.key}`} key={item.key} type="button" className={tab === item.key ? 'active' : ''} onClick={() => setTab(item.key)}><Icon size={21} strokeWidth={tab === item.key ? 2.3 : 1.8} /><span>{item.title}</span></button>; })}</nav>
      {settingsOpen && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setSettingsOpen(false); }}><section data-testid="settings-panel" role="dialog" aria-modal="true" aria-labelledby="settings-title" className="settings-panel"><div className="settings-head"><div><span className="eyebrow">شخصی‌سازی</span><h2 id="settings-title">تنظیمات</h2></div><button data-testid="close-settings" type="button" className="icon-button" aria-label="بستن تنظیمات" onClick={() => setSettingsOpen(false)}><X size={21} /></button></div><div className="settings-section"><h3>حالت نمایش</h3><p>ظاهر برنامه رو همون‌طور که دوست داری انتخاب کن.</p><div className="theme-options">{([{ key: 'light', title: 'روشن', Icon: Sun }, { key: 'dark', title: 'تاریک', Icon: Moon }, { key: 'system', title: 'دستگاه', Icon: Monitor }] as const).map(option => <button data-testid={`theme-${option.key}`} type="button" key={option.key} onClick={() => setTheme(option.key)} aria-pressed={theme === option.key} className={`theme-option ${theme === option.key ? 'selected' : ''}`}><option.Icon size={22} /><span>{option.title}</span>{theme === option.key && <Check size={15} className="theme-check" />}</button>)}</div></div><div className="settings-section accent-section"><h3>رنگ اصلی</h3><p>یه رنگ برای حال‌وهوای فضای کارت انتخاب کن.</p><div className="accent-options">{[{ key: 'violet', label: 'بنفش', color: '#7157db' }, { key: 'blue', label: 'آبی', color: '#3979d5' }, { key: 'green', label: 'سبز', color: '#288b77' }, { key: 'rose', label: 'صورتی', color: '#ca6280' }].map(option => <button data-testid={`accent-${option.key}`} key={option.key} type="button" aria-label={option.label} aria-pressed={accent === option.key} className={`accent-swatch ${accent === option.key ? 'selected' : ''}`} style={{ backgroundColor: option.color }} onClick={() => setAccent(option.key)}>{accent === option.key && <Check size={19} strokeWidth={3} />}</button>)}</div></div><div className="settings-section sound-section"><h3>صدای تعامل</h3><p>صدای ملایم دکمه‌ها و پایان تایمر را روشن یا خاموش کن.</p><button data-testid="toggle-sound" type="button" className="sound-toggle" aria-pressed={soundEnabled} onClick={() => setSoundEnabled(previous => !previous)}>{soundEnabled ? <Volume2 size={21} /> : <VolumeX size={21} />}<span>{soundEnabled ? 'صدا روشن است' : 'صدا خاموش است'}</span><span className={`sound-switch ${soundEnabled ? 'on' : ''}`} /></button></div><div className="settings-section creator-section"><div className="creator-icon"><UserRound size={23} strokeWidth={1.8} /></div><div><span className="creator-label">سازنده</span><strong data-testid="creator-name" className="creator-name">عرفان</strong></div><Sparkles size={18} className="creator-sparkle" aria-hidden="true" /></div><div className="settings-footer">تغییراتت به‌صورت خودکار ذخیره می‌شن.</div></section></div>}
    </div>
  );
}

export default App;
