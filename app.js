// Calorie Deficit Tracker - PWA frontend logic
const STORAGE_KEY = "calorie_deficit_entries_v1";
const SETTINGS_KEY = "calorie_deficit_settings_v1";
const WEEKLY_TARGET_PER_DAY = 1000; // kcal per day target deficit
const WEEKLY_TARGET = WEEKLY_TARGET_PER_DAY * 7; // total for Mon-Sun

// Utilities
function isoDate(d){ return d.toISOString().slice(0,10); }
function startOfWeek(date){ // Monday as start
  const d = new Date(date);
  const day = (d.getDay() + 6) % 7; // 0=Mon..6=Sun
  d.setDate(d.getDate() - day);
  d.setHours(0,0,0,0);
  return d;
}
function addDays(date, n){ const d=new Date(date); d.setDate(d.getDate()+n); return d; }

// Storage
function loadEntries(){
  try{
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  }catch(e){ return []; }
}
function saveEntries(list){ localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); }
function loadSettings(){ try{ return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"); }catch(e){return{};} }
function saveSettings(s){ localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); }

// DOM
const dateInput = document.getElementById("date");
const consumedInput = document.getElementById("consumed");
const burnedInput = document.getElementById("burned");
const form = document.getElementById("entryForm");
const stats = document.getElementById("stats");
const rec = document.getElementById("recommendations");
const expectedBurnInput = document.getElementById("expectedBurn");
const clearButton = document.getElementById("clearData");

// Initialize date to today
dateInput.value = isoDate(new Date());

function render(){
  const entries = loadEntries();
  const settings = loadSettings();
  if(settings.expectedBurn) expectedBurnInput.value = settings.expectedBurn;

  // Determine current week range (Mon..Sun)
  const today = new Date();
  const weekStart = startOfWeek(today);
  const weekDays = [];
  for(let i=0;i<7;i++){
    const d = addDays(weekStart, i);
    weekDays.push(isoDate(d));
  }

  // Build map of entries by date
  const map = {};
  entries.forEach(e => { map[e.date] = e; });

  // Stats table
  let html = '<table><thead><tr><th>День</th><th>Употреблено</th><th>Сожжено</th><th>Дефицит (сожжено‑употреблено)</th></tr></thead><tbody>';
  let weeklySum = 0;
  let enteredBurns = [];
  weekDays.forEach(d=>{
    const e = map[d];
    const dayName = new Date(d).toLocaleDateString('ru-RU',{weekday:'short', day:'2-digit', month:'2-digit'});
    if(e){
      const deficit = e.burned - e.consumed;
      html += `<tr><td>${dayName}</td><td>${e.consumed}</td><td>${e.burned}</td><td>${deficit}</td></tr>`;
      weeklySum += deficit;
      enteredBurns.push(e.burned);
    } else {
      html += `<tr><td class="muted">${dayName}</td><td class="muted">—</td><td class="muted">—</td><td class="muted">—</td></tr>`;
    }
  });
  html += `</tbody></table>`;
  html += `<p><strong>Итого дефицит за неделю (на данный момент): ${weeklySum} ккал</strong></p>`;
  html += `<p>Цель: ${WEEKLY_TARGET} ккал за неделю (в среднем ${WEEKLY_TARGET_PER_DAY} ккал/день)</p>`;
  stats.innerHTML = html;

  // Recommendations
  // Determine expected burn per future day: prefer user setting, else average of entered burns if available, else last entered burn or 2500 default
  let expectedBurn = settings.expectedBurn ? Number(settings.expectedBurn) : null;
  if(!expectedBurn){
    if(enteredBurns.length>0){
      expectedBurn = Math.round(enteredBurns.reduce((a,b)=>a+b,0)/enteredBurns.length);
    } else {
      expectedBurn = 2500; // fallback
    }
  }

  // Compute remaining days (from tomorrow to Sunday) - but if some future days already have entries, count them as filled.
  const remainingDaysList = [];
  const todayIso = isoDate(today);
  weekDays.forEach(d=>{
    if(d <= todayIso) return; // past or today considered filled or not eligible for suggestion (today can still be edited)
    if(!map[d]) remainingDaysList.push(d);
  });

  const remainingNeeded = WEEKLY_TARGET - weeklySum;
  let recHtml = '';
  if(remainingDaysList.length === 0){
    recHtml = `<p>Нет незаполненных будущих дней в этой неделе (Пн–Вс). Текущий дефицит: ${weeklySum} ккал. ${weeklySum >= WEEKLY_TARGET ? "<strong>Цель уже достигнута или перевыполнена.</strong>" : "Если нужно — вы можете изменить прошлые/текущие записи."}</p>`;
  } else {
    const neededPerDay = remainingNeeded / remainingDaysList.length;
    recHtml += `<p>Осталось дней: ${remainingDaysList.length}. Требуемый суммарный дефицит на них: ${Math.round(remainingNeeded)} ккал. Необходимо примерно по <strong>${Math.round(neededPerDay)}</strong> ккал дефицита в каждый из них.</p>`;
    recHtml += `<ul>`;
    remainingDaysList.forEach(d=>{
      const dayName = new Date(d).toLocaleDateString('ru-RU',{weekday:'short', day:'2-digit', month:'2-digit'});
      const suggestedIntake = Math.round(expectedBurn - neededPerDay);
      recHtml += `<li>${dayName}: если вы планируете сжигать ~${expectedBurn} ккал, то рекомендуемое количество ккал для приёма — <strong>${suggestedIntake}</strong> ккал (чтобы получить ≈${Math.round(neededPerDay)} ккал дефицита).</li>`;
    });
    recHtml += `</ul>`;
    recHtml += `<p class="muted">Примечание: расчёт использует предполагаемую активность ${expectedBurn} ккал/день. Укажите в настройках вашу ожидаемую активность, чтобы получить более точные рекомендации.</p>`;
  }
  rec.innerHTML = recHtml;
}

// Form handling
form.addEventListener("submit", (e)=>{
  e.preventDefault();
  const date = dateInput.value;
  const consumed = Number(consumedInput.value);
  const burned = Number(burnedInput.value);
  if(!date) return alert("Выберите дату.");
  if(isNaN(consumed) || isNaN(burned)) return alert("Введите числа.");
  const entries = loadEntries();
  // replace or add
  const existingIndex = entries.findIndex(x=>x.date===date);
  const record = {date, consumed, burned, updatedAt: new Date().toISOString()};
  if(existingIndex>=0) entries[existingIndex] = record;
  else entries.push(record);
  saveEntries(entries);
  consumedInput.value = "";
  burnedInput.value = "";
  render();
});

expectedBurnInput.addEventListener("change", ()=>{
  const settings = loadSettings();
  const v = expectedBurnInput.value;
  if(v) settings.expectedBurn = Number(v);
  else delete settings.expectedBurn;
  saveSettings(settings);
  render();
});

clearButton.addEventListener("click", ()=>{
  if(confirm("Удалить все данные приложения (локально)? Это действие необратимо.")){
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(SETTINGS_KEY);
    render();
  }
});

// Initial render
render();

// Service worker registration (PWA)
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('/sw.js').then(()=>console.log('SW registered')).catch(()=>console.log('SW failed'));
}
