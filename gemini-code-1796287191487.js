// Ініціалізація графіків
let barChart = null;
let lineChart = null;

// Отримання елементів керування
const incidentInput = document.getElementById('incidentCount');
const propertySelect = document.getElementById('propertyType');
const costInput = document.getElementById('avgCost');
const legalInput = document.getElementById('legalSupport');

// Оновлення числових індикаторів біля повзунків
function updateInputLabels() {
    document.getElementById('incidentCountVal').textContent = incidentInput.value;
    document.getElementById('avgCostVal').textContent = costInput.value;
    document.getElementById('legalSupportVal').textContent = legalInput.value + '%';
}

// Математична модель розрахунку показників для 3 сценаріїв
function calculateModel(N, kNorm, avgCost, legalPct) {
    // Коефіцієнт підготовленості комісії (чим вищий %, тим менший час та ризик)
    const kLegal = 1.35 - (legalPct / 100) * 0.65; // діапазон ~0.70 .. 1.22
    // Додатковий час погодження у вищому ОВУ залежно від вартості майна
    const costApprovalDays = avgCost > 500 ? 12 : (avgCost > 100 ? 5 : 1);

    // Сценарій 1: Загальний (класичний) порядок списання (повне розслідування, паперовий обіг)
    const pReturn1 = Math.min(0.65, (0.28 * kNorm * kLegal));
    const time1 = (18 * kNorm * kLegal + costApprovalDays * 1.5) * (1 + pReturn1);
    const hours1 = N * (6.5 * kNorm + 3.0) * (1 + 0.6 * pReturn1);
    const capacity1 = 35; // макс. пропускна здатність комісії на місяць (актів)

    // Сценарій 2: Чинний спрощений порядок (2024–2026 рр., часткове спрощення для БпЛА/бойових втрат)
    // Якщо майно нетипове (kNorm = 1.85), спрощений порядок дає збій через прогалини в переліках
    const normGapPenalty = kNorm > 1.5 ? 1.35 : 1.0;
    const pReturn2 = Math.min(0.45, (0.16 * kNorm * normGapPenalty * kLegal));
    const time2 = (9.5 * kNorm * normGapPenalty * kLegal + costApprovalDays * 0.8) * (1 + pReturn2);
    const hours2 = N * (3.8 * kNorm * normGapPenalty + 1.8) * (1 + 0.6 * pReturn2);
    const capacity2 = 75;

    // Сценарій 3: Запропонований у дисертації уніфікований механізм (функціональна категоризація + цифрові алгоритми)
    // Нівелює прогалини нових видів майна (згладжування kNorm)
    const unifiedKNorm = 1 + (kNorm - 1) * 0.35;
    const pReturn3 = Math.min(0.20, (0.06 * unifiedKNorm * kLegal));
    const time3 = (5.0 * unifiedKNorm * kLegal + costApprovalDays * 0.35) * (1 + pReturn3);
    const hours3 = N * (1.9 * unifiedKNorm + 1.0) * (1 + 0.6 * pReturn3);
    const capacity3 = 160;

    // Індекс адміністративної ефективності (0..100)
    const effIndex3 = Math.max(15, Math.min(98, Math.round(100 - (time3 * 1.1) - (pReturn3 * 80))));

    // Моделювання накопичення черги нерозглянутих справ за 6 місяців
    const months = ['Міс. 1', 'Міс. 2', 'Міс. 3', 'Міс. 4', 'Міс. 5', 'Міс. 6'];
    const backlog1 = [], backlog2 = [], backlog3 = [];
    let b1 = 0, b2 = 0, b3 = 0;

    for (let m = 1; m <= 6; m++) {
        b1 = Math.max(0, b1 + N - capacity1 / kNorm);
        b2 = Math.max(0, b2 + N - capacity2 / (kNorm * normGapPenalty));
        b3 = Math.max(0, b3 + N - capacity3 / unifiedKNorm);
        backlog1.push(Math.round(b1));
        backlog2.push(Math.round(b2));
        backlog3.push(Math.round(b3));
    }

    return {
        s1: { time: time1, hours: hours1, risk: pReturn1 * 100 },
        s2: { time: time2, hours: hours2, risk: pReturn2 * 100 },
        s3: { time: time3, hours: hours3, risk: pReturn3 * 100, index: effIndex3 },
        months,
        backlog: { b1: backlog1, b2: backlog2, b3: backlog3 }
    };
}

