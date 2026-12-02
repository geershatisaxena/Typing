/* ===== TypeMaster - script.js ===== */
'use strict';

/* ---------- Constants & data ---------- */
const STORAGE = { history: 'typemaster_history', theme: 'typemaster_theme', sound: 'typemaster_sound' };
const MAX_HISTORY = 100;

// Predefined sentences: category -> difficulty -> list of sentences
const TEXTS = {
  general: {
    easy: ['The sun is warm and the sky is blue today.', 'We went to the park and played with a red ball.', 'My dog likes to run and jump in the green grass.'],
    medium: ['Reading a good book every evening is a simple habit that helps you relax and learn new things.', 'Good friends will always make time to listen, even when their own days have been long and busy.', 'A small step taken every day will take you much farther than a giant leap taken once.'],
    hard: ['Despite the unpredictable weather, the committee unanimously approved the ambitious, long-awaited proposal; consequently, construction commenced.', '"Perseverance," she whispered, "isn\'t merely stubbornness; it\'s choosing, repeatedly, to continue when quitting seems reasonable."', 'Quick-thinking engineers resolved 37 critical issues (and 12 minor ones) before the 9:30 a.m. deadline.']
  },
  technology: {
    easy: ['A phone can send a text to a friend in a second.', 'You can save a file on your computer or in the cloud.', 'A mouse and a keyboard help us use a computer.'],
    medium: ['Artificial intelligence is changing how companies analyze data and make decisions every single day.', 'Cloud computing allows teams to store files and run applications on servers located anywhere in the world.', 'A strong password and two-factor authentication protect your accounts from most common attacks.'],
    hard: ['Cybersecurity professionals implement end-to-end encryption, firewalls, and multi-factor authentication to safeguard sensitive information.', 'Machine-learning algorithms process terabytes of unstructured data, identifying patterns that humans frequently overlook.', 'The startup\'s API handles 10,000 requests per second with sub-50ms latency across distributed servers.']
  },
  programming: {
    easy: ['Use a loop to repeat a task many times.', 'A variable can store a number or a word.', 'Print the name on the screen with one line of code.'],
    medium: ['A function groups reusable code together so that you can call it whenever it is needed.', 'Always test your code and fix every bug before you share the program with other people.', 'An array stores a list of values and each value can be reached by using its index number.'],
    hard: ['const total = items.filter(item => item.price > 10).map(item => item.price).reduce((a, b) => a + b, 0);', 'if (user !== null && user.isActive) { console.log(\'Welcome back, \' + user.name + \'!\'); }', 'for (let i = 0; i < list.length; i++) { result[i] = list[i] * 2; }']
  },
  education: {
    easy: ['Students go to school to learn how to read and write.', 'A good teacher helps every child feel brave and smart.', 'We open our books and listen in class every day.'],
    medium: ['Education gives people the knowledge and skills they need to build a better future for themselves.', 'Regular practice and curiosity are the two most important habits of every successful student.', 'Teachers inspire learners by explaining difficult ideas in simple and interesting ways.'],
    hard: ['Interdisciplinary curricula encourage students to synthesize knowledge from mathematics, literature, and the natural sciences.', 'Standardized assessments, while controversial, provide educators with measurable benchmarks for evaluating academic progress.', 'Lifelong learning, rather than rote memorization, cultivates adaptable, analytical, and resourceful individuals.']
  }
};

const MESSAGES = {
  Beginner: 'Every expert started here. Keep practicing and your speed will climb quickly.',
  Average: 'Solid start! Focus on accuracy and the speed will follow.',
  Good: 'Nice work! You are typing faster than most people.',
  Professional: 'Impressive! That is a professional-level typing speed.',
  Expert: 'Outstanding! You are in the top tier of typists.'
};