// Оновлення KPI-карток, таблиці та висновків
function updateDashboard() {
    updateInputLabels();

    const N = parseFloat(incidentInput.value);
    const kNorm = parseFloat(propertySelect.value);
    const avgCost = parseFloat(costInput.value) || 100;
    const legalPct = parseFloat(legalInput.value);

    const res = calculateModel(N, kNorm, avgCost, legalPct);

    // Оновлення KPI
    document.getElementById('kpiTime').textContent = res.s3.time.toFixed(1) + ' дн.';
    const timeSavedPct = Math.round((1 - res.s3.time / res.s1.time) * 100);
    document.getElementById('kpiTimeDiff').textContent = `-${timeSavedPct}% проти загального порядку`;

    document.getElementById('kpiHours').textContent = Math.round(res.s3.hours) + ' год.';
    const hoursSaved = Math.round(res.s1.hours - res.s3.hours);
    document.getElementById('kpiHoursDiff').textContent = `Економія ${hoursSaved} люд.-год/міс`;

    document.getElementById('kpiRisk').textContent = res.s3.risk.toFixed(1) + '%';
    const riskEl = document.getElementById('kpiRiskLevel');
    if (res.s3.risk < 10) {
        riskEl.textContent = 'Низький рівень відмов';
        riskEl.style.color = '#1b7a43';
    } else {
        riskEl.textContent = 'Помірний ризик доопрацювань';
        riskEl.style.color = '#b45309';
    }

    document.getElementById('kpiIndex').textContent = `${res.s3.index} / 100`;

    // Оновлення порівняльної таблиці
    const tbody = document.getElementById('scenarioTableBody');
    tbody.innerHTML = `
        <tr>
            <td><strong>Середній строк розгляду та затвердження (днів)</strong></td>
            <td>${res.s1.time.toFixed(1)} дн.</td>
            <td>${res.s2.time.toFixed(1)} дн.</td>
            <td class="highlight-col">${res.s3.time.toFixed(1)} дн.</td>
        </tr>
        <tr>
            <td><strong>Сумарні трудовитрати підрозділів (люд.-год / міс.)</strong></td>
            <td>${Math.round(res.s1.hours)} год.</td>
            <td>${Math.round(res.s2.hours)} год.</td>
            <td class="highlight-col">${Math.round(res.s3.hours)} год.</td>
        </tr>
        <tr>
            <td><strong>Ймовірність повернення документів на доопрацювання (%)</strong></td>
            <td>${res.s1.risk.toFixed(1)}%</td>
            <td>${res.s2.risk.toFixed(1)}%</td>
            <td class="highlight-col">${res.s3.risk.toFixed(1)}%</td>
        </tr>
        <tr>
            <td><strong>Накопичений залишок нерозглянутих актів через 6 міс. (од.)</strong></td>
            <td>${res.backlog.b1[5]} од.</td>
            <td>${res.backlog.b2[5]} од.</td>
            <td class="highlight-col">${res.backlog.b3[5]} од.</td>
        </tr>
    `;

    // Оновлення динамічних наукових висновків
    const conclusionBox = document.getElementById('dynamicConclusions');
    const propName = propertySelect.options[propertySelect.selectedIndex].text.split('(')[0].trim();
    conclusionBox.innerHTML = `
        <strong>Аналітична інтерпретація поточного експерименту:</strong><br>
        При інтенсивності <strong>${N} випадків/міс.</strong> для категорії <em>«${propName}»</em> (середня вартість ${avgCost} тис. грн) чинний спрощений механізм потребує <strong>${res.s2.time.toFixed(1)} дн.</strong> та <strong>${Math.round(res.s2.hours)} люд.-год</strong>. 
        Впровадження запропонованого у дисертації уніфікованого функціонального механізму скорочує тривалість списання до <strong>${res.s3.time.toFixed(1)} дн.</strong> (економія <strong>${Math.round(res.s2.hours - res.s3.hours)} люд.-год</strong> щомісяця) та мінімізує ризик повернення матеріалів комісією до <strong>${res.s3.risk.toFixed(1)}%</strong>.
    `;

    updateCharts(res);
}