/* ---------- State ---------- */
const state = {
  text: '',          // the paragraph to type
  started: false,    // true after the first character is typed
  finished: false,   // true after the timer ends or the text is completed
  startTime: 0,      // timestamp of the first keystroke
  elapsed: 0,        // final elapsed seconds (set when the test ends)
  duration: 60,      // selected duration in seconds
  timerId: null,     // setInterval id
  mistakes: 0,       // every wrong keystroke ever made (even if later corrected)
  prevLen: 0,        // previous input length (to detect newly typed characters)
  soundOn: true
};

/* ---------- DOM helpers ---------- */
const $ = id => document.getElementById(id);
const els = {};
['statWpm', 'statCpm', 'statAccuracy', 'statErrors', 'timer', 'statusBadge', 'progressBar', 'progressText',
 'textDisplay', 'typingInput', 'restartBtn', 'resetBtn', 'soundBtn', 'themeToggle', 'durationSelect',
 'difficultySelect', 'categorySelect', 'startBtn', 'resultOverlay', 'resLevel', 'resMessage', 'resWpm', 'resCpm',
 'resAcc', 'resTime', 'resCorrect', 'resIncorrect', 'resTyped', 'resMistakes', 'tryAgainBtn', 'changeDiffBtn',
 'homeBtn', 'sBest', 'sAvg', 'sAcc', 'sTotal', 'historyBody', 'clearBtn', 'year'
].forEach(id => { els[id] = $(id); });

let chars = []; // array of <span> elements, one per character of the paragraph
let audioCtx = null;

/* ---------- Text generation ---------- */
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Builds a paragraph long enough that a fast typist will not run out of text
function buildText() {
  const category = els.categorySelect.value;
  const difficulty = els.difficultySelect.value;
  const pool = category === 'random'
    ? Object.values(TEXTS).flatMap(c => c[difficulty])   // mix every category
    : TEXTS[category][difficulty];
  const targetLength = state.duration * 9;               // about 108 WPM worth of characters
  let parts = [];
  let length = 0;
  while (length < targetLength) {
    for (const s of shuffle(pool)) {
      parts.push(s);
      length += s.length + 1;
      if (length >= targetLength) break;
    }
  }
  return parts.join(' ');
}

/* ---------- Calculations ---------- */
// Counts correct / incorrect characters. Untyped characters are NOT errors.
function countChars(typed) {
  let correct = 0;
  for (let i = 0; i < typed.length; i++) {
    if (typed[i] === state.text[i]) correct++;
  }
  return { correct, incorrect: typed.length - correct, typed: typed.length };
}

// WPM = (correct characters / 5) / minutes. A 1-second floor prevents silly spikes in the first moments.
function calculateWPM(correct, seconds) {
  const minutes = Math.max(seconds, 1) / 60;
  return (correct / 5) / minutes;
}

// CPM = correct characters / minutes
function calculateCPM(correct, seconds) {
  const minutes = Math.max(seconds, 1) / 60;
  return correct / minutes;
}

// Accuracy = correct / typed * 100 (0 when nothing typed: no division by zero)
function calculateAccuracy(correct, typed) {
  return typed === 0 ? 0 : (correct / typed) * 100;
}

function calculateErrors(typed) {
  return countChars(typed).incorrect;
}

function getElapsed() {
  if (state.finished) return state.elapsed;
  if (!state.started) return 0;
  return Math.min((Date.now() - state.startTime) / 1000, state.duration);
}

function getLevel(wpm) {
  if (wpm < 20) return 'Beginner';
  if (wpm <= 35) return 'Average';
  if (wpm <= 50) return 'Good';
  if (wpm <= 70) return 'Professional';
  return 'Expert';
}

/* ---------- UI rendering ---------- */
function renderText() {
  els.textDisplay.innerHTML = '';
  chars = [...state.text].map(ch => {
    const span = document.createElement('span');
    span.className = 'char';
    span.textContent = ch;
    els.textDisplay.appendChild(span);
    return span;
  });
  updateText('');
}

// Colours every character: green = correct, red = wrong, highlighted = current
function updateText(typed) {
  chars.forEach((span, i) => {
    if (i < typed.length) span.className = typed[i] === state.text[i] ? 'char correct' : 'char incorrect';
    else span.className = i === typed.length ? 'char current' : 'char';
  });
  // Keep the current character visible inside the fixed-height box
  const cur = chars[Math.min(typed.length, chars.length - 1)];
  els.textDisplay.scrollTop = Math.max(0, cur.offsetTop - 44);
}

function updateStats() {
  const typed = els.typingInput.value;
  const { correct, incorrect, typed: total } = countChars(typed);
  const seconds = getElapsed();
  els.statWpm.textContent = state.started ? Math.round(calculateWPM(correct, seconds)) : 0;
  els.statCpm.textContent = state.started ? Math.round(calculateCPM(correct, seconds)) : 0;
  els.statAccuracy.textContent = Math.round(calculateAccuracy(correct, total)) + '%';
  els.statErrors.textContent = incorrect;
  const pct = Math.min(100, Math.round((total / state.text.length) * 100));
  els.progressBar.style.width = pct + '%';
  els.progressText.textContent = pct + '%';
}

function setStatus(label, cls) {
  els.statusBadge.textContent = label;
  els.statusBadge.className = 'badge' + (cls ? ' ' + cls : '');
}

function setControlsDisabled(disabled) {
  [els.durationSelect, els.difficultySelect, els.categorySelect].forEach(s => { s.disabled = disabled; });
}

/* ---------- Test lifecycle ---------- */
// Loads a paragraph and puts the test into the "ready" state
function prepareTest(newText) {
  clearInterval(state.timerId);
  state.started = false;
  state.finished = false;
  state.elapsed = 0;
  state.mistakes = 0;
  state.prevLen = 0;
  state.duration = parseInt(els.durationSelect.value, 10);
  if (newText || !state.text) state.text = buildText();

  els.typingInput.value = '';
  els.typingInput.disabled = false;
  els.typingInput.maxLength = state.text.length;
  els.timer.textContent = state.duration;
  els.timer.classList.remove('low');
  setControlsDisabled(false);
  setStatus('Ready');
  renderText();
  updateStats();
}

// Called on the first keystroke: starts the countdown
function startTest() {
  state.started = true;
  state.startTime = Date.now();
  state.timerId = setInterval(updateTimer, 100);
  setControlsDisabled(true);
  setStatus('Typing...', 'running');
}

function updateTimer() {
  const remaining = Math.max(0, state.duration - getElapsed());
  els.timer.textContent = Math.ceil(remaining);
  els.timer.classList.toggle('low', remaining <= 5);
  updateStats();
  if (remaining <= 0) endTest();
}

function endTest() {
  if (state.finished) return;
  clearInterval(state.timerId);
  state.elapsed = getElapsed();   // freeze the time before flipping the flag
  state.finished = true;
  els.timer.textContent = Math.max(0, Math.ceil(state.duration - state.elapsed));
  els.timer.classList.remove('low');
  els.typingInput.disabled = true;
  setControlsDisabled(false);
  setStatus('Finished', 'done');
  updateStats();
  showResults();
}

// Same text, fresh attempt
function restartTest() {
  els.resultOverlay.hidden = true;
  prepareTest(false);
  els.typingInput.focus({ preventScroll: true });
}

// New text and default settings
function resetTest() {
  els.resultOverlay.hidden = true;
  els.durationSelect.value = '60';
  els.difficultySelect.value = 'medium';
  els.categorySelect.value = 'general';
  state.duration = 60;
  prepareTest(true);
}