// Побудова та оновлення графіків Chart.js
function updateCharts(res) {
    const ctxBar = document.getElementById('comparisonBarChart').getContext('2d');
    const ctxLine = document.getElementById('backlogLineChart').getContext('2d');

    if (barChart) barChart.destroy();
    if (lineChart) lineChart.destroy();

    barChart = new Chart(ctxBar, {
        type: 'bar',
        data: {
            labels: ['Загальний порядок', 'Чинний спрощений', 'Дисертаційна модель'],
            datasets: [
                {
                    label: 'Строк списання (днів)',
                    data: [res.s1.time.toFixed(1), res.s2.time.toFixed(1), res.s3.time.toFixed(1)],
                    backgroundColor: '#1e3a2f',
                    yAxisID: 'y'
                },
                {
                    label: 'Трудовитрати (люд.-год)',
                    data: [Math.round(res.s1.hours), Math.round(res.s2.hours), Math.round(res.s3.hours)],
                    backgroundColor: '#c59b27',
                    yAxisID: 'y1'
                }
            ]
        },
        options: {
            responsive: true,
            scales: {
                y: {
                    type: 'linear',
                    position: 'left',
                    title: { display: true, text: 'Дні' }
                },
                y1: {
                    type: 'linear',
                    position: 'right',
                    grid: { drawOnChartArea: false },
                    title: { display: true, text: 'Людино-години' }
                }
            }
        }
    });

    lineChart = new Chart(ctxLine, {
        type: 'line',
        data: {
            labels: res.months,
            datasets: [
                {
                    label: 'Загальний порядок (черга актів)',
                    data: res.backlog.b1,
                    borderColor: '#b91c1c',
                    backgroundColor: 'rgba(185, 28, 28, 0.1)',
                    tension: 0.3,
                    fill: true
                },
                {
                    label: 'Чинний спрощений (черга актів)',
                    data: res.backlog.b2,
                    borderColor: '#c59b27',
                    backgroundColor: 'rgba(197, 155, 39, 0.1)',
                    tension: 0.3,
                    fill: true
                },
                {
                    label: 'Дисертаційна модель (черга актів)',
                    data: res.backlog.b3,
                    borderColor: '#1b7a43',
                    backgroundColor: 'rgba(27, 122, 67, 0.15)',
                    tension: 0.3,
                    fill: true
                }
            ]
        },
        options: {
            responsive: true,
            scales: {
                y: {
                    beginAtZero: true,
                    title: { display: true, text: 'Нерозглянуті акти (од.)' }
                }
            }
        }
    });
}

// Швидкі пресети для демонстрації на захисті / занятті
function applyPreset(type) {
    if (type === 'standard') {
        incidentInput.value = 45;
        propertySelect.value = '1.45';
        costInput.value = 120;
        legalInput.value = 65;
    } else if (type === 'intensive') {
        incidentInput.value = 150;
        propertySelect.value = '1.45';
        costInput.value = 250;
        legalInput.value = 60;
    } else if (type === 'innovative') {
        incidentInput.value = 35;
        propertySelect.value = '1.85';
        costInput.value = 480;
        legalInput.value = 50;
    }
    updateDashboard();
}

// Слухачі подій
incidentInput.addEventListener('input', updateDashboard);
propertySelect.addEventListener('change', updateDashboard);
costInput.addEventListener('input', updateDashboard);
legalInput.addEventListener('input', updateDashboard);

// Початковий запуск при завантаженні сторінки
document.addEventListener('DOMContentLoaded', updateDashboard);