/* ---------- Typing handler ---------- */
function handleInput() {
  if (state.finished) return;
  const val = els.typingInput.value;
  if (!state.started && val.length > 0) startTest();

  // Count and sound-check any newly typed characters
  let lastOk = true;
  for (let i = state.prevLen; i < val.length; i++) {
    lastOk = val[i] === state.text[i];
    if (!lastOk) state.mistakes++;
  }
  if (val.length > state.prevLen) playSound(lastOk);
  state.prevLen = val.length;

  updateText(val);
  updateStats();
  if (val.length >= state.text.length) endTest();   // paragraph completed
}

/* ---------- Results ---------- */
function showResults() {
  const { correct, incorrect, typed } = countChars(els.typingInput.value);
  const seconds = state.elapsed;
  const wpm = Math.round(calculateWPM(correct, seconds));
  const cpm = Math.round(calculateCPM(correct, seconds));
  const accuracy = Math.round(calculateAccuracy(correct, typed));
  const level = getLevel(wpm);

  els.resWpm.textContent = wpm;
  els.resCpm.textContent = cpm;
  els.resAcc.textContent = accuracy + '%';
  els.resTime.textContent = Math.round(seconds) + 's';
  els.resCorrect.textContent = correct;
  els.resIncorrect.textContent = incorrect;
  els.resTyped.textContent = typed;
  els.resMistakes.textContent = state.mistakes;
  els.resLevel.textContent = level;
  els.resMessage.textContent = MESSAGES[level];

  if (typed > 0) {
    saveResults({ date: new Date().toISOString(), wpm, cpm, accuracy, difficulty: els.difficultySelect.value, category: els.categorySelect.value, duration: state.duration });
    loadStatistics();
  } else {
    els.resMessage.textContent = 'No characters were typed, so this test was not saved.';
  }
  els.resultOverlay.hidden = false;
  els.tryAgainBtn.focus();
}

/* ---------- LocalStorage: history & statistics ---------- */
function getHistory() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE.history) || '[]');
    return Array.isArray(data) ? data : [];
  } catch (e) {
    return [];   // corrupted or blocked storage
  }
}

function saveResults(result) {
  const history = getHistory();
  history.unshift(result);   // newest first
  try {
    localStorage.setItem(STORAGE.history, JSON.stringify(history.slice(0, MAX_HISTORY)));
  } catch (e) { console.warn('Could not save results:', e); }
}

function loadStatistics() {
  const h = getHistory();
  const wpms = h.map(r => Number(r.wpm) || 0);
  els.sBest.textContent = h.length ? Math.max(...wpms) : 0;
  els.sAvg.textContent = h.length ? Math.round(wpms.reduce((a, b) => a + b, 0) / h.length) : 0;
  els.sAcc.textContent = (h.length ? Math.max(...h.map(r => Number(r.accuracy) || 0)) : 0) + '%';
  els.sTotal.textContent = h.length;

  els.historyBody.innerHTML = '';
  if (!h.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 5; td.className = 'empty';
    td.textContent = 'No tests yet. Take your first test to see your history here.';
    tr.appendChild(td); els.historyBody.appendChild(tr);
    return;
  }
  h.slice(0, 10).forEach(r => {   // show the 10 most recent
    const tr = document.createElement('tr');
    const date = new Date(r.date);
    const diff = String(r.difficulty || '');
    [date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ', ' + date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
     r.wpm, r.cpm, r.accuracy + '%', diff.charAt(0).toUpperCase() + diff.slice(1)
    ].forEach(v => { const td = document.createElement('td'); td.textContent = v; tr.appendChild(td); });
    els.historyBody.appendChild(tr);
  });
}

function clearHistory() {
  if (!confirm('Clear all test history? This cannot be undone.')) return;
  try { localStorage.removeItem(STORAGE.history); } catch (e) { /* ignore */ }
  loadStatistics();
}

/* ---------- Theme & sound ---------- */
function changeTheme(theme) {
  const next = theme || (document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  document.documentElement.dataset.theme = next;
  els.themeToggle.innerHTML = next === 'dark' ? '&#9728;' : '&#9790;';   // sun in dark mode, moon in light mode
  try { localStorage.setItem(STORAGE.theme, next); } catch (e) { /* ignore */ }
}

function updateSoundButton() {
  els.soundBtn.textContent = 'Sound: ' + (state.soundOn ? 'On' : 'Off');
}

function toggleSound() {
  state.soundOn = !state.soundOn;
  updateSoundButton();
  try { localStorage.setItem(STORAGE.sound, state.soundOn ? 'on' : 'off'); } catch (e) { /* ignore */ }
  els.typingInput.focus({ preventScroll: true });
}

// Short beep generated with the Web Audio API (no audio files needed)
function playSound(correct) {
  if (!state.soundOn) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = correct ? 'sine' : 'square';
    osc.frequency.value = correct ? 650 : 160;
    gain.gain.setValueAtTime(0.04, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.06);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + 0.06);
  } catch (e) { /* audio not supported: ignore */ }
}

/* ---------- Event listeners ---------- */
function scrollToId(id) { document.getElementById(id).scrollIntoView({ behavior: 'smooth' }); }

els.typingInput.addEventListener('input', handleInput);

// Block pasting, dropping and cutting text
['paste', 'drop', 'cut'].forEach(evt => els.typingInput.addEventListener(evt, e => e.preventDefault()));

// Keep the caret at the end so users cannot edit earlier text
els.typingInput.addEventListener('keydown', e => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter'].includes(e.key)) e.preventDefault();
});
els.typingInput.addEventListener('click', () => {
  const n = els.typingInput.value.length;
  els.typingInput.setSelectionRange(n, n);
});

// Clicking the text focuses the hidden-in-plain-sight input
els.textDisplay.addEventListener('click', () => els.typingInput.focus());

[els.durationSelect, els.difficultySelect, els.categorySelect].forEach(sel =>
  sel.addEventListener('change', () => { state.duration = parseInt(els.durationSelect.value, 10); prepareTest(true); }));

els.restartBtn.addEventListener('click', restartTest);
els.resetBtn.addEventListener('click', resetTest);
els.soundBtn.addEventListener('click', toggleSound);
els.themeToggle.addEventListener('click', () => changeTheme());
els.clearBtn.addEventListener('click', clearHistory);

els.startBtn.addEventListener('click', () => setTimeout(() => els.typingInput.focus({ preventScroll: true }), 700));

els.tryAgainBtn.addEventListener('click', () => { resetTestKeepSettings(); });
els.changeDiffBtn.addEventListener('click', () => {
  els.resultOverlay.hidden = true;
  prepareTest(true);
  scrollToId('controls');
  setTimeout(() => els.difficultySelect.focus({ preventScroll: true }), 600);
});
els.homeBtn.addEventListener('click', () => {
  els.resultOverlay.hidden = true;
  prepareTest(true);
  scrollToId('home');
});

// "Try Again" keeps the chosen settings but loads a fresh paragraph
function resetTestKeepSettings() {
  els.resultOverlay.hidden = true;
  prepareTest(true);
  els.typingInput.focus({ preventScroll: true });
}

// Keyboard shortcut: Esc restarts the test
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); restartTest(); }
});

// Warn before leaving the page in the middle of a test
window.addEventListener('beforeunload', e => {
  if (state.started && !state.finished) { e.preventDefault(); e.returnValue = ''; }
});

/* ---------- Init ---------- */
(function init() {
  let theme = 'dark', sound = 'on';
  try {
    theme = localStorage.getItem(STORAGE.theme) || 'dark';
    sound = localStorage.getItem(STORAGE.sound) || 'on';
  } catch (e) { /* storage blocked: use defaults */ }
  changeTheme(theme);
  state.soundOn = sound !== 'off';
  updateSoundButton();
  els.year.textContent = new Date().getFullYear();
  loadStatistics();
  prepareTest(true);
})();